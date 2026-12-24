"use strict"

const el=id=>document.getElementById(id)
const {board,width,height,tip,error,pitch,contacts,steps,mounts}=JSON.parse(el("scene").textContent)
const colors=["#a4ecdb","#ffbf91"]
const held=index=>contacts[index-1]
const mm=n=>(n/1000).toFixed(3)
const names=pair=>pair.map(i=>held(i).pin)
const answers=Array(steps.length).fill("")
let cursor=0
let dirty=false

function svg(parent,name,attributes) {
  const shape=document.createElementNS("http://www.w3.org/2000/svg",name)
  for(const [key,value] of Object.entries(attributes)) shape.setAttribute(key,value)
  parent.append(shape)
  return shape
}

function map(face,pair) {
  const figure=document.createElement("figure")
  const label=document.createElement("figcaption")
  label.textContent=face===1?"FRONT":"BACK · MIRRORED X"
  figure.append(label)
  const pad=0.05*Math.max(width,height)
  const image=svg(figure,"svg",{viewBox:[-3*pad,-pad,width+6*pad,height+2*pad].join(" ")})
  const flip=x=>face===1?x:width-x
  const base="#2f5254"
  const dark="#142e34"
  svg(image,"rect",{width,height,fill:base})
  for(const [x,y,d] of mounts) svg(image,"circle",{cx:flip(x),cy:y,r:d/2,fill:dark})
  for(const c of contacts) {
    if(!(c.layers&face)) continue
    const [x,y]=c.pad
    svg(image,"rect",{x:flip(x)-c.width/2,y:y-c.height/2,width:c.width,height:c.height,
      rx:c.shape==="rect"?0:Math.min(c.width,c.height)/2,fill:"#8aa6a5"})
    if(c.drill) svg(image,"circle",{cx:flip(x),cy:y,r:c.drill/2,fill:dark})
  }
  for(const [i,index] of pair.entries()) {
    const c=held(index)
    if(c.face!==face) continue
    const [x,y]=c.target
    const r=Math.min(pitch*.45,pad*.62)
    const ink=colors[i]
    const group=svg(image,"g",{transform:`translate(${x},${y})`})
    svg(group,"circle",{r,fill:dark,stroke:ink,"stroke-width":r*.22})
    svg(group,"circle",{r:tip/2,fill:ink})
    const other=held(pair[1-i])
    const sign=other.face!==face||x===other.target[0]?(i===0?-1:1):(x<other.target[0]?-1:1)
    const anchor=sign<0?"end":"start"
    svg(group,"path",{d:`M${sign*r} 0h${sign*pad*.45}`,stroke:ink,"stroke-width":pad*.07})
    const digits=svg(group,"text",{x:sign*(r+pad*.55),y:pad*.22,"text-anchor":anchor,fill:ink,
      "font-family":"monospace","font-size":pad*.72,"font-weight":700,stroke:dark,"stroke-width":pad*.17,
      "paint-order":"stroke"})
    digits.textContent=index
  }
  el("maps").append(figure)
}

function nextBlank(from) {
  const blank=answers.indexOf("",from)
  return blank<0?answers.indexOf(""):blank
}

function render() {
  const done=answers.filter(Boolean).length
  const total=steps.length
  const pair=steps[cursor]||[]
  el("position").textContent=total?`Step ${cursor+1} / ${total}`:"No pairs"
  el("count").textContent=`${done} recorded`
  document.querySelector("progress").value=total?done/total:0
  for(const [i,index] of pair.entries()) {
    const site=held(index)
    const [x,y]=site.target
    const node=el(i===0?"left":"right")
    const id=document.createElement("b")
    id.textContent=`#${index}`
    const text=document.createElement("span")
    text.textContent=`${site.pin} · ${site.face===1?"Front":"Back"}`
    const pos=document.createElement("small")
    pos.textContent=`${mm(x)}, ${mm(y)} mm`
    text.append(pos)
    node.replaceChildren(id,text)
  }
  el("maps").replaceChildren()
  for(const face of [1,2]) if(pair.some(i=>held(i).face===face)) map(face,pair)
  el("back").disabled=cursor===0
  el("next").disabled=cursor+1>=total
  el("pending").disabled=done===total
  el("clear").disabled=!answers[cursor]
  el("join").disabled=el("apart").disabled=total===0
  el("outcome").textContent=(answers[cursor]||"Blank")+(total===done?" · Sheet full":"")
  el("save").textContent=dirty?"Save readings *":"Save readings"
}

function record(result) {
  if(!steps.length) return
  el("status").textContent=""
  dirty=true
  answers[cursor]=result
  const next=nextBlank(cursor+1)
  if(result && next>=0) cursor=next
  render()
}

function readings() {
  let text=`observe ${board}\n`
  for(const [i,outcome] of answers.entries()) {
    if(outcome) text+=`${outcome} ${names(steps[i]).join(" ")}\n`
  }
  return text
}

function resume(text) {
  const rows=text.trim().split(/\r?\n/)
  if(rows.shift()!==`observe ${board}`) throw Error("Board name does not match.")
  const positions=new Map()
  for(const [i,pair] of steps.entries()) positions.set(names(pair).sort().join(" "),i)
  const values=answers.map(()=>"")
  for(const row of rows) {
    const [result,...pair]=row.trim().split(/\s+/)
    const n=positions.get(pair.sort().join(" "))
    if(n===undefined || values[n] || !["join","apart"].includes(result))
      throw Error("Use a saved sheet with unique pairs from this sequence.")
    values[n]=result
  }
  if(dirty && !confirm("Replace unsaved readings?")) return
  for(let i=0;i<values.length;i++) answers[i]=values[i]
  dirty=false
  cursor=Math.max(0,nextBlank(0))
  el("status").textContent=""
  render()
}

el("board").textContent=board
el("info").textContent=`${contacts.length} probes · Ø ${mm(tip)} mm · ±${mm(error)} mm · Pitch ${mm(pitch)} mm`
el("save").onclick=()=>{
  const link=document.createElement("a")
  link.download=board+".readings"
  link.href=URL.createObjectURL(new Blob([readings()],{type:"text/plain"}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  dirty=false
  render()
}
el("resume").onclick=()=>el("upload").click()
el("upload").onchange=async event=>{
  const file=event.target.files[0]
  if(!file) return
  event.target.value=""
  try {
    if(file.size>524288) throw Error("File exceeds 512 KiB.")
    resume(await file.text())
  } catch(e) { el("status").textContent=e.message }
}
el("join").onclick=()=>record("join")
el("apart").onclick=()=>record("apart")
el("clear").onclick=()=>record("")
el("back").onclick=()=>{cursor--;render()}
el("next").onclick=()=>{cursor++;render()}
el("pending").onclick=()=>{cursor=nextBlank(cursor+1);render()}
document.addEventListener("keydown",event=>{
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey) return
  const id={j:"join",a:"apart",arrowleft:"back",arrowright:"next"}[event.key.toLowerCase()]
  if(id) {event.preventDefault();el(id).click()}
})
window.addEventListener("beforeunload",event=>{
  if(dirty) {event.preventDefault();event.returnValue=true}
})
render()
