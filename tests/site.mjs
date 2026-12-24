import assert from "node:assert/strict"
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join } from "node:path"
import { after, before, beforeEach, test } from "node:test"
import { Browser, downloaded, etch, example, root, scratch, until } from "./browser.mjs"

const site = join(root, "build/site")
const FOLDER = "/blood-etch/"
const ATTACK = "<img src=x onerror=\"document.documentElement.dataset.attacked=1\">"
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm" }
let browser, server, home

before(async () => {
    server = createServer((request, reply) => {
        const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname)
        const file = join(site, path.slice(FOLDER.length), path.endsWith("/") ? "index.html" : "")
        const isKnown = path.startsWith(FOLDER) && existsSync(file) && statSync(file).isFile()
        reply.writeHead(isKnown ? 200 : 404, { "content-type": types[extname(file)] ?? "application/octet-stream" })
        reply.end(isKnown ? readFileSync(file) : "")
    })
    await new Promise(done => server.listen(0, "127.0.0.1", done))
    home = `http://127.0.0.1:${server.address().port}${FOLDER}`
    browser = await Browser.open(home)
})
beforeEach(() => browser.size(1280, 800))
after(async () => {
    await browser.close()
    server.close()
})

const run = expression => browser.run(expression)
const text = id => browser.text(id)
const shows = (id, pattern) => until(async () => pattern.test(await text(id)), `${pattern} in ${id}`)
const line = async ref => (await run("source.value")).split("\n").find(row => row.startsWith(`place ${ref} `))

const middle = ref => run(`(() => {
    const { x, y, width, height } = document.querySelector('[data-ref="${ref}"] .body').getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
})()`)

async function openHome() {
    await browser.visit(home)
    await until(() => run("document.querySelector('#board').classList.contains('ready')"), "the board")
}

async function openEditor(hash = "") {
    await browser.visit(home)
    await run("localStorage.clear()")
    await browser.call("Page.navigate", { url: `${home}editor/${hash}` })
    await until(() => run("location.pathname.endsWith('/editor/') && document.readyState === 'complete' && result.textContent !== ''"), "the editor")
}

async function pack(layout) {
    await browser.visit(home)
    await run(`import("${home}layout.js").then(({ pack }) => pack(${JSON.stringify(layout)})).then(code => { window.packed = code }), 1`)
    await until(() => run("Boolean(window.packed)"), "the link")
    return run("window.packed")
}

test("every page fits every window and asks nobody else for anything", async () => {
    for (const width of [1600, 1180, 1024, 970, 768, 390, 360]) {
        await browser.size(width, 800)
        for (const page of ["", "editor/", "studio/", "viewer/", "keypad/"]) await browser.visit(`${home}${page}`)
    }
})

test("a part that moves is routed again", async () => {
    await openHome()
    const start = await text("line")
    const before = await run("board.querySelector('.front').innerHTML")
    const { x, y } = await middle("U1")
    await browser.drag({ x, y }, { x: x - 20, y: y - 70 })
    await shows("line", /ATtiny85 F 2[01]\.\d+ 1[12]\.\d+ 0/)
    await until(() => run(`board.querySelector('.front').innerHTML !== ${JSON.stringify(before)}`), "new tracks")
    assert.equal(await text("links"), "28 of 28")
    assert.equal(await text("check"), "no violations")
    await run("turn.click(), 1")
    await shows("line", /F [\d.]+ [\d.]+ 90/)
    await run("again.click(), 1")
    await until(async () => await text("line") === start, "the first layout")
})

test("a part on top of another one says so", async () => {
    await openHome()
    const [from, to] = [await middle("R4"), await middle("R6")]
    await browser.drag(from, to)
    await shows("check", /R4 and R6 overlap on the front/)
    assert.equal(await run("gerber.disabled"), true)
    await browser.press("b")
    await shows("check", /no violations/)
    assert.match(await text("line"), /^place R4 Chip 1k B /)
})

test("a finger moves a part on a phone", async () => {
    await browser.size(390, 844)
    await openHome()
    await run("board.scrollIntoView({ block: 'center', behavior: 'instant' })")
    const { x, y } = await middle("U1")
    const touch = (type, touchPoints) => browser.call("Input.dispatchTouchEvent", { type, touchPoints })
    await touch("touchStart", [{ x, y }])
    await touch("touchMove", [{ x: x + 10, y: y - 10 }])
    await touch("touchMove", [{ x: x + 40, y: y - 10 }])
    await touch("touchEnd", [])
    const [, column, row] = /F ([\d.]+) ([\d.]+) 0/.exec(await text("line"))
    assert(Number(column) < 23 && Number(row) < 15, `${column} ${row}`)
    await shows("links", /^28 of 28$/)
})

test("the page writes the same Gerber files as the program", async () => {
    await openHome()
    await until(() => run("films.childElementCount === 10"), "ten films")
    await run("gerber.click(), 1")
    const page = readFileSync(await downloaded("Dice-gerber.zip"))
    const routed = join(scratch, "routed.etch")
    etch(0, "autoroute", example("dice.etch"), "--width", "0.4", "--pitch", "0.635", "-o", routed)
    etch(0, "fab", "pack", routed, "-o", "program.zip")
    assert.deepEqual(page, readFileSync(join(scratch, "program.zip")))
})

test("the keypad shows what a wrong diode does", async () => {
    await openHome()
    await shows("story", /reads 7, 8, 5\..*4 is missing.*Nobody pressed 8/)
    await run("document.querySelector('[data-case=right]').click(), 1")
    await shows("story", /reads 7, 4, 5\..*nothing else/)
    await run("document.querySelector('[data-case=plain]').click(), 1")
    await shows("story", /Nobody pressed 8/)
    await run("recipe.value = 'matrix Tiny plain 19.05 19.05\\nrow A B\\nrow C -', recipe.oninput(), 1")
    await until(() => run("document.querySelectorAll('.key').length === 3"), "three keys")
    await run(`recipe.value = ${JSON.stringify(`matrix Tiny plain 19.05 19.05\nrow ${ATTACK}`)}, recipe.oninput(), 1`)
    await shows("mistake", /./)
})

test("the editor routes, moves, undoes and shares", async () => {
    await openEditor()
    await shows("result", /28 connections are missing/)
    await browser.click("#router .main")
    await shows("result", /Routed 28 connections with \d+ vias\. No violations/)
    const { x, y } = await middle("U1")
    await browser.drag({ x, y }, { x: x - 14, y: y - 40 })
    await until(async () => !(await line("U1")).includes("23.495 17.78"), "the new place")
    await shows("result", /^No violations/)
    await browser.click("#undo")
    assert.match(await line("U1"), /23\.495 17\.78/)
    const layout = readFileSync(example("lantern.etch"), "utf8")
    await openEditor(`#layout=${await pack(layout)}`)
    await shows("result", /No violations/)
    assert.equal(await run("source.value"), layout)
})

test("a link leaves the draft of the visitor alone", async () => {
    await openEditor()
    await run("source.value += '\\nnet MINE', source.oninput(), 1")
    const link = `${home}editor/?shared#layout=${await pack(readFileSync(example("bridge.etch"), "utf8"))}`
    await browser.call("Page.navigate", { url: link })
    await until(() => run("typeof source !== 'undefined' && source.value.startsWith('board Bridge')"), "the shared board")
    assert.equal(await run("location.hash !== ''"), true)
    await until(() => run("!undo.disabled"), "undo")
    await browser.click("#undo")
    assert.match(await run("source.value"), /^board Dice[^]*net MINE$/)
    await browser.call("Page.navigate", { url: `${home}editor/?again#layout=AAAA` })
    await shows("result", /^The link holds no layout/)
    assert.match(await run("source.value"), /net MINE$/)
})

test("text from links and files stays text", async () => {
    const hostile = [`board ${ATTACK} 20 20\n`, `board X 20 20\nnet ${ATTACK}\n`, ATTACK]
    for (const layout of hostile) {
        await openEditor(`#layout=${await pack(layout)}`)
        await shows("result", /Line 1|Line 2|expected/)
        assert.equal(await run("source.value"), layout)
    }
    const path = join(scratch, "x<img src=x onerror=alert(1)>.etch")
    writeFileSync(path, hostile[1])
    await browser.choose("#file", path)
    await shows("result", /Line 2/)
    await openEditor("#layout=AAAA")
    assert.equal(await run("document.querySelectorAll('img').length + (document.documentElement.dataset.attacked ?? 0)"), 0)
    assert.deepEqual(browser.faults, [])
})
