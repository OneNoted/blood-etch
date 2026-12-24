import { BoardDrawing } from "../board.js"
import { ask, newest, save, unpack } from "../engine.js"
import { millimeters, pack, place, findPlace, unpackLink } from "../layout.js"
import { Mover } from "../moves.js"

const $ = id => document.getElementById(id)
const [root, source] = [$("board"), $("source")]
const FIRST = "dice"
const DRAFT = "etch layout"
const past = []

const drawing = new BoardDrawing(root, { moves: true })
const mover = new Mover(drawing, { snap: 100, locate, choose: showPart, drop: commit })
let current = 0, shown = null, before = null, isDropping = false, news = ""

function locate({ clientX, clientY }) {
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(root.getScreenCTM().inverse())
    return [x, y]
}

const inspect = newest(async board => show(board, await ask({ ask: "inspect", board })))

function show(board, { value, error }) {
    if (board !== source.value) return
    root.classList.toggle("old", !value)
    $("findings").replaceChildren()
    $("route").disabled = !value?.wires.length
    $("rip").disabled = !value?.copper.some(({ kind }) => kind === "track" || kind === "via")
    if (!value) {
        mark(error.line ? [error.line] : [])
        return tell(`${error.line ? `Line ${error.line}: ` : ""}${error.message}`, true)
    }
    shown = value
    drawing.show(value)
    drawing.showWires(value)
    drawing.showIssues(value)
    root.style.setProperty("--ratio", value.width / value.height)
    mover.load(value.parts)
    for (const id of ["turn", "flip"]) $(id).disabled = !mover.chosen
    showFindings(value)
}

function showFindings({ issues, violations, wires, copper, mounts, legends }) {
    const lines = issue => [...issue.features.map(i => copper[i].line), ...issue.mounts.map(i => mounts[i].line), ...issue.legends.map(i => legends[i].line)]
    const wrong = issues.filter(({ code }) => code !== "open")
    mark(wrong.flatMap(lines))
    const open = wires.length ? `${wires.length} ${wires.length === 1 ? "connection is" : "connections are"} missing. ` : ""
    const others = violations - issues.filter(({ code }) => code === "open").length
    tell(violations ? `${open}${others ? `${others} other ${others === 1 ? "finding" : "findings"}.` : ""}` : "No violations. Compare the files with the rules of your factory before you order.", false)
    $("findings").replaceChildren(...issues.map(issue => {
        const [item, button, where, what] = ["li", "button", "b", "span"].map(tag => document.createElement(tag))
        const [line] = lines(issue)
        const names = issue.features.map(i => copper[i].pin).filter(Boolean).join(", ")
        where.textContent = line ? `Line ${line}` : ""
        what.textContent = `${issue.why}${names ? `: ${names}` : ""}`
        button.type = "button"
        button.onclick = () => line && goTo(line)
        button.append(where, what)
        item.append(button)
        return item
    }))
}

function tell(words, isWrong) {
    $("result").textContent = `${news}${words}`
    news = ""
    $("result").classList.toggle("wrong", isWrong)
}

function mark(lines) {
    const wrong = new Set(lines)
    const count = source.value.split("\n").length
    $("lines").replaceChildren(...Array.from({ length: Math.min(count, 8192) }, (_, i) => {
        const item = document.createElement("li")
        item.textContent = i + 1
        item.classList.toggle("marked", wrong.has(i + 1))
        item.classList.toggle("current", current === i + 1)
        return item
    }))
    $("lines").scrollTop = source.scrollTop
}

function goTo(number, focus = true) {
    const lines = source.value.split("\n")
    const start = lines.slice(0, number - 1).join("\n").length + (number > 1 ? 1 : 0)
    if (focus) source.focus({ preventScroll: true })
    source.setSelectionRange(start, start + lines[number - 1].length)
    const height = source.scrollHeight / lines.length
    source.scrollTop = Math.max(0, height * number - source.clientHeight / 2)
    source.scrollLeft = 0
    $("lines").children[current - 1]?.classList.remove("current")
    current = number
    $("lines").children[current - 1]?.classList.add("current")
}

function showPart(ref) {
    for (const id of ["turn", "flip"]) $(id).disabled = false
    const { number } = findPlace(source.value, ref)
    if (number) goTo(number, false)
}

function write(text, { keep = true, isOwn = true } = {}) {
    if (keep && source.value && source.value !== text) {
        past.push(source.value)
        if (past.length > 100) past.shift()
    }
    source.value = text
    before = text
    $("undo").disabled = !past.length
    if (isOwn) keepDraft()
    inspect(text)
}

function keepDraft() {
    try { localStorage.setItem(DRAFT, source.value) } catch {}
    forgetLink()
}

function forgetLink() {
    if (location.hash) history.replaceState(null, "", location.pathname)
}

async function commit(ref, pose) {
    if (isDropping || !shown) return
    const old = shown.parts.find(part => part.ref === ref)
    if (old.face === pose.face && old.angle === pose.angle && old.anchor.every((v, i) => v === pose.anchor[i])) return
    isDropping = true
    const board = source.value
    const [face, x, y] = [pose.face === 1 ? "F" : "B", ...pose.anchor.map(millimeters)]
    const script = [
        `revise ${shown.board} ${millimeters(shown.width)} ${millimeters(shown.height)}`,
        `move ${ref} ${face} ${x} ${y} ${pose.angle}`,
        `connect ${$("width").value} ${$("pitch").value} best`,
    ]
    const wasWhole = !shown.wires.length
    let reply = wasWhole ? await ask({ ask: "edit", board, script: script.join("\n") }) : {}
    if (!reply.value) reply = await ask({ ask: "edit", board, script: script.slice(0, 2).join("\n") })
    if (!reply.value) {
        const nets = new Set(shown.refs.find(({ name }) => name === ref).pads.map(i => shown.nets[shown.copper[i].net]))
        const bare = await ask({ ask: "edit", board, script: [script[0], ...[...nets].map(net => `rip ${net}`)].join("\n") })
        reply = { value: { board: place(bare.value?.board ?? board, ref, pose) } }
    }
    isDropping = false
    write(reply.value.board)
    showPart(ref)
}

async function run(request, done) {
    const board = source.value
    document.body.setAttribute("aria-busy", "true")
    const { value, error } = await ask({ board, ...request })
    document.body.removeAttribute("aria-busy")
    if (error) return tell(`${error.line ? `Line ${error.line}: ` : ""}${error.message.split("\n", 2).join("\n")}`, true)
    if (board === source.value) await done(value)
}

const strip = () => {
    const nets = shown?.nets ?? []
    const script = [`revise ${shown.board} ${millimeters(shown.width)} ${millimeters(shown.height)}`, ...nets.map(net => `rip ${net}`)].join("\n")
    return run({ ask: "edit", script }, ({ board }) => write(board))
}

$("router").onsubmit = event => {
    event.preventDefault()
    run({ ask: "route", width: $("width").value, pitch: $("pitch").value }, ({ board, paths, vias }) => {
        news = `Routed ${paths} ${paths === 1 ? "connection" : "connections"} with ${vias} ${vias === 1 ? "via" : "vias"}. `
        write(board)
    })
}
$("rip").onclick = strip
$("undo").onclick = () => {
    write(past.pop(), { keep: false })
    $("undo").disabled = !past.length
}
$("turn").onclick = () => mover.turn()
$("flip").onclick = () => mover.flip()

for (const button of document.querySelectorAll("[data-side]:is(button)")) button.onclick = () => {
    for (const other of document.querySelectorAll(".sides button")) other.setAttribute("aria-pressed", other === button)
    root.dataset.shown = button.dataset.side
}

const name = () => shown?.board ?? "board"
const saves = {
    etch: () => save(`${name()}.etch`, source.value),
    gerber: () => run({ ask: "pack" }, ({ zip }) => save(`${name()}-gerber.zip`, unpack(zip), "application/zip")),
    kicad: () => run({ ask: "export" }, text => save(`${name()}.kicad_pcb`, text)),
    svg: () => run({ ask: "draw", style: "copper" }, text => save(`${name()}.svg`, text, "image/svg+xml")),
}
for (const button of document.querySelectorAll("[data-save]")) button.onclick = saves[button.dataset.save]

$("share").onclick = async () => {
    const link = `${location.origin}${location.pathname}#layout=${await pack(source.value)}`
    try {
        await navigator.clipboard.writeText(link)
        $("share").textContent = "Link copied"
    } catch {
        history.replaceState(null, "", link)
        $("share").textContent = "Link is in the address bar"
    }
    setTimeout(() => { $("share").textContent = "Copy a link" }, 2500)
}

async function openFile(file) {
    if (!file) return
    if (file.size > 1 << 19) return tell("This file is larger than 512 KiB, which is the limit for a layout.", true)
    write(await file.text())
}
$("file").onchange = () => { openFile($("file").files[0]); $("file").value = "" }
const paper = document.querySelector(".paper")
for (const kind of ["dragover", "dragleave", "drop"]) addEventListener(kind, event => {
    event.preventDefault()
    paper.classList.toggle("over", kind === "dragover")
    if (kind === "drop") openFile(event.dataTransfer.files[0])
})

async function openExample(key) {
    const layout = await (await fetch(new URL(`../examples/${key}.etch`, import.meta.url))).text()
    forgetLink()
    write(layout, { isOwn: false })
}
$("example").onchange = async () => {
    if ($("example").value) await openExample($("example").value)
    $("example").value = ""
}

source.oninput = () => {
    if (before !== null) past.push(before)
    before = null
    $("undo").disabled = !past.length
    keepDraft()
    inspect(source.value)
}
source.onscroll = () => { $("lines").scrollTop = source.scrollTop }
document.addEventListener("selectionchange", () => {
    if (document.activeElement !== source || !shown) return
    const line = source.value.slice(0, source.selectionStart).split("\n").length
    const part = shown.parts.find(part => part.line === line)
    if (part && part.ref !== mover.chosen) {
        mover.chosen = part.ref
        drawing.select(part.ref)
        for (const id of ["turn", "flip"]) $(id).disabled = false
    }
})

async function openLink() {
    const code = /^#layout=([\w-]+)$/.exec(location.hash)?.[1]
    if (!code) return false
    try {
        write(await unpackLink(code), { isOwn: false })
        return true
    } catch {
        news = "The link holds no layout that can be read. "
        forgetLink()
        return false
    }
}

function readDraft() {
    try { return localStorage.getItem(DRAFT) ?? "" } catch { return "" }
}

addEventListener("hashchange", async () => {
    if (!await openLink()) inspect(source.value)
})
source.value = readDraft()
if (!await openLink()) {
    if (source.value) write(source.value, { isOwn: false })
    else await openExample(FIRST)
}
