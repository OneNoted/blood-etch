import assert from "node:assert/strict"
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, before, beforeEach, test } from "node:test"
import { Browser, downloaded, etch, example, readLines, root, scratch, until } from "./browser.mjs"

let browser

before(async () => { browser = await Browser.open() })
beforeEach(() => browser.size(1250, 900))
after(() => browser.close())

const run = expression => browser.run(expression)

async function openPage(kind, name, wires = name) {
    const page = join(scratch, `${kind}-${name}-${wires}.html`)
    etch(0, kind, example(`${name}.etch`), "--wires", example(`${wires}.wires`), "-o", page, "--force")
    await browser.visit(page)
    return JSON.parse(etch(0, "scene", example(`${name}.etch`), "--wires", example(`${wires}.wires`)))
}

test("the viewer shows every piece of copper and where it comes from", async () => {
    for (const name of ["keys", "lantern", "loom", "tally", "beacon"]) {
        const scene = await openPage("view", name)
        assert.deepEqual(await run("job"), scene)
        assert.equal(await run("elements.size"), scene.copper.length)
        assert.deepEqual(scene.islands.flat().sort((a, b) => a - b), scene.copper.map((_, i) => i))
        const lines = readFileSync(example(`${name}.etch`), "utf8").split("\n")
        for (const { line } of scene.copper) assert.equal(scene.source[line], lines[line - 1])
    }
})

test("the viewer selects, measures and turns the board over", async () => {
    await openPage("view", "keys")
    await browser.click("#list button")
    assert.equal(await run("selection.net"), 0)
    await browser.click("#parts")
    await browser.click("#list button:nth-child(3)")
    assert.equal(await run("selection.ref"), "SW1")
    await browser.click("#detail .row")
    assert(await run("zoom > 1"))
    await browser.click("#fit")
    await browser.click("#ruler")
    await browser.click("[data-id='6'] circle")
    await browser.click("[data-id='7'] circle")
    assert.match(await browser.text("measure"), /^6.5 mm/)
    await browser.click("#ruler")
    await browser.click("[data-id='6'] circle")
    assert.match(await browser.text("detail"), /SW1.1.*place SW1/)
    await browser.click("#back")
    assert.equal(await run("drawing.getScreenCTM().a < 0"), true)
    assert.equal(await run("[...elements.keys()].some(i => copper[i].layers === 1)"), false)
})

test("the viewer lists findings, airwires, legends and net classes", async () => {
    const loom = await openPage("view", "loom")
    assert.equal(loom.wires.length, 8)
    await browser.click("#review")
    await browser.click("#list button")
    assert.equal(await run("selection.kind"), "issue")
    await browser.click("#airwires")
    assert.equal(await run("airElements.size"), 0)
    const miswired = await openPage("view", "lantern", "bridge")
    assert(miswired.violations > 0)
    await browser.click("#review")
    assert.match(await browser.text("list"), /wiring/)
    const beacon = await openPage("view", "beacon")
    for (const [button, face] of [["#front", 1], ["#back", 2]]) {
        await browser.click(button)
        assert.equal(await run("silkElements.size"), beacon.legends.filter(legend => legend.face === face).length)
    }
    await run("query.value = 'return'; showRows()")
    assert.equal(await run("list.querySelectorAll('button').length"), 1)
    await browser.click("#list button")
    assert.match(await browser.text("detail"), /Return classGap 0.4 mm · Track ≥ 0.5 mm/)
    await openPage("view", "tally")
    await browser.click("#ruler")
    for (const index of [0, 1]) await browser.click(`[data-mount='${index}'] text`)
    assert.match(await browser.text("measure"), /^50 mm/)
})

test("the viewer fits a phone", async () => {
    await browser.size(390, 812)
    await openPage("view", "beacon")
    assert.equal(await run("$('tools').scrollWidth <= window.innerWidth"), true)
    await openPage("view", "lantern")
    assert.equal(await run("document.documentElement.scrollHeight"), 812)
    await browser.click("#back")
    assert.equal(await run("bodyElements.size"), 2)
    await browser.click("#bodies")
    assert.equal(await run("bodyElements.size"), 0)
})

async function dragPart(ref, dx, dy) {
    const { x, y, scale } = await run(`(() => {
        const matrix = drawing.getScreenCTM()
        const { x, y } = new DOMPoint(...studio.parts.get("${ref}").anchor).matrixTransform(matrix)
        return { x, y, scale: matrix.a }
    })()`)
    await browser.drag({ x, y }, { x: x + dx * scale, y: y + dy * Math.abs(scale) })
}

test("a plan from the studio is the edit script that etch runs", async () => {
    await openPage("studio", "beacon")
    assert.equal(await run("studio.snapshot.findings.length"), 0)
    await dragPart("R4", 1500, -6000)
    assert.equal(await run("active"), "R4")
    assert.deepEqual(await run("selectedPose().anchor"), [43500, 10000])
    await run("$('side').value = 2; $('angle').value = 270")
    await browser.click("#apply")
    assert.equal(await run("studio.snapshot.findings.length"), 0)
    await browser.click("#undo")
    assert.equal(await run("selectedPose().face"), 1)
    await browser.click("#redo")
    assert.equal(await run("selectedPose().face"), 2)
    await browser.click("#review")
    await browser.click("#connect")
    const plan = readFileSync(example("underside.edit"), "utf8")
    assert.equal(await run("$('script').value"), plan)
    await browser.click("#download")
    const script = await downloaded("Beacon.edit")
    assert.equal(readFileSync(script, "utf8"), plan)
    assert.match(etch(0, "edit", example("beacon.etch"), script, "-w", example("beacon.wires"), "--preview"), /All checks passed/)
})

test("the studio warns while a part moves", async () => {
    await openPage("studio", "beacon")
    await dragPart("R4", 1500, -6000)
    await run("$('side').value = 2; $('angle').value = 270; $('y').value = 16")
    await browser.click("#apply")
    assert.match(await browser.text("warnings"), /Silk over pad/)
    await browser.click("#revert")
    assert.equal(await run("studio.edits.size"), 0)
    await browser.size(390, 812)
    await openPage("studio", "tally")
    await dragPart("SW1", 12000, 0)
    assert.match(await browser.text("warnings"), /Courtyard/)
    await browser.press("z", 2)
    assert.equal(await run("studio.edits.size"), 0)
    await browser.press("r")
    assert.equal(await run("selectedPose().angle"), 90)
    await browser.press("b")
    await browser.click("[data-face='2']")
    await browser.click("#fit")
    await dragPart("SW1", 2500, 0)
    assert.deepEqual(await run("selectedPose().anchor"), [12500, 12000])
    await openPage("studio", "bridge")
    assert.match(await browser.text("editing"), /No placed footprints/)
})

async function openLab(name) {
    const board = join(scratch, `${name}.etch`)
    const recipe = example(`${name}.matrix`)
    etch(0, "keypad", "board", recipe, "-o", board)
    etch(0, "keypad", "lab", board, recipe, "-o", join(scratch, `${name}.html`))
    await browser.visit(join(scratch, `${name}.html`))
    return [board, recipe]
}

const chooseFault = title =>
    run(`el("fault").value = String(cases.findIndex(each => each.title === ${JSON.stringify(title)})); el("fault").onchange()`)

test("the lab shows ghosts and faults, and etch finds the fault in its samples", async () => {
    const files = await openLab("relay")
    for (const key of [11, 21, 22]) await browser.click(`#SW${key}`)
    assert.equal(await run("formatBits(compute(pressed).low)"), "1000/1100/0000/0000")
    await chooseFault("reverse 4")
    assert.equal(await run("formatBits(compute(pressed).low)"), "1100/0100/0000/0000")
    assert.match(await browser.text("path"), /SW11.*reverse D21.*SW22/)
    await browser.click("#all")
    await browser.click("#save")
    const samples = await downloaded("Relay-simulation.samples")
    assert.match(etch(1, "keypad", "diagnose", ...files, samples), /Unique match: reverse 4/)
    await chooseFault("row R1")
    assert.match(await browser.text("explanation"), /Disconnected/)
    await browser.size(390, 860)
    await openLab("compass")
    for (const key of [12, 22, 21]) await browser.click(`#SW${key}`)
    assert.match(await browser.text("result"), /Extra low.*empty position/)
    assert.match(await browser.text("path"), /SW12.*SW22.*SW21/)
    await browser.click("#reset")
    assert.equal(await run("formatBits(compute(pressed).low)"), "000/000/000")
})

async function openSheet(name) {
    const page = join(scratch, `${name}-sheet.html`)
    const inputs = [example(`${name}.etch`), example(`${name}.jig`)]
    etch(0, "probe", "sheet", ...inputs, "-w", example(`${name}.wires`), "-o", page, "--force")
    await browser.visit(page)
    const nets = new Map(readLines(example(`${name}.wires`)).flatMap(row => {
        const [net, ...pins] = row.split(/\s+/)
        return pins.map(pin => [pin, net])
    }))
    const { contacts, steps } = await run("JSON.parse(document.getElementById('scene').textContent)")
    assert.equal(contacts.length, nets.size)
    const answers = steps.map(pair => {
        const [a, b] = pair.map(number => nets.get(contacts[number - 1].pin))
        return a === b ? "join" : "apart"
    })
    return { page, inputs, answers }
}

const answerAll = answers => run(`for (const answer of ${JSON.stringify(answers)}) el(answer).click()`)

async function saveReadings(name) {
    await browser.click("#save")
    const path = await downloaded(`${name}.readings`)
    assert.equal(readFileSync(path, "utf8"), await run("readings()"))
    return path
}

test("readings from the probe sheet can be saved, resumed and graded", async () => {
    const { page, inputs, answers } = await openSheet("lantern")
    for (const button of ["#apart", "#back", "#clear", "#join", "#next", "#join"]) await browser.click(button)
    const saved = await saveReadings("Lantern")
    const partial = join(scratch, "partial.readings")
    copyFileSync(saved, partial)
    rmSync(saved)
    assert.match(etch(1, "probe", "grade", ...inputs, partial), /INCOMPLETE/)
    await browser.visit(page)
    await browser.choose("#upload", partial)
    await until(async () => await run("answers[2]") === "join", "the uploaded readings")
    assert.equal(await run("cursor"), 1)
    await answerAll(answers.filter((_, i) => i !== 0 && i !== 2))
    assert.equal(await run("answers.includes('')"), false)
    assert.match(etch(0, "probe", "grade", ...inputs, await saveReadings("Lantern")), /120 confirmed/)
    await browser.size(390, 800)
    const beacon = await openSheet("beacon")
    await answerAll(beacon.answers)
    assert.match(etch(0, "probe", "grade", ...beacon.inputs, await saveReadings("Beacon")), /820 confirmed/)
})

test("a legend cannot end the script that carries it", async () => {
    const board = join(scratch, "legend.etch")
    writeFileSync(board, "board Legend 40 20\nnet A\npad J1.1 A 4 4 1 0.4\npad J1.2 A 8 4 1 0.4\nlabel F 20 12 0 0.2 0.15 </SCRIPT>\n")
    for (const kind of ["view", "studio"]) {
        etch(0, kind, board, "-o", join(scratch, `${kind}.html`))
        await browser.visit(join(scratch, `${kind}.html`))
        assert.equal(await run("job.legends[0].text"), "</SCRIPT>")
    }
})
