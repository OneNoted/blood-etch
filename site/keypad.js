import { BoardDrawing, shape, trackPaths } from "./board.js"
import { ask, newest } from "./engine.js"
import { pack } from "./layout.js"

const $ = id => document.getElementById(id)
const root = $("keys")
const drawing = new BoardDrawing(root)
const kernel = (await WebAssembly.instantiate(await (await fetch(new URL("kernel.wasm", import.meta.url))).arrayBuffer())).instance.exports
kernel.__wasm_call_ctors()

let model, keys, pressed = new Set(["7", "4", "5"]), turned = new Set(["4"]), traced = null

const bitOf = ({ row, column }) => 1n << BigInt((row - 1) * model.columns + column - 1)
const maskOf = labels => keys.filter(({ label }) => labels.has(label)).reduce((mask, key) => mask | bitOf(key), 0n)
const has = (mask, key) => (mask & bitOf(key)) !== 0n

function scan() {
    const [held, back] = [maskOf(pressed), model.isolated ? maskOf(turned) : 0n]
    const forward = kernel.forward_edges(held, 0n, back)
    const reverse = kernel.reverse_edges(held, 0n, back, back, model.isolated)
    const size = [BigInt(model.rows), BigInt(model.columns)]
    const low = kernel.scan(...size, forward, reverse)
    const path = key => {
        const nodes = []
        for (let left = kernel.scan_path(...size, forward, reverse, BigInt(key.row), BigInt(key.column)); left; left >>= 4n) nodes.push(Number(left & 15n))
        return nodes
    }
    return { held, low, path }
}

const wireName = node => node > model.rows ? `C${node - model.rows}` : `R${node}`

function between(a, b) {
    const [row, column] = [Math.min(a, b), Math.max(a, b) - model.rows]
    return keys.find(key => key.row === row && key.column === column)
}

function glow(nodes) {
    const nets = new Set(nodes.map(wireName))
    for (let i = 1; i < nodes.length; i++) nets.add(`K${between(nodes[i - 1], nodes[i]).tag}`)
    const wide = [1, 2].flatMap(side => trackPaths(model, side)).filter(path => nets.has(path.dataset.net))
    for (const path of wide) path.setAttribute("stroke-width", Number(path.getAttribute("stroke-width")) + 1500)
    drawing.sheet.glow.replaceChildren(...wide)
}

function story({ held, low, path }) {
    const missed = keys.filter(key => has(held, key) && !has(low, key))
    const extra = keys.filter(key => !has(held, key) && has(low, key))
    const names = list => list.map(({ label }) => label).join(", ")
    const seen = keys.filter(key => has(low, key))
    const lines = [pressed.size ? `You hold ${names(keys.filter(key => has(held, key)))}. The controller reads ${names(seen) || "nothing"}.` : "Press some keys. Three corners of a rectangle are the interesting case."]
    if (missed.length) lines.push(`${names(missed)} is missing: ${missed.length > 1 ? "those diodes block" : "its diode blocks"} the signal.`)
    const target = extra.find(({ label }) => label === traced) ?? extra[0] ?? keys.find(key => key.label === traced && has(low, key))
    const nodes = target ? path(target) : []
    if (extra.length) {
        const steps = nodes.slice(1).map((node, i) => `through ${between(nodes[i], node).label} to ${wireName(node)}`)
        lines.push(`Nobody pressed ${target.label}. The signal leaves ${wireName(nodes[0])} and goes ${steps.join(", ")}.`)
    } else if (pressed.size && !missed.length) lines.push("Every key you hold arrives, and nothing else.")
    return { lines, nodes }
}

function paint() {
    const state = scan()
    const { lines, nodes } = story(state)
    glow(nodes)
    $("story").replaceChildren(...lines.map(text => Object.assign(document.createElement("p"), { textContent: text })))
    for (const key of keys) {
        const [down, read] = [has(state.held, key), has(state.low, key)]
        const kind = down ? read ? "seen" : "missed" : read ? "ghost" : ""
        key.cap.setAttribute("class", `key ${kind}`)
        key.cap.setAttribute("aria-pressed", down)
        key.cell.className = kind
        key.cell.textContent = read ? "low" : "–"
        key.diode?.classList.toggle("turned", turned.has(key.label))
    }
    for (const button of document.querySelectorAll("[data-case]")) button.setAttribute("aria-pressed", button.dataset.case === currentCase())
}

function currentCase() {
    if (!model.isolated) return "plain"
    return turned.size ? turned.size === 1 && turned.has("4") ? "turned" : "" : "right"
}

function toggle(set, label) {
    if (!set.delete(label)) set.add(label)
    traced = label
    paint()
}

function drawKey(key, index) {
    const [x, y] = key.at
    key.cap = shape("g", { transform: `translate(${x} ${y})`, role: "button", tabindex: index ? -1 : 0, "aria-label": `Key ${key.label}` },
        shape("rect", { x: -5400, y: -4700, width: 10800, height: 9400, rx: 1500 }),
        shape("text", { "font-size": key.label.length > 3 ? 3000 : 3900 }, key.label))
    key.cap.onclick = () => { focusKey(key); toggle(pressed, key.label) }
    key.cap.onkeydown = event => {
        const steps = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }
        const step = steps[event.key]
        if (step) focusKey(keys.find(({ row, column }) => row === key.row + step[0] && column === key.column + step[1]))
        else if (event.key === " " || event.key === "Enter") toggle(pressed, key.label)
        else if (event.key.toLowerCase() === "d" && model.isolated) toggle(turned, key.label)
        else return
        event.preventDefault()
    }
    return key.cap
}

function focusKey(key) {
    if (!key) return
    for (const { cap } of keys) cap.setAttribute("tabindex", cap === key.cap ? 0 : -1)
    key.cap.focus({ preventScroll: true })
}

function drawDiode(key) {
    const [anode, cathode] = ["A", "K"].map(pin => model.copper.find(c => c.pin === `D${key.tag}.${pin}`).a)
    const [x, y] = [(anode[0] + cathode[0]) / 2, (anode[1] + cathode[1]) / 2]
    key.diode = shape("g", { class: "diode", transform: `translate(${x} ${y})` },
        shape("title", {}, `Diode of ${key.label}. Click to turn it around`),
        shape("rect", { class: "reach", x: -2600, y: -2100, width: 5200, height: 4200 }),
        shape("g", {}, shape("path", { d: "M-1300 -1000H1300L0 900Z" }), shape("path", { d: "M-1300 1000H1300", "stroke-width": 420 })))
    key.diode.onclick = () => toggle(turned, key.label)
    return key.diode
}

function drawTable() {
    const cell = (tag, text = "") => Object.assign(document.createElement(tag), { textContent: text })
    const head = document.createElement("tr")
    head.append(cell("td"), ...Array.from({ length: model.columns }, (_, i) => cell("th", `C${i + 1}`)))
    const rows = Array.from({ length: model.rows }, (_, r) => {
        const row = document.createElement("tr")
        row.append(cell("th", `R${r + 1}`), ...Array.from({ length: model.columns }, (_, c) => {
            const key = keys.find(({ row, column }) => row === r + 1 && column === c + 1)
            const slot = cell("td")
            if (key) {
                key.cell = cell("span")
                slot.append(cell("small", key.label), key.cell)
            }
            return slot
        }))
        return row
    })
    $("reading").tBodies[0].replaceChildren(head, ...rows)
}

const build = newest(async recipe => {
    const { value: made, error } = await ask({ ask: "keypad", recipe })
    const { value, error: fault } = made ? await ask({ ask: "lab", board: made.board, recipe }) : { error }
    const wrong = error ?? fault
    $("mistake").textContent = wrong ? `${wrong.line ? `Line ${wrong.line}: ` : ""}${wrong.message}` : ""
    if (wrong) return
    model = value
    keys = model.keys
    for (const set of [pressed, turned]) for (const label of set) if (!keys.some(key => key.label === label)) set.delete(label)
    drawing.show({ ...model, parts: [], refs: [], legends: [] })
    drawing.sheet.parts.replaceChildren(...keys.map(drawKey), ...model.isolated ? keys.map(drawDiode) : [])
    drawTable()
    paint()
    $("keypad-edit").href = `editor/#layout=${await pack(made.board)}`
})

const cases = {
    turned: () => ({ mode: "isolated", held: ["7", "4", "5"], back: ["4"] }),
    right: () => ({ mode: "isolated", held: ["7", "4", "5"], back: [] }),
    plain: () => ({ mode: "plain", held: ["7", "4", "5"], back: [] }),
}

for (const button of document.querySelectorAll("[data-case]")) button.onclick = () => {
    const { mode, held, back } = cases[button.dataset.case]()
    if (pressed.size < 3) pressed = new Set(held)
    turned = new Set(back)
    const recipe = $("recipe").value.replace(/\b(isolated|plain)\b/, mode)
    if (recipe === $("recipe").value) return paint()
    $("recipe").value = recipe
    build(recipe)
}
$("release").onclick = () => { pressed.clear(); paint() }
$("recipe").oninput = () => build($("recipe").value)
await build($("recipe").value)
