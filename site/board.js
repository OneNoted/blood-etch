const NS = "http://www.w3.org/2000/svg"
const SHEETS = ["film", "mounts", "glow", "back", "front", "plated", "drills", "silk", "wires", "parts", "flags"]

export function shape(name, attributes = {}, ...children) {
    const node = document.createElementNS(NS, name)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    node.append(...children)
    return node
}

const line = ([x1, y1], [x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`
const disk = ([cx, cy], width) => shape("circle", { cx, cy, r: width / 2 })
const box = ([left, top, right, bottom], attributes) =>
    shape("rect", { x: left, y: top, width: right - left, height: bottom - top, ...attributes })

function land({ a: [x, y], width, height, shape: form }) {
    const rx = form === "rect" ? 0 : Math.min(width, height) / 2
    return shape("rect", { x: x - width / 2, y: y - height / 2, width, height, rx })
}

export function trackPaths(scene, side) {
    const runs = new Map()
    for (const c of scene.copper) {
        if (c.kind !== "track" || c.layers !== side) continue
        const key = `${c.net} ${c.width}`
        runs.set(key, (runs.get(key) ?? "") + line(c.a, c.b))
    }
    return [...runs].map(([key, d]) => {
        const [net, width] = key.split(" ").map(Number)
        return shape("path", { d, "stroke-width": width, "data-net": scene.nets[net] }, shape("title", {}, scene.nets[net]))
    })
}

export class BoardDrawing {
    constructor(root, { moves = false } = {}) {
        this.root = root
        this.moves = moves
        this.nodes = new Map()
        this.sheet = {}
        for (const name of SHEETS) this.sheet[name] = shape("g", { class: name })
        root.replaceChildren(...SHEETS.map(name => this.sheet[name]))
    }

    show(scene, routed = scene) {
        this.scene = scene
        const { film, mounts, back, front, plated, drills, silk } = this.sheet
        film.replaceChildren(box([0, 0, scene.width, scene.height]))
        this.root.setAttribute("viewBox", `0 0 ${scene.width} ${scene.height}`)
        mounts.replaceChildren(...scene.mounts.flatMap(({ center, hole, head }) => [disk(center, head), disk(center, hole)]))
        const pads = { 1: [], 2: [], 3: [] }
        const holes = []
        this.pads = scene.copper.map(c => {
            if (c.kind === "track" || c.kind === "via") return []
            const pad = c.height ? land(c) : disk(c.a, c.width)
            const hole = c.hole ? [disk(c.a, c.hole)] : []
            pads[c.layers].push(pad)
            holes.push(...hole)
            return [pad, ...hole]
        })
        for (const via of routed.copper.filter(({ kind }) => kind === "via")) {
            pads[3].push(disk(via.a, via.width))
            holes.push(disk(via.a, via.hole))
        }
        back.replaceChildren(...trackPaths(routed, 2), ...pads[2])
        front.replaceChildren(...trackPaths(routed, 1), ...pads[1])
        plated.replaceChildren(...pads[3])
        drills.replaceChildren(...holes)
        silk.replaceChildren(...(scene.legends ?? []).map(({ width, strokes, face }) => shape("path", {
            d: strokes.map(([ax, ay, bx, by]) => line([ax, ay], [bx, by])).join(""), "stroke-width": width, "data-side": face,
        })))
        this.showParts()
    }

    showParts() {
        const { parts, refs } = this.scene
        this.refs = new Map(refs.map(entry => [entry.name, entry]))
        for (const part of parts) {
            const node = this.nodes.get(part.ref) ?? this.addPart(part.ref)
            const extent = this.refs.get(part.ref).extent
            const body = part.bounds ?? extent
            const reach = [0, 1].map(i => Math.min(extent[i], body[i])).concat([2, 3].map(i => Math.max(extent[i], body[i])))
            node.dataset.side = part.face
            node.replaceChildren(box(reach, { class: "reach" }), box(body, { class: "body" }), label(part, body))
            node.removeAttribute("transform")
            node.setAttribute("aria-label", `${part.ref}, ${part.value}, on the ${part.face === 1 ? "front" : "back"}`)
        }
        const known = new Set(parts.map(({ ref }) => ref))
        for (const [ref, node] of this.nodes) {
            if (known.has(ref)) continue
            node.remove()
            this.nodes.delete(ref)
        }
    }

    addPart(ref) {
        const node = shape("g", { class: "part", "data-ref": ref })
        if (this.moves) {
            node.setAttribute("tabindex", 0)
            node.setAttribute("role", "button")
        }
        this.sheet.parts.append(node)
        this.nodes.set(ref, node)
        return node
    }

    shift(ref, dx, dy) {
        const at = `translate(${dx} ${dy})`
        this.nodes.get(ref)?.setAttribute("transform", at)
        for (const pad of this.refs.get(ref)?.pads ?? []) {
            for (const node of this.pads[pad]) node.setAttribute("transform", at)
        }
    }

    showWires(scene) {
        this.sheet.wires.replaceChildren(...(scene?.wires ?? []).map(({ from, to }) =>
            shape("path", { d: line(scene.copper[from].a, scene.copper[to].a) })))
    }

    showIssues(scene) {
        const issues = (scene?.issues ?? []).filter(({ code }) => code !== "open")
        const marked = new Set(issues.flatMap(({ features }) => features))
        this.sheet.flags.replaceChildren(...[...marked].map(i => {
            const { a, b, width, height } = scene.copper[i]
            return disk([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Math.max(width, height) + 1800)
        }))
    }

    select(ref) {
        for (const [name, node] of this.nodes) {
            node.classList.toggle("chosen", name === ref)
            if (this.moves) node.setAttribute("aria-pressed", name === ref)
        }
    }
}

function label({ ref, value }, [left, top, right, bottom]) {
    const [x, y, room] = [(left + right) / 2, (top + bottom) / 2, Math.min(right - left, bottom - top)]
    const size = Math.min(1700, Math.max(700, room * .8))
    if (room < 5500) return shape("g", { class: "label" }, shape("text", { x, y, "font-size": size }, ref))
    return shape("g", { class: "label" },
        shape("text", { x, y: y - size * .45, "font-size": size }, ref),
        shape("text", { x, y: y + size * .6, "font-size": size * .7 }, value))
}
