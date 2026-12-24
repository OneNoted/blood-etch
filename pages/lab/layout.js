const circuit=el("circuit")
const wires=[]
const paths=new Set()

function svg(parent,name,attributes) {
  const shape=document.createElementNS("http://www.w3.org/2000/svg",name)
  for(const [key,value] of Object.entries(attributes)) shape.setAttribute(key,value)
  parent.append(shape)
  return shape
}

function drawCopper(c) {
  const [x,y]=c.a
  const w=c.width,h=c.height||w
  const track=c.kind==="track"
  const ink=track?(c.layers===1?"#ff996a":"#6fbdfb"):"#ffe0a2"
  const type=track?"line":"rect"
  const attrs=track?{x1:x,y1:y,x2:c.b[0],y2:c.b[1],"stroke-linecap":"round","stroke-width":w}
    :{x:x-w/2,y:y-h/2,width:w,height:h,rx:c.shape==="rect"?0:Math.min(w,h)/2}
  const item=svg(circuit,type,attrs)
  const name=nets[c.net]
  svg(item,"title",{}).textContent=[c.pin,name].join(" ")
  const drill=c.hole?svg(circuit,"circle",{cx:x,cy:y,r:c.hole/2,fill:"#0b292d"}):null
  wires.push(()=>{
    const on=paths.has(name)
    item.setAttribute(track?"stroke":"fill",on?"#fff1a7":ink)
    item.setAttribute("opacity",on||!paths.size?1:.42)
    if(drill) drill.setAttribute("opacity",on||!paths.size?1:.42)
  })
}

function drawBoard() {
  circuit.setAttribute("viewBox",[-2700,-2700,width+5400,height+5400].join(" "))
  svg(circuit,"rect",{width,height,fill:"#17454a",stroke:"#eef5f0","stroke-width":140,rx:600})
  for(const m of mounts) {
    svg(circuit,"circle",{cx:m.center[0],cy:m.center[1],r:m.head/2,fill:"#305f62"})
    svg(circuit,"circle",{cx:m.center[0],cy:m.center[1],r:m.hole/2,fill:"#102529"})
  }
  for(const c of copper) if(c.kind==="track") drawCopper(c)
  for(const c of copper) if(c.kind!=="track") drawCopper(c)
  for(const c of cells) {
    if(!c.key) continue
    const {at,label,tag}=c.key
    const g=svg(circuit,"g",{id:"SW"+tag,transform:`translate(${at.join(" ")})`,tabindex:0,role:"button",
      "aria-label":`${label}, switch SW${tag}`})
    svg(g,"rect",{x:-5650,y:-5050,width:11300,height:10100,rx:1900})
    const t=svg(g,"text",{"text-anchor":"middle",y:1200})
    t.textContent=label
    if(label.length===4) t.style.fontSize="3100px"
    g.onclick=()=>toggle(c)
    g.onkeydown=event=>{
      if(event.key==="Enter"||event.key===" ") {
        event.preventDefault()
        if(!event.repeat) toggle(c)
      }
    }
    c.switchNode=g
  }
}

function makeGrid() {
  const panel=el("cells")
  panel.style.gridTemplateColumns=`2rem repeat(${columns},1fr)`
  function heading(text) {
    const node=document.createElement("span")
    node.textContent=text
    panel.append(node)
  }
  heading("")
  for(let col=1;col<=columns;col++) heading("C"+col)
  for(const c of cells) {
    if(c.column===1) heading("R"+c.row)
    const button=document.createElement("button")
    button.id=`b${c.row}${c.column}`
    button.onclick=()=>{selected=c;refresh()}
    panel.append(button)
    c.readout=button
  }
}

function showRoute(snapshot) {
  paths.clear()
  const touched=new Set()
  const holder=el("path")
  holder.replaceChildren()
  function badge(text,style="") {
    const node=document.createElement("span")
    node.textContent=text
    node.className=style
    if(holder.childElementCount) holder.append("→")
    holder.append(node)
  }
  const status=el("explanation")
  el("result").textContent="Low path"
  status.textContent="Tap a switch to start a chord."
  if(!selected) return touched
  const c=selected
  const kind=outcome(c,snapshot.low)
  const name=c.key?.label||"empty position"
  const labels={active:"Low",extra:"Extra low",miss:"Missed","":"High"}
  el("result").textContent=`R${c.row} · C${c.column} / ${labels[kind]} / ${name}`
  const nodes=route(c,snapshot)
  if(nodes.length===0) {
    const muted=BigInt(cases[scenario].mute)&c.flag
    status.textContent=muted?"Disconnected header in this simulation.":"No conducting path from this row to this column."
    return touched
  }
  status.textContent=nodes.length===2?"Direct path from selected row to column.":"One shortest path, following the low signal."
  badge("J1."+c.row)
  for(const node of nodes) paths.add(node>rows?"C"+(node-rows):"R"+node)
  for(let i=1;i<nodes.length;i++) {
    const a=nodes[i-1],b=nodes[i],back=a>rows
    const item=cells[cell(back?b:a,(back?a:b)-rows)]
    const {tag,label}=item.key
    touched.add(item)
    const diode="D"+tag
    const diodeFault=BigInt(cases[scenario].back)&item.flag
    const mark=diodeFault?cases[scenario].title.split(" ")[0]+" "+diode:diode
    if(isolated) paths.add("K"+tag)
    if(isolated&&!back) badge(mark,diodeFault?"return":"")
    badge(`SW${tag} · ${label}`,back?"return":"")
    if(isolated&&back) badge(mark,"return")
    if(i+1<nodes.length) badge(back?"R"+b:"C"+(b-rows))
  }
  badge("J2."+c.column)
  return touched
}

function refresh() {
  const snapshot=compute(pressed)
  const trail=showRoute(snapshot)
  for(const color of wires) color()
  let mismatches=0
  for(const c of cells) {
    const state=outcome(c,snapshot.low)
    if(state==="extra"||state==="miss") mismatches++
    if(c.key) {
      c.switchNode.setAttribute("class",`button ${state}${trail.has(c)?" trace":""}`)
      c.switchNode.setAttribute("aria-pressed",!!(pressed&c.flag))
    }
    c.readout.className=state
    c.readout.textContent=c.flag&snapshot.low?"1":"0"
    c.readout.setAttribute("aria-pressed",c===selected)
    c.readout.setAttribute("aria-label",`R${c.row} C${c.column}, ${c.key?.label||"hole"}, ${c.readout.textContent} ${state}`)
  }
  el("held").textContent="Pressed · "+(formatKeys(pressed)||"none")
  el("counts").textContent=mismatches?`${mismatches} unexpected`:"Matches chord"
  el("chord").value=String(pressed)
  const total=captures[scenario].size
  el("counter").textContent=`${total} captured`
  el("record").disabled=captures[scenario].has(pressed)||total>=512
  el("save").disabled=!total
  const needed=vectors.filter(v=>!captures[scenario].has(BigInt(v.pressed))).length
  el("all").disabled=!needed||needed+total>512
  el("notes").textContent=`Simulated samples only. Each condition keeps its own set in this tab. The full set uses ${vectors.length} chords.`
}
