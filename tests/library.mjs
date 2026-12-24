import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { loadEtch } from "../wasm/etch.js"

const root = resolve(import.meta.dirname, "..")
const scratch = mkdtempSync(join(tmpdir(), "etch-"))
const ask = await loadEtch(readFileSync(join(root, "build/etch.wasm")))

const example = name => readFileSync(join(root, "examples", name), "utf8")

function etch(...words) {
    const run = spawnSync(join(root, "build/etch"), words, { cwd: root })
    assert.equal(run.status, 0, `${words.join(" ")}: ${run.stderr}`)
    return run.stdout
}

function same(value, printed) {
    assert.equal(value.replace(/\n?$/, "\n"), printed.toString().replace(/\n?$/, "\n"))
}

function answer(request) {
    const { value, error } = ask(request)
    assert.equal(error, null, JSON.stringify(error))
    return value
}

try {
    const names = readdirSync(join(root, "examples")).filter(name => name.endsWith(".etch")).map(name => name.slice(0, -5))
    for (const name of names) {
        const file = `examples/${name}.etch`
        const board = example(`${name}.etch`)
        const wires = example(`${name}.wires`)
        assert.deepEqual(answer({ ask: "inspect", board, wires }), JSON.parse(etch("scene", file, "--wires", `examples/${name}.wires`)))
        for (const style of ["silk", "assembly"]) {
            same(answer({ ask: "draw", board, style, back: true }), etch("draw", file, "--style", style, "--view", "back"))
        }
        same(answer({ ask: "draw", board, style: "copper" }), etch("draw", file, "--airwires"))
        if (["dice", "loom", "slalom"].includes(name)) continue
        same(answer({ ask: "export", board }), etch("kicad", "export", file))
        const { files, zip } = answer({ ask: "pack", board, wires })
        assert.deepEqual(Buffer.from(zip, "base64"), etch("fab", "pack", file, "-w", `examples/${name}.wires`))
        for (const { layer, text } of files) same(text, etch("fab", "plot", file, layer))
    }

    const loom = example("loom.etch")
    const routed = answer({ ask: "route", board: loom, width: "0.3", pitch: "0.5" })
    assert.equal(routed.paths, 8)
    same(routed.board, etch("autoroute", "examples/loom.etch"))
    const one = answer({ ask: "route", board: loom, width: "0.3", pitch: "0.5", from: "J1.1", to: "J2.2" })
    same(one.board, etch("route", "examples/loom.etch", "J1.1", "J2.2"))

    const edited = answer({ ask: "edit", board: example("beacon.etch"), script: example("underside.edit"), wires: example("beacon.wires") })
    same(edited.board, etch("edit", "examples/beacon.etch", "examples/underside.edit", "-w", "examples/beacon.wires"))

    const recipe = example("relay.matrix")
    const keypad = answer({ ask: "keypad", recipe })
    same(keypad.board, etch("keypad", "board", "examples/relay.matrix"))
    same(keypad.wires, etch("keypad", "wires", "examples/relay.matrix"))
    writeFileSync(join(scratch, "relay.etch"), keypad.board)
    const page = etch("keypad", "lab", join(scratch, "relay.etch"), "examples/relay.matrix").toString()
    const { model } = JSON.parse(page.match(/<script type="application\/json" id="scene">(.*?)<\/script>/s)[1])
    assert.deepEqual(answer({ ask: "lab", board: keypad.board, recipe }), model)

    const faults = [
        [{ ask: "inspect", board: "board A 10 10\nvia Q 1 1 1 0.5" }, "unknown net Q", "layout", 2],
        [{ ask: "inspect", board: "" }, /board/, null, null],
        [{ ask: "edit", board: example("beacon.etch"), script: "revise Beacon 92 44\nmove X9 F 1 1 0" }, /X9/, "edit script", 2],
        [{ ask: "route", board: loom, width: "wide", pitch: "0.5" }, /./, null, null],
        [{ ask: "pack", board: loom }, /splits into separate islands/, null, null],
        [{ ask: "dance" }, /cannot be read/, null, null],
        [[], /cannot be read/, null, null],
    ]
    for (const [request, message, document, line] of faults) {
        const { value, error } = ask(request)
        assert.equal(value, null)
        assert.match(error.message, message instanceof RegExp ? message : new RegExp(message))
        assert.equal(error.document, document)
        assert.equal(error.line, line)
    }
    assert.equal(ask({ ask: "inspect", board: example("bridge.etch") }).error, null)
    console.log(`The library and the program agree on ${names.length} boards`)
} finally {
    rmSync(scratch, { recursive: true })
}
