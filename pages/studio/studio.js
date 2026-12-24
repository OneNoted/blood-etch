function selectedPose() {
  return studio.edits.get(active)??studio.parts.get(active)
}

function writeControls(p) {
  $("part").value=p.ref
  $("x").value=fmt(p.anchor[0])
  $("y").value=fmt(p.anchor[1])
  $("angle").value=p.angle
  $("side").value=p.face
  $("value").value=p.value
  $("value").setCustomValidity("")
  $("revert").disabled=!studio.edits.has(p.ref)
}

function action(parent,text,ref,style) {
  const b=document.createElement("button")
  b.className=style
  b.textContent=text
  b.disabled=!studio.parts.has(ref)
  b.onclick=()=>choose(ref)
  parent.append(b)
}

function showFeedback(snapshot) {
  const delta=snapshot.span-studio.startSpan
  $("span").textContent=`${fmt(snapshot.span)} mm${delta?` (${delta>0?"+":""}${fmt(delta)})`:""}`
  $("span").title="Sum of all pad-center bounding box half perimeters"
  const labels=[...snapshot.clear].map(i=>job.nets[i])
  $("rip").textContent=labels.length?`Clear routing on ${labels.join(", ")}`:"Existing routing retained"
  const faults=snapshot.findings.length
  const warn=faults>0||snapshot.incomplete
  $("status").classList.toggle("warn",warn)
  $("status").textContent=snapshot.incomplete?"Partial review":faults?`${faults} conflicts`:"No conflicts"
  const list=$("warnings")
  list.replaceChildren()
  for(const finding of snapshot.findings) action(list,`${finding.title} · ${finding.text}`,finding.ref,"warn")
  if(!warn) list.textContent="Pad spacing, courtyards, mounting holes and silk. Run edit to validate the plan."
  if(snapshot.incomplete) list.append("Inspection limit reached. Validate with Etch.")
}

function refresh() {
  const current=selectedPose()
  if(current) writeControls(current)
  $("undo").disabled=!studio.undo.length
  $("redo").disabled=!studio.redo.length
  $("review").disabled=!studio.edits.size
  $("changed").hidden=!studio.edits.size
  $("changes").replaceChildren()
  for(const [ref,p] of studio.edits) {
    const [x,y]=p.anchor
    action($("changes"),`${ref} · ${names[p.face]} · ${fmt(x)}, ${fmt(y)} · ${p.angle}° · ${p.value}`,ref,"change")
  }
  showFeedback(studio.snapshot)
  renderBoard(studio.snapshot)
}

function choose(ref) {
  if(!studio.parts.has(ref)) return
  active=ref
  const p=selectedPose()
  if(!(p.face&view.face)) face(p.face)
  const [x,y]=p.anchor
  if(view.zoom>1.3) view.center=[view.face===2?job.width-x:x,y]
  sizePlot()
  refresh()
}

function update(p) {
  studio.commit(p.ref,p)
  active=p.ref
  if(!(view.face&p.face)) {
    face(p.face)
    sizePlot()
  }
  refresh()
}

function historyMove(back) {
  const ref=studio.travel(back)
  if(ref) choose(ref)
}

function moveBy(part,dx,dy,snap=false) {
  const pitch=Number($("step").value)
  const offset=(v,max)=>clip(snap?Math.round(v/pitch)*pitch:v,0,max)
  return {...part,anchor:[offset(part.anchor[0]+dx,job.width),offset(part.anchor[1]+dy,job.height)]}
}

function startDrag(e) {
  if(drag||e.button!==0) return
  e.preventDefault()
  const ref=e.target.closest("[data-ref]")?.dataset.ref
  const part=ref&&(studio.edits.get(ref)??studio.parts.get(ref))
  plot.focus()
  plot.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,part,from:coords(e),center:view.center,origin:coords(e,plot),delta:0}
  if(part) {
    active=ref
    refresh()
  }
}

function moveDrag(e) {
  const [x,y]=coords(e)
  $("location").textContent=`X ${(x/1000).toFixed(3)} · Y ${(y/1000).toFixed(3)} mm`
  if(!drag||drag.id!==e.pointerId) return
  drag.delta=Math.max(drag.delta,Math.hypot(e.clientX-drag.x,e.clientY-drag.y))
  if(drag.delta<3) return
  if(!drag.part) {
    const p=coords(e,plot)
    view.center=view.center.map((v,i)=>v+drag.origin[i]-p[i])
    sizePlot()
    return
  }
  drag.next=moveBy(drag.part,x-drag.from[0],y-drag.from[1],true)
  if(drag.frame) return
  drag.frame=requestAnimationFrame(()=>{
    if(!drag) return
    drag.frame=0
    const layout=studio.preview(drag.next)
    writeControls(drag.next)
    showFeedback(layout)
    renderBoard(layout)
  })
}

function finishDrag(e,cancel=false) {
  if(!drag||drag.id!==e.pointerId) return
  if(!cancel) moveDrag(e)
  const last=drag
  drag=null
  if(last.frame) cancelAnimationFrame(last.frame)
  if(plot.hasPointerCapture(e.pointerId)) plot.releasePointerCapture(e.pointerId)
  if(!cancel&&last.next) update(last.next)
  else refresh()
}

function fillPlan() {
  const reroute=$("connect").checked
  $("route").hidden=!reroute
  const valid=!reroute||($("width").checkValidity()&&$("pitch").checkValidity())
  const options=reroute&&{
    width:Math.round($("width").valueAsNumber*1000),
    pitch:Math.round($("pitch").valueAsNumber*1000),
    order:$("order").value
  }
  const text=valid?studio.script(options):""
  const tooLarge=new TextEncoder().encode(text).length>524288||text.split("\n").some(l=>l.length>4096)
  $("script").value=text
  $("download").disabled=!valid||tooLarge
  const blocked=studio.snapshot.findings.length>0||studio.snapshot.incomplete
  const alert=$("caution")
  alert.classList.toggle("warn",blocked||!valid||tooLarge)
  if(!valid) alert.textContent="Enter positive millimeters with at most three decimals."
  else if(tooLarge) alert.textContent="Plan exceeds the Etch input limit. Make fewer changes."
  else if(blocked) alert.textContent="Review highlighted conflicts. Run edit to check the full plan."
  else alert.textContent=reroute?"Etch must find routes and pass a full board check.":"Draft only. Affected nets lose their routes."
}

function keyAction(e) {
  if($("plan").open||e.target.matches("input,select,textarea")) return
  if(drag) {
    if(e.key==="Escape") finishDrag({pointerId:drag.id},true)
    return
  }
  const key=e.key.toLowerCase()
  if(e.ctrlKey||e.metaKey) {
    if(key==="z") {
      e.preventDefault()
      historyMove(!e.shiftKey)
    }
    return
  }
  if(key==="f") fit()
  const part=selectedPose()
  if(!part) return
  const dx=Number(key==="arrowright")-Number(key==="arrowleft")
  const dy=Number(key==="arrowdown")-Number(key==="arrowup")
  if(dx||dy) {
    e.preventDefault()
    const step=Number($("step").value)*(e.shiftKey?10:1)
    update(moveBy(part,dx*step*(view.face===2?-1:1),dy*step))
  }
  if(key==="b") update({...part,face:3-part.face})
  if(key==="r") update({...part,angle:(part.angle+90)%360})
}

function startStudio() {
  document.title=`${job.board} · Etch Studio`
  $("board").textContent=job.board
  $("size").textContent=`${fmt(job.width)} × ${fmt(job.height)} mm`
  $("location").textContent=`${job.board} · ${job.parts.length} placements`
  $("original").textContent=job.violations?`Source board has ${job.violations} ${job.violations===1?"finding":"findings"}. Use viewer for details.`:""
  if(!active) $("editing").textContent="No placed footprints. Inline pads and mounts are fixed."
  else {
    $("part").replaceChildren(...job.parts.map(p=>new Option(`${p.ref} · ${p.pattern}`,p.ref)))
    $("part").onchange=e=>choose(e.target.value)
    $("x").max=fmt(job.width)
    $("y").max=fmt(job.height)
    $("value").oninput=e=>e.target.setCustomValidity(/^[A-Za-z0-9_+-]{1,40}$/.test(e.target.value)?"":"Use 1–40 letters, digits, +, - or _")
    $("properties").onsubmit=e=>{
      e.preventDefault()
      const anchor=["x","y"].map(id=>Math.round($(id).valueAsNumber*1000))
      update({...selectedPose(),anchor,face:Number($("side").value),angle:Number($("angle").value),value:$("value").value})
      plot.focus()
    }
    $("revert").onclick=()=>update(studio.parts.get(active))
  }
  $("width").value=Math.max(.3,fmt(job.rules.track))
  $("undo").onclick=()=>historyMove(true)
  $("redo").onclick=()=>historyMove(false)
  $("review").onclick=()=>{
    fillPlan()
    $("plan").showModal()
  }
  $("plan").oninput=fillPlan
  $("close").onclick=()=>$("plan").close()
  $("select").onclick=()=>$("script").select()
  $("download").onclick=()=>{
    const blob=new Blob([$("script").value],{type:"text/plain;charset=utf-8"})
    const link=document.createElement("a")
    link.href=URL.createObjectURL(blob)
    link.download=job.board+".edit"
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  document.addEventListener("keydown",keyAction)
  plot.onpointerdown=startDrag
  plot.onpointermove=moveDrag
  window.onpointerup=e=>finishDrag(e)
  window.onpointercancel=e=>finishDrag(e,true)
  window.onblur=()=>{ if(drag) finishDrag({pointerId:drag.id},true) }
  attachCanvas()
  refresh()
}
startStudio()
