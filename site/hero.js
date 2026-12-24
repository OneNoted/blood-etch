import { BoardDrawing } from "./board.js"
import { ask, newest, save, unpack } from "./engine.js"
import { findPlace, pack, place } from "./layout.js"
import { Mover } from "./moves.js"

const RULES = { width: "0.4", pitch: "0.635" }
const FIRST = "U1"
const $ = id => document.getElementById(id)
const root = $("board")
const upright = matchMedia("(max-width: 700px)")
const watchers = []
const original = await (await fetch(new URL("examples/dice.etch", import.meta.url))).text()

let layout, drawing, mover, routed, links, speaking

export function whenRouted(watcher) {
    watchers.push(watcher)
    if (routed) watcher(routed)
}

const route = newest(async board => show(board, await ask({ ask: "settle", board, ...RULES })))

function show(board, { open, scene, plan, error, spent }) {
    if (!open) return tell(error.message, true)
    if (plan) routed = { board: plan.board, scene }
    drawing.show(open, plan ? scene : { ...routed.scene, copper: routed.scene.copper.filter(({ kind }) => kind === "track") })
    drawing.showWires(plan ? null : open)
    drawing.showIssues(plan ? null : open)
    drawing.select(mover.chosen)
    if (mover.chosen) mover.follow()
    root.classList.toggle("stuck", !plan)
    $("gerber").disabled = !plan
    links = open.wires.length
    if (!plan) return tell(reason(open), true)
    report(plan, scene, spent)
    if (board === layout) for (const watcher of watchers) watcher(routed)
}

function report(plan, { routing, violations }, spent) {
    $("links").textContent = `${plan.paths} of ${links}`
    $("vias").textContent = plan.vias
    $("copper").textContent = `${Math.round(routing.reduce((sum, { length }) => sum + length, 0) / 1000)} mm`
    $("spent").textContent = `${Math.max(1, Math.round(spent))} ms`
    tell(violations ? `${violations} findings` : "no violations", false)
}

function tell(words, isWrong) {
    $("check").textContent = words
    $("check").classList.toggle("wrong", isWrong)
    if (!isWrong) return
    $("links").textContent = `0 of ${links}`
    for (const id of ["vias", "copper", "spent"]) $(id).textContent = "–"
}

function reason({ issues }) {
    const found = issues.filter(({ code }) => code !== "open")
    const best = found.find(({ code }) => code === "courtyard" || code.startsWith("mount")) ?? found[0]
    return best ? best.why : "no way through for every track, move it a little"
}

function describe(ref) {
    const { number, text } = findPlace(layout, ref)
    $("number").textContent = `Line ${number}`
    $("line").replaceChildren(...text.split(" ").flatMap((word, i) => {
        const node = document.createElement(i > 3 && i < 8 ? "b" : "span")
        node.textContent = word
        return [node, " "]
    }))
}

function locate({ clientX, clientY }) {
    const { left, right, top, width, height } = root.getBoundingClientRect()
    const size = drawing.scene
    if (upright.matches) return [(clientY - top) / height * size.width, (right - clientX) / width * size.height]
    return [(clientX - left) / width * size.width, (clientY - top) / height * size.height]
}

function change(ref, pose) {
    layout = place(layout, ref, pose)
    describe(ref)
    $("hint").hidden = true
    route(layout)
}

function announce(ref) {
    clearTimeout(speaking)
    speaking = setTimeout(() => {
        $("spoken").textContent = `${ref} moved. Links: ${$("links").textContent}. Check: ${$("check").textContent}.`
    }, 600)
}

const settled = () => Promise.race([
    Promise.allSettled(root.getAnimations({ subtree: true }).map(({ finished }) => finished)),
    new Promise(done => root.addEventListener("pointerdown", done, { once: true })),
])

async function start() {
    layout = original
    const reply = await ask({ ask: "settle", board: layout, ...RULES })
    await settled()
    drawing ??= new BoardDrawing(root, { moves: true })
    mover ??= new Mover(drawing, { snap: 635, locate, isTurned: () => upright.matches, choose: describe, change, drop: announce })
    mover.load(reply.open.parts)
    show(layout, reply)
    mover.choose(FIRST)
}

await start()
root.classList.add("ready")
$("hint").hidden = false
for (const id of ["turn", "flip"]) {
    $(id).onclick = () => mover[id]()
    $(id).disabled = false
}
$("again").onclick = start
$("gerber").onclick = async () => {
    const { value } = await ask({ ask: "pack", board: routed.board })
    save("Dice-gerber.zip", unpack(value.zip), "application/zip")
}
whenRouted(async ({ board }) => { $("edit").href = `editor/#layout=${await pack(board)}` })
