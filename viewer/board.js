"use strict"

const $ = id => document.getElementById(id)
const job = JSON.parse($("scene").textContent)
const { board, width, height, copper, nets, parts, refs, wires, issues, islands, violations, routing, wiring } = job
const dimensions = `${width / 1000} × ${height / 1000} mm`
const expected = new Map(wiring.map(x => [x.pin, x]))
const placements = new Map(parts.map(x => [x.ref, x]))
const references = new Map(refs.map(x => [x.name, x]))
const signal = nets.map(() => ({ all: [], pads: [], islands: [], wires: [] }))
const islandOf = []
copper.forEach((c, i) => {
  signal[c.net].all.push(i)
  if (c.pin) signal[c.net].pads.push(i)
})
islands.forEach((list, i) => {
  signal[copper[list[0]].net].islands.push(i)
  for (const id of list) islandOf[id] = i
})
wires.forEach(w => signal[copper[w.from].net].wires.push(w))

const plot = $("plot")
const drawing = $("drawing")
const scale = Math.max(width, height)
const mm = n => `${+(n / 1000).toFixed(3)} mm`
const xy = p => `${+(p[0] / 1000).toFixed(3)}, ${+(p[1] / 1000).toFixed(3)}`
const layer = n => ["Change face", "Front", "Back", "Through"][n]
const pressed = (target, yes) => target.setAttribute("aria-pressed", yes)
const ink = ["", "#ff8e69", "#5abaff", "#ffd27d"]
let face = 3
let bodies = true
let air = true
let selection = null
let elements = new Map()
let bodyElements = new Map()
let airElements = new Map()
let tab = "nets"

function shape(parent, tag, attrs) {
  const item = document.createElementNS("http://www.w3.org/2000/svg", tag)
  for (const [k,v] of Object.entries(attrs)) item.setAttribute(k, v)
  parent.append(item)
  return item
}

function segment(parent, a, b, color, size, rest = {}) {
  return shape(parent, "line", {
    x1: a[0], y1: a[1], x2: b[0], y2: b[1],
    stroke: color, "stroke-width": size, "stroke-linecap": "round", ...rest
  })
}

function textAt(parent, x, y, label, size, color) {
  const element = shape(parent, "text", {
    "text-anchor": "middle", "font-size": size, fill: color, "font-family": "monospace",
    transform: `translate(${x} ${y}) scale(${face === 2 ? -1 : 1} 1)`
  })
  element.textContent = label
  return element
}

function drawPart(p) {
  const group = shape(drawing, "g", {"data-ref": p.ref})
  const color = p.face === 1 ? "#beefd8" : "#b2daff"
  const size = Math.min(1150, scale * .03)
  const [x,y] = p.anchor
  if (p.bounds) {
    const [l,t,r,b] = p.bounds
    shape(group, "rect", {
      x:l, y:t, width:r-l, height:b-t, fill:"none",
      stroke:color, "stroke-width":100, "stroke-dasharray":p.face === 2 ? "250 170" : "none"
    })
  }
  const top = p.bounds?.[1] ?? y - size
  const labelY = top < size * 1.5 ? (p.bounds?.[3] ?? y) + size * 1.2 : top - size * .35
  textAt(group, x, labelY, p.ref, size, color)
  bodyElements.set(p.ref, group)
}

function drawCopper(c, i) {
  const [x, y] = c.a
  const fill = ink[c.layers]
  const group = shape(drawing, "g", {"data-id":i})
  if (c.kind === "track") {
    segment(group, c.a, c.b, fill, c.width)
  } else if (c.height) {
    shape(group, "rect", {
      x:x-c.width/2, y:y-c.height/2, width:c.width, height:c.height,
      rx:c.shape === "oval" ? Math.min(c.width,c.height)/2 : 0, fill
    })
  } else {
    shape(group, "circle", {cx:x,cy:y,r:c.width/2,fill})
    shape(group, "circle", {cx:x,cy:y,r:c.hole/2,fill:"#10151b"})
  }
  shape(group, "title", {}).textContent = `${c.pin || c.kind} · ${nets[c.net]} · line ${c.line}`
  elements.set(i, group)
}

function draw() {
  drawing.replaceChildren()
  elements.clear()
  bodyElements.clear()
  airElements.clear()
  drawing.setAttribute("transform", face === 2 ? `translate(${width} 0) scale(-1 1)` : "")
  shape(drawing, "rect", { width, height, fill:"#133f36", stroke:"#82b89c", "stroke-width":scale/560 })
  shape(drawing, "rect", { width, height, fill:"url(#grid)" })
  if (bodies) parts.filter(p => p.face & face).forEach(drawPart)
  for (const side of [2,1,3]) {
    if (!(side & face)) continue
    for (const track of [true,false]) {
      copper.forEach((c,i) => {
        if (c.layers === side && (c.kind === "track") === track) drawCopper(c,i)
      })
    }
  }
  if (air) for (const w of wires) {
    const from = copper[w.from]
    const to = copper[w.to]
    if (!((from.layers | to.layers) & face)) continue
    const line = segment(drawing,from.a,to.a,"#ffdf97",1.6,{
      "vector-effect":"non-scaling-stroke","stroke-dasharray":"5 5","pointer-events":"none"
    })
    airElements.set(w,line)
  }
  highlight()
  drawMeasure()
}

function highlight() {
  $("markers")?.remove()
  const markers = shape(drawing, "g", {id:"markers","pointer-events":"none"})
  const ids = new Set(selection?.ids)
  const activeRefs = new Set(Array.from(ids, i => copper[i].pin.split(".")[0]))
  const active = ids.size > 0
  for (const [i,node] of elements) node.style.opacity = !active || ids.has(i) ? 1 : .15
  for (const [ref,node] of bodyElements) node.style.opacity = !active || activeRefs.has(ref) ? 1 : .22
  for (const [wire,node] of airElements) node.style.opacity = !active || ids.has(wire.from) || ids.has(wire.to) ? 1 : .12
  for (const i of selection?.mark ?? []) {
    if (!elements.has(i)) continue
    const c = copper[i]
    const color = selection.kind === "issue" ? "#ff947d" : "#f7ffff"
    if (c.kind === "track") {
      segment(markers,c.a,c.b,color,2,{"vector-effect":"non-scaling-stroke"})
    } else {
      shape(markers, "circle", {
        cx:c.a[0],cy:c.a[1],r:Math.max(c.width,c.height)/2+230,
        fill:"none",stroke:color,"stroke-width":2,"vector-effect":"non-scaling-stroke"
      })
    }
  }
}
