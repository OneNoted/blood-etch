import assert from "node:assert/strict"
import { rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"
import { pathToFileURL } from "node:url"
import { etch, scratch } from "./browser.mjs"

after(() => rmSync(scratch, { recursive: true, force: true }))

const write = (name, text) => {
    writeFileSync(join(scratch, name), text)
    return join(scratch, name)
}

async function build(name, recipe) {
    const files = [join(scratch, `${name}.etch`), write(`${name}.matrix`, recipe)]
    etch(0, "keypad", "board", files[1], "-o", files[0])
    etch(0, "keypad", "decoder", ...files, "--settle", "5", "--gap", "7", "-o", join(scratch, `${name}.mjs`))
    return { files, ...await import(pathToFileURL(join(scratch, `${name}.mjs`))) }
}

const columns = ["tick", "status", "stable", "down", "up", "pending", "uncertain"]

for (const [name, recipe] of [
    ["Dense", "matrix Dense plain 16 19\nrow A B C\nrow D E F\nrow G H I\n"],
    ["Hollow", "matrix Hollow plain 16 19\nrow A - C\nrow D E F\nrow - H I\n"],
    ["Series", "matrix Series isolated 16 19\nrow A - C\nrow D E F\nrow - H I\n"],
]) {
    test(`the module for ${name} reports what etch replays`, async () => {
        const { files, matrix, Decoder } = await build(name, recipe)
        const decoder = new Decoder()
        const log = [`capture ${name} 5 7`]
        const frames = []
        let clock = 2 ** 32 - 101
        for (let n = 0; n < 1000; n++) {
            const low = n < 512 ? n : Math.floor(n / 3) * 31 % 512
            clock += n % 23 === 0 ? 8 : n % 5 + 1
            const masks = [0, 1, 2].map(row => low >> row * 3 & 7)
            const frame = decoder.push(clock >>> 0, masks)
            frames.push(columns.map(column => Array.isArray(frame[column]) ? frame[column].join(" ") || "-" : frame[column]).join("\t"))
            log.push(`${clock >>> 0} ${masks.map(mask => [1, 2, 4].map(bit => mask & bit ? 1 : 0).join("")).join("/")}`)
        }
        const replayed = etch(1, "keypad", "replay", ...files, write(`${name}.capture`, log.join("\n"))).trim().split("\n")
        assert.deepEqual(frames, replayed.slice(1))
        assert.equal(matrix.keys.length, recipe.match(/\b[A-I]\b/g).length)
    })
}

test("the module refuses frames that make no sense and keeps its state", async () => {
    const { matrix, Decoder } = await build("Small", "matrix Small plain 16 19\nrow A B\nrow C D\n")
    const [decoder, other] = [new Decoder(), new Decoder()]
    decoder.push(10, [1, 0])
    for (const [tick, masks] of [[-1, [0, 0]], [20, []], [20, [4, 0]], [20, [1.5, 0]], [10, [0, 0]], [9, [0, 0]], [2 ** 32, [0, 0]]]) {
        assert.throws(() => decoder.push(tick, masks))
    }
    assert.deepEqual(decoder.push(15, [1, 0]).down, ["A"])
    assert.deepEqual(other.push(1, [0, 0]).stable, [])
    decoder.reset()
    assert.deepEqual(decoder.push(2, Uint8Array.of(0, 0)).stable, [])
    assert.throws(() => { matrix.keys[0].label = "!" })
})
