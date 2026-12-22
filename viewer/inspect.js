const list = $("list")
const detail = $("detail")
const query = $("query")

function add(parent,tag,text="",style="") {
  const node=document.createElement(tag)
  node.textContent=text
  if (style) node.className=style
  parent.append(node)
  return node
}

function row(parent, name, extra, callback, warn=false) {
  const button=add(parent,"button","",warn ? "row warn" : "row")
  add(button,"span",name,"label")
  add(button,"small",extra)
  button.title=`${name} · ${extra}`
  button.onclick=callback
  return button
}

function matches(...fields) {
  const text=query.value.toLowerCase().trim()
  return fields.some(field => field?.toLowerCase().includes(text))
}

function showRows() {
  list.replaceChildren()
  if (tab==="nets") {
    nets.forEach((name,i) => {
      const rowData=signal[i]
      if (!matches(name,job.classes[i].name,...rowData.pads.map(id=>copper[id].pin))) return
      const extra=rowData.wires.length ? `${rowData.wires.length} airwires` : mm(routing[i].length)
      const node=row(list,name,extra,()=>selectNet(i),rowData.wires.length>0)
      node.classList.toggle("active",selection?.net===i)
    })
  }
  if (tab==="parts") for (const ref of refs) {
    const p=placements.get(ref.name)
    if (!matches(ref.name,p?.value,p?.pattern,...ref.pads.map(i=>copper[i].pin))) continue
    const node=row(list,ref.name,p ? `${p.value} · ${layer(p.face)}` : `${ref.pads.length} pads`,()=>selectPart(ref))
    node.classList.toggle("active",selection?.ref===ref.name)
  }
  if (tab==="parts") job.mounts.forEach((mount,i)=>{
    if (!matches(mount.ref,"mount","NPTH")) return
    const node=row(list,mount.ref,`Hole · ${mm(mount.hole)}`,()=>selectMount(i))
    node.classList.toggle("active",selection?.kind==="mount" && selection.mounts.includes(i))
  })
  if (tab==="issues") {
    issues.forEach((issue,i) => {
      if (!matches(issue.code,issue.why,...issue.features.map(id=>copper[id].pin))) return
      const node=row(list,issue.why,issue.code,()=>selectIssue(i),true)
      node.classList.toggle("active",selection?.issue===i)
    })
    if (!violations) {
      add(list,"p","All layout checks passed.")
      add(list,"p",wiring.length ? `Checked ${wiring.length} scheduled pins.` : "No wiring schedule supplied.")
    }
    if (violations>issues.length) add(list,"p",`${violations-issues.length} further findings omitted.`)
  }
  if (!list.childElementCount) add(list,"p",query.value ? "No matches" : "No entries")
}

function switchTab(name) {
  tab=name
  for (const id of ["nets","parts","issues"]) pressed($(id),id===tab)
  query.value=""
  query.placeholder={nets:"Net, class or pin",parts:"Reference, pin or value",issues:"Filter findings"}[tab]
  list.scrollTop=0
  showRows()
}

function showDetails(next,title) {
  selection=next
  detail.replaceChildren()
  const header=add(detail,"div","","summary")
  add(header,"h2",title)
  const clear=add(header,"button","Clear")
  clear.title="Clear selection (Esc)"
  clear.onclick=clearSelection
  detail.scrollTop=0
  showRows()
  highlight()
}

function clearSelection() {
  selection=null
  detail.replaceChildren()
  showRows()
  highlight()
}

function padRow(id,property) {
  const c=copper[id]
  const intent=expected.get(c.pin)
  const name=nets[c.net]
  const mismatch=wiring.length>0 && intent?.net!==name
  row(detail,c.pin,property??name,()=>selectItem(id),mismatch)
}

function sourceLine(n) {
  add(detail,"code",`${n}  ${job.source[n]}`)
}

function selectNet(net) {
  const data=signal[net]
  const r=routing[net]
  const profile=job.classes[net]
  showDetails({kind:"net",net,ids:data.all},nets[net])
  add(detail,"p",`${mm(r.length)} total · ${r.vias} vias · ${data.pads.length} pins`)
  add(detail,"p",`Front ${mm(r.front)} · Back ${mm(r.back)}`)
  add(detail,"h3",`${profile.name} class`)
  add(detail,"p",`Gap ${mm(profile.gap)} · Track ≥ ${mm(profile.track)}`)
  add(detail,"p",`Router via ${mm(profile.via)} · Drill ${mm(profile.hole)}`)
  add(detail,"p",`Layer change cost ${mm(profile.cost)}`)
  for (const w of data.wires) {
    const name=`${copper[w.from].pin} → ${copper[w.to].pin}`
    row(detail,name,layer(w.faces),()=>selectWire(w),true)
  }
  if(data.islands.length>1) for (const island of data.islands) {
    row(detail,`Island ${island+1}`,`${islands[island].length} features`,()=>selectIsland(island))
  }
  for(const id of data.pads) padRow(id,xy(copper[id].a))
}

function selectWire(w) {
  const ids=[w.from,w.to]
  const net=copper[w.from].net
  showDetails({kind:"wire",ids,mark:ids,net},"Airwire")
  row(detail,nets[net],layer(w.faces),()=>selectNet(net))
  for (const id of ids) padRow(id,xy(copper[id].a))
}

function selectIsland(index) {
  const ids=islands[index]
  const net=copper[ids[0]].net
  showDetails({kind:"island",net,ids},`Island ${index+1}`)
  row(detail,nets[net],"Entire net",()=>selectNet(net))
  for (const id of ids) {
    const c=copper[id]
    row(detail,c.pin||c.kind,`Line ${c.line}`,()=>selectItem(id))
  }
}

function selectPart(ref) {
  if (!ref) return
  const p=placements.get(ref.name)
  if (p && !(p.face & face)) setFace(p.face)
  showDetails({kind:"part",ref:ref.name,ids:ref.pads},ref.name)
  if (p) {
    add(detail,"p",`${p.pattern} · ${p.value} · ${layer(p.face)}`)
    add(detail,"p",`${xy(p.anchor)} mm · ${p.angle}° clockwise`)
    sourceLine(p.line)
  }
  row(detail,"Center part","Zoom",()=>focusBounds(ref.extent))
  for (const id of ref.pads) padRow(id)
}

function selectItem(id) {
  const c=copper[id]
  const net=c.net
  const ref=c.pin.split(".")[0]
  if (!(c.layers & face)) setFace(c.layers)
  showDetails({kind:"item",net,ref,ids:signal[net].all,mark:[id]},c.pin || c.kind)
  const position=c.kind==="track" ? `${xy(c.a)} → ${xy(c.b)}` : xy(c.a)
  add(detail,"p",`${layer(c.layers)} · ${position} mm`)
  const dims=c.height ? `${c.shape} ${c.width/1000} × ${mm(c.height)}` : `Width ${mm(c.width)}`
  add(detail,"p",c.hole ? `${dims} · Drill ${mm(c.hole)}` : dims)
  if (c.height) add(detail,"p",c.inset===undefined ? "Paste off" : `Paste inset ${mm(c.inset)}`)
  if (wiring.length && c.pin) {
    const intent=expected.get(c.pin)
    const label=intent ? `Schedule line ${intent.line} · ${intent.net}` : "Absent from schedule"
    add(detail,"p",label,intent?.net===nets[net] ? "" : "warn")
  }
  sourceLine(c.line)
  row(detail,nets[net],"Entire net",()=>selectNet(net))
  const island=islandOf[id]
  row(detail,`Island ${island+1}`,"Connected copper",()=>selectIsland(island))
  if (ref) row(detail,ref,"All pins",()=>selectPart(references.get(ref)))
}

function selectIssue(i) {
  const issue=issues[i]
  const ids=issue.features
  if (face!==3 && ids.some(id=>!(copper[id].layers & face))) setFace(3)
  if (issue.legends.length) revealSilk(issue.legends[0])
  showDetails({kind:"issue",issue:i,ids,mark:ids,mounts:issue.mounts,legends:issue.legends},issue.code)
  add(detail,"p",issue.why,"warn")
  for (const index of issue.legends) {
    const art=job.legends[index]
    row(detail,art.text||"Silk",`Line ${art.line}`,()=>selectSilk(index))
  }
  for (const index of issue.mounts) {
    const m=job.mounts[index]
    row(detail,m.ref,`Line ${m.line}`,()=>selectMount(index))
  }
  for (const id of ids) {
    const c=copper[id]
    row(detail,`${c.pin||c.kind} · ${nets[c.net]}`,`Line ${c.line}`,()=>selectItem(id))
  }
}

function selectMount(index) {
  const m=job.mounts[index]
  showDetails({kind:"mount",ids:[],mounts:[index]},m.ref)
  add(detail,"p",`${xy(m.center)} mm · Unplated ${mm(m.hole)}`)
  add(detail,"p",`Hardware ⌀ ${mm(m.head)} · Copper exclusion ⌀ ${mm(m.relief)}`)
  sourceLine(m.line)
  const [x,y]=m.center
  const r=m.relief/2
  row(detail,"Center hole","Zoom",()=>focusBounds([x-r,y-r,x+r,y+r]))
}

function revealSilk(index) {
  if (!silk) $("silk").click()
  const side=job.legends[index].face
  if (side!==(face===2?2:1)) setFace(side)
}

function selectSilk(index) {
  const art=job.legends[index]
  revealSilk(index)
  showDetails({kind:"silk",ids:[],legends:[index]},art.text||"Silkscreen")
  add(detail,"p",`${layer(art.face)} · ${art.strokes.length} strokes · ${mm(art.width)} pen`)
  sourceLine(art.line)
  const x=art.strokes.flatMap(s=>[s[0],s[2]])
  const y=art.strokes.flatMap(s=>[s[1],s[3]])
  row(detail,"Center legend","Zoom",()=>focusBounds([Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]))
}
