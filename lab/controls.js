function setChord(mask) {
  pressed=mask
  const {low}=compute(mask)
  selected=cells.find(c=>c.flag&low&~mask)||cells.find(c=>c.flag&(mask^low))||cells.find(c=>c.flag&mask)||null
  refresh()
}

function toggle(c) {
  setChord(pressed^c.flag)
}

for(const [i,entry] of cases.entries()) el("fault").add(new Option(entry.title,i))
el("fault").onchange=()=>{
  scenario=Number(el("fault").value)
  setChord(pressed)
}
el("reset").onclick=()=>setChord(0n)
el("chord").add(new Option("Custom chord",""))
el("chord").options[0].disabled=true
for(const entry of vectors) {
  el("chord").add(new Option(entry.keys==="-"?"Idle":entry.keys,String(entry.pressed)))
}
el("chord").onchange=()=>setChord(BigInt(el("chord").value))
el("step").onclick=()=>{
  const i=vectors.findIndex(v=>BigInt(v.pressed)===pressed)
  setChord(BigInt(vectors[(i+1)%vectors.length].pressed))
}
el("record").onclick=()=>{capture(pressed);refresh()}
el("all").onclick=()=>{
  for(const item of vectors) capture(BigInt(item.pressed))
  refresh()
}
el("save").onclick=()=>{
  const link=document.createElement("a")
  link.download=model.board+"-simulation.samples"
  link.href=URL.createObjectURL(new Blob([sampleFile()],{type:"text/plain"}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
el("title").textContent=`${model.board} · ${rows} × ${columns}`
drawBoard()
makeGrid()
setChord(0n)
