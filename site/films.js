import { shape } from "./board.js"
import { ask, save } from "./engine.js"
import { whenRouted } from "./hero.js"

const NAMES = {
    "F.Cu": "Front copper", "B.Cu": "Back copper", "F.Mask": "Front solder mask", "B.Mask": "Back solder mask", "F.Paste": "Front paste",
    "B.Paste": "Back paste", "F.SilkS": "Front lettering", "B.SilkS": "Back lettering", "Edge.Cuts": "Outline", drill: "Holes",
}
const INK = { "F.Cu": "front", "F.Mask": "front", "F.Paste": "front", "B.Cu": "back", "B.Mask": "back", "B.Paste": "back" }
const THINNEST = .3
const holder = document.getElementById("films")
const films = new Map()

function readGerber(text) {
    const tools = new Map()
    const marks = []
    let tool, x = 0, y = 0
    for (const [, id, form, size] of text.matchAll(/%ADD(\d+)([CRO]),([\d.X]+)\*%/g)) {
        const [width, height = width] = size.split("X").map(Number)
        tools.set(id, { form, width, height })
    }
    for (const row of text.split("\n")) {
        const pick = /^D(\d\d+)\*$/.exec(row)
        if (pick) tool = tools.get(pick[1])
        const step = /^(?:X(-?\d+))?(?:Y(-?\d+))?D0([123])\*$/.exec(row)
        if (!step) continue
        const [nx, ny] = [step[1] ? step[1] / 1e6 : x, step[2] ? -step[2] / 1e6 : y]
        if (step[3] === "1") marks.push(shape("path", { d: `M${x} ${y}L${nx} ${ny}`, "stroke-width": Math.max(tool.width, THINNEST) }))
        if (step[3] === "3") {
            const rx = tool.form === "R" ? 0 : Math.min(tool.width, tool.height) / 2
            marks.push(shape("rect", { x: nx - tool.width / 2, y: ny - tool.height / 2, width: tool.width, height: tool.height, rx }))
        }
        ;[x, y] = [nx, ny]
    }
    return marks
}

function readDrill(text) {
    const sizes = new Map([...text.matchAll(/^(T\d+)C([\d.]+)$/gm)].map(([, tool, size]) => [tool, Number(size)]))
    let size
    return text.split("\n").flatMap(row => {
        if (sizes.has(row)) size = sizes.get(row)
        const at = /^X(-?[\d.]+)Y(-?[\d.]+)$/.exec(row)
        return at ? [shape("circle", { cx: at[1], cy: -at[2], r: size / 2 })] : []
    })
}

function addFilm({ layer }) {
    const picture = shape("svg", { class: `plot ${INK[layer] ?? "ink"}`, role: "img", "aria-label": NAMES[layer] })
    const [button, name, note, count] = ["button", "strong", "span", "span"].map(tag => document.createElement(tag))
    name.textContent = NAMES[layer]
    button.type = "button"
    button.append(picture, name, note, count)
    holder.append(button)
    const film = { picture, button, note, count }
    films.set(layer, film)
    return film
}

async function showFilms({ board, scene }) {
    const { value } = await ask({ ask: "pack", board })
    if (!value) return
    for (const file of value.files) {
        const { picture, button, note, count } = films.get(file.layer) ?? addFilm(file)
        picture.setAttribute("viewBox", `0 0 ${scene.width / 1000} ${scene.height / 1000}`)
        picture.replaceChildren(...file.layer === "drill" ? readDrill(file.text) : readGerber(file.text))
        note.textContent = file.name
        count.textContent = file.objects ? `${file.objects} objects` : "empty"
        button.onclick = () => save(file.name, file.text)
        button.title = `Download ${file.name}`
    }
}

whenRouted(showFilms)
