const $=id=>document.getElementById(id)
const {model:job,kernel}=JSON.parse($("scene").textContent)
const bytes=Uint8Array.from(kernel.match(/../g),v=>parseInt(v,16))
const studio=new Studio(job,new PlacementKernel(bytes))
const plot=$("plot")
const drawing=$("drawing")
const colors=["","#ff9773","#62bbfc","#ffdc89"]
const accent="#d4ff8a"
const danger="#ff9288"
const unit=Math.max(job.width,job.height)/100
const fmt=n=>+(n/1000).toFixed(3)
const names=["","Front","Back"]
const clip=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
const view={face:3,center:[job.width/2,job.height/2],zoom:1,silk:true,guides:true}
let active=job.parts[0]?.ref
let drag=null

function shape(root,type,attributes) {
  const item=document.createElementNS("http://www.w3.org/2000/svg",type)
  for(const [key,value] of Object.entries(attributes)) item.setAttribute(key,value)
  root.appendChild(item)
  return item
}

function rect(root,[x,y,r,b],style) {
  return shape(root,"rect",{x,y,width:r-x,height:b-y,...style})
}

function line(root,[x1,y1],[x2,y2],stroke,width,attrs={}) {
  shape(root,"line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-linecap":"round",...attrs})
}

function drawCopper(root,c) {
  const [cx,cy]=c.a,fill=colors[c.layers]
  if(c.kind==="track") {
    line(root,c.a,c.b,fill,c.width,{"stroke-opacity":.73})
    return
  }
  if(c.height) rect(root,padBounds(c),{fill,rx:c.shape==="oval"?Math.min(c.width,c.height)/2:0})
  else {
    shape(root,"circle",{cx,cy,r:c.width/2,fill})
    shape(root,"circle",{cx,cy,r:c.hole/2,fill:"#10191c"})
  }
}

function outline(root,p,snap) {
  const g=shape(root,"g",{"data-ref":p.ref})
  const focused=p.ref===active
  const warning=snap.affected.has(p.ref)
  const stroke=warning?danger:focused?accent:p.face===1?"#c7e4da":"#90d2ff"
  const w=Math.min(110,Math.max(52,unit*.1))
  const highlight=focused||warning||studio.edits.has(p.ref)
  if(p.yard&&highlight) rect(g,p.yard,{fill:"none",stroke,"stroke-dasharray":"170 110","stroke-width":w})
  rect(g,p.bounds??p.box,{fill:focused?"#3b6545":"#152728","fill-opacity":focused ? .97 : .82,
    stroke,"stroke-width":focused?w*1.65:w,"stroke-opacity":highlight?1:.8,rx:Math.min(w*1.5,120)})
  for(const pad of p.pads) if(pad.layers&view.face) drawCopper(g,pad)
  const [x,y]=p.anchor
  const size=Math.max(520,Math.min(unit*1.25,1450))
  let labelY=p.box[1]-size*.9
  if(labelY<0) labelY=p.box[3]+size*.9
  const t=shape(g,"text",{transform:`translate(${x} ${labelY}) scale(${view.face===2?-1:1} 1)`,
    "font-family":"monospace","font-size":size,"font-weight":"bold","text-anchor":"middle",
    "dominant-baseline":"middle","paint-order":"stroke",stroke:"#113934","stroke-width":size*.33,fill:stroke})
  t.textContent=p.ref
  if(focused) {
    const radius=Math.min(330,unit*.46)
    line(g,[x-radius,y],[x+radius,y],accent,w)
    line(g,[x,y-radius],[x,y+radius],accent,w)
  }
  shape(g,"title",{}).textContent=`${p.ref} · ${p.value} · ${names[p.face]} · ${fmt(x)}, ${fmt(y)} mm`
}

function renderBoard(snap) {
  const root=document.createDocumentFragment()
  drawing.setAttribute("transform",view.face===2?`translate(${job.width} 0) scale(-1 1)`:"")
  const area=[0,0,job.width,job.height]
  rect(root,area,{fill:"#123f38",stroke:"#90bfb1","stroke-width":unit*.13,rx:unit*.25})
  rect(root,area,{fill:"url(#dots)"})
  for (const mount of job.mounts) {
    const [cx,cy]=mount.center
    shape(root,"circle",{cx,cy,r:mount.head/2,stroke:"#68a692","stroke-width":90,"stroke-dasharray":"270 145",fill:"none"})
    shape(root,"circle",{cx,cy,r:mount.hole/2,fill:"#10191c"})
  }
  const tracks=shape(root,"g",{"pointer-events":"none"})
  for(const side of [2,1,3]) {
    if(!(view.face&side)) continue
    for(const c of snap.visible) {
      if(c.layers!==side) continue
      if(c.pin) {
        const owner=studio.parts.get(c.pin.split(".")[0])
        if(owner&&(owner.face&view.face)) continue
      }
      drawCopper(tracks,c)
    }
  }
  if(view.silk) {
    const silks=shape(root,"g",{"pointer-events":"none"})
    for(const mark of job.legends) {
      if(mark.face!==(view.face===2?2:1)) continue
      for(const [x,y,u,v] of mark.strokes) line(silks,[x,y],[u,v],"#e3f2d4",mark.width)
    }
  }
  for(const p of snap.parts) if(p.ref!==active&&(p.face&view.face)) outline(root,p,snap)
  const selected=snap.parts.find(p=>p.ref===active)
  if(selected&&(selected.face&view.face)) outline(root,selected,snap)
  if(view.guides) {
    const guides=shape(root,"g",{"pointer-events":"none"})
    for(const [a,b] of snap.hints) line(guides,a,b,"#f1ff8a",unit*.12,{"stroke-dasharray":`${unit*.43} ${unit*.32}`})
  }
  drawing.replaceChildren(root)
}

function sizePlot() {
  const ratio=plot.clientWidth/Math.max(1,plot.clientHeight)
  const w=Math.max(job.width,job.height*ratio)*1.13/view.zoom
  const h=w/Math.max(.01,ratio)
  const [x,y]=view.center
  plot.setAttribute("viewBox",`${x-w/2} ${y-h/2} ${w} ${h}`)
}

function coords(event,element=drawing) {
  const pos=new DOMPoint(event.clientX,event.clientY).matrixTransform(element.getScreenCTM().inverse())
  return [pos.x,pos.y]
}

function zoom(factor,origin=view.center) {
  const next=clip(view.zoom*factor,.65,20)
  view.center=origin.map((v,i)=>v+(view.center[i]-v)*view.zoom/next)
  view.zoom=next
  sizePlot()
}

function fit() {
  view.zoom=1
  view.center=[job.width/2,job.height/2]
  sizePlot()
}

function face(side) {
  if((view.face===2)!==(side===2)) view.center[0]=job.width-view.center[0]
  view.face=side
  for(const b of document.querySelectorAll("[data-face]")) b.setAttribute("aria-pressed",Number(b.dataset.face)===side)
}

function attachCanvas() {
  sizePlot()
  new ResizeObserver(sizePlot).observe(plot)
  plot.onwheel=e=>{
    e.preventDefault()
    if(!drag) zoom(e.deltaY<0?1.22:1/1.22,coords(e,plot))
  }
  $("larger").onclick=()=>zoom(1.35)
  $("smaller").onclick=()=>zoom(1/1.35)
  $("fit").onclick=fit
  for(const b of document.querySelectorAll("[data-face]")) {
    b.onclick=()=>{
      face(Number(b.dataset.face))
      sizePlot()
      renderBoard(studio.snapshot)
    }
  }
  for(const key of ["guides","silk"]) $(key).onclick=()=>{
    view[key]=!view[key]
    $(key).setAttribute("aria-pressed",view[key])
    renderBoard(studio.snapshot)
  }
}
