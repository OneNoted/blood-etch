let zoom=1
let center=[width/2,height/2]
let drag=null
let measuring=false
let points=[]
let preview=null

function viewport() {
  const ratio=plot.clientWidth/Math.max(1,plot.clientHeight)
  if (!ratio) return
  const w=Math.max(width,height*ratio)*1.21/zoom
  const h=w/ratio
  const x=face===2 ? width-center[0] : center[0]
  plot.setAttribute("viewBox", [x-w/2,center[1]-h/2,w,h].join(" "))
}

function fit() {
  center=[width/2,height/2]
  zoom=1
  viewport()
}

function changeZoom(factor,anchor=center) {
  const before=zoom
  zoom=Math.min(60,Math.max(.5,before*factor))
  center=center.map((v,i)=>anchor[i]+(v-anchor[i])*before/zoom)
  viewport()
}

function locationOnBoard(e) {
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(drawing.getScreenCTM().inverse())
  return [p.x,p.y]
}

function setFace(n) {
  face=n
  pressed($("front"),n===1)
  pressed($("back"),n===2)
  pressed($("both"),n===3)
  $("point").textContent=n===2 ? "Mirrored underside" : "Top view"
  draw()
  viewport()
}

function snap(e) {
  const mount=e.target.closest("[data-mount]")
  if (!e.altKey && mount) return job.mounts[Number(mount.dataset.mount)].center
  const ref=e.target.closest("[data-id]")
  const c=ref && copper[Number(ref.dataset.id)]
  if(!e.altKey && c && c.kind!=="track") return c.a
  return locationOnBoard(e).map(Math.round)
}

function drawMeasure() {
  $("rulerTrace")?.remove()
  const status=$("measure")
  status.hidden=!measuring
  if(!measuring) return
  status.textContent="Pick two points · Pads snap to center"
  if(!points.length) return
  const group=shape(drawing,"g",{id:"rulerTrace","pointer-events":"none"})
  const a=points[0]
  const b=points[1]??preview??a
  const dx=b[0]-a[0],dy=b[1]-a[1]
  status.textContent=`${mm(Math.hypot(dx,dy))} · Δx ${mm(dx)} · Δy ${mm(dy)}`
  const attrs={"vector-effect":"non-scaling-stroke"}
  segment(group,a,b,"#10151b",4,attrs)
  segment(group,a,b,"white",1.5,attrs)
  for(const p of [a,b]) shape(group,"circle",{
    cx:p[0],cy:p[1],r:scale/160/zoom,stroke:"#fff","stroke-width":2,fill:"#10151b",...attrs
  })
}

function toggleMeasure() {
  measuring=!measuring
  points=[]
  preview=null
  pressed($("ruler"),measuring)
  plot.classList.toggle("measuring",measuring)
  drawMeasure()
}

plot.onwheel=e=>{
  e.preventDefault()
  changeZoom(e.deltaY<0?1.18:1/1.18,locationOnBoard(e))
  drawMeasure()
}
plot.onpointerdown=e=>{
  if (drag || e.button!==0) return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:locationOnBoard(e),pan:false,target:e.target,point:snap(e)}
  plot.setPointerCapture(e.pointerId)
}
plot.onpointermove=e=>{
  const p=locationOnBoard(e)
  $("point").textContent=`${face===2?"Back · ":""}${xy(p)} mm`
  if(drag && drag.id===e.pointerId) {
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4) drag.pan=true
    if(drag.pan) {
      center=center.map((v,i)=>v+drag.start[i]-p[i])
      viewport()
    }
  } else if (measuring && points.length===1) {
    preview=snap(e)
    drawMeasure()
  }
}
plot.onpointerup=e=>{
  if(drag?.id!==e.pointerId) return
  const state=drag
  drag=null
  if(state.pan) return
  if(measuring) {
    if(points.length===2) points=[]
    points.push(state.point)
    preview=null
    drawMeasure()
    return
  }
  const id=state.target.closest("[data-id]")?.dataset.id
  const ref=state.target.closest("[data-ref]")?.dataset.ref
  const mount=state.target.closest("[data-mount]")?.dataset.mount
  const legend=state.target.closest("[data-silk]")?.dataset.silk
  if(legend!==undefined) selectSilk(Number(legend))
  else if(mount!==undefined) selectMount(Number(mount))
  else if(id!==undefined) selectItem(Number(id))
  else if(ref) selectPart(references.get(ref))
  else clearSelection()
}
plot.onpointercancel=plot.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId) drag=null
}
window.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target===query) return
  const key=e.key.toLowerCase()
  if(key==="escape") {
    if(measuring) toggleMeasure()
    else clearSelection()
    return
  }
  const controls={"1":"both","2":"front","3":"back","p":"bodies","s":"silk","a":"airwires","m":"ruler","f":"fit","-":"smaller","+":"larger","=":"larger"}
  if(Object.hasOwn(controls,key)) {
    e.preventDefault()
    $(controls[key]).click()
  }
}
$("board").textContent=board
document.title=`${board} | Etch`
$("size").textContent=dimensions
$("review").textContent=violations ? `${violations} ${violations===1?"finding":"findings"}` : "Checks passed"
$("review").classList.toggle("bad",violations>0)
$("review").onclick=()=>switchTab("issues")
$("both").onclick=()=>setFace(3)
$("front").onclick=()=>setFace(1)
$("back").onclick=()=>setFace(2)
$("silk").hidden=job.legends.length===0
$("silk").onclick=()=>{
  silk=!silk
  pressed($("silk"),silk)
  draw()
}
$("bodies").onclick=()=>{
  bodies=!bodies
  pressed($("bodies"),bodies)
  draw()
}
$("airwires").onclick=()=>{
  air=!air
  pressed($("airwires"),air)
  draw()
}
$("ruler").onclick=toggleMeasure
$("larger").onclick=()=>{changeZoom(1.5);drawMeasure()}
$("smaller").onclick=()=>{changeZoom(1/1.5);drawMeasure()}
$("fit").onclick=()=>{fit();drawMeasure()}
for (const name of ["nets","parts","issues"]) $(name).onclick=()=>switchTab(name)
query.oninput=showRows
new ResizeObserver(viewport).observe(plot)
draw()
fit()
showRows()

function focusBounds([l,t,r,b]) {
  const ratio=plot.clientWidth/Math.max(1,plot.clientHeight)
  center=[(l+r)/2,(t+b)/2]
  zoom=Math.max(1,Math.min(60,.5*Math.max(width,height*ratio)/Math.max(r-l,(b-t)*ratio,1)))
  viewport()
  drawMeasure()
}
