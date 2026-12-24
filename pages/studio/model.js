function extent(boxes) {
  return boxes.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])])
}

function padBounds(p) {
  const [x,y]=p.a,w=p.width/2,h=(p.height||p.width)/2
  return [x-w,y-h,x+w,y+h]
}

function changedPad(a,b) {
  return a.a[0]!==b.a[0]||a.a[1]!==b.a[1]||a.width!==b.width||a.height!==b.height||a.layers!==b.layers
}

function netSpan(pads) {
  if (!pads.length) return 0
  const [l,t,r,b]=extent(pads.map(p=>[...p.a,...p.a]))
  return r-l+b-t
}

function placementHints(pads) {
  if(pads.length<2) return []
  const links=[]
  const distance=Array(pads.length).fill(Infinity)
  const from=Array(pads.length).fill(0)
  let current=0
  while(current!==-1) {
    distance[current]=-1
    let best=-1
    const [x,y]=pads[current].a
    for(let j=0;j<pads.length;j++) {
      if(distance[j]===-1) continue
      const [u,v]=pads[j].a
      const cost=(x-u)**2+(y-v)**2
      if(cost<distance[j]) {
        from[j]=current
        distance[j]=cost
      }
      if(best===-1||distance[j]<distance[best]) best=j
    }
    if(best!==-1) links.push([pads[from[best]].a,pads[best].a])
    current=best
  }
  return links
}

function samePose(a,b) {
  return a.face===b.face&&a.angle===b.angle&&a.anchor.every((v,i)=>v===b.anchor[i])
}

class Studio {
  constructor(job,kernel) {
    this.job=job
    this.kernel=kernel
    this.lookup=new Map(job.refs.map(item=>[item.name,item.pads]))
    this.parts=new Map(job.parts.map(p=>[p.ref,p]))
    this.edits=new Map()
    this.undo=[]
    this.redo=[]
    this.startSpan=null
    this.snapshot=this.preview()
    this.startSpan=this.snapshot.span
  }

  commit(ref,next) {
    const old=this.edits.get(ref)??this.parts.get(ref)
    if(samePose(old,next)&&old.value===next.value) return
    this.undo.push({ref,edits:this.edits})
    if(this.undo.length>100) this.undo.shift()
    this.redo=[]
    this.edits=new Map(this.edits)
    const source=this.parts.get(ref)
    if(samePose(source,next)&&source.value===next.value) this.edits.delete(ref)
    else this.edits.set(ref,next)
    this.snapshot=this.preview()
  }

  travel(backwards) {
    const stack=backwards?this.undo:this.redo
    if(!stack.length) return
    const {ref,edits}=stack.pop()
    const other=backwards?this.redo:this.undo
    other.push({ref,edits:this.edits})
    this.edits=edits
    this.snapshot=this.preview()
    return ref
  }

  preview(candidate) {
    const {job}=this
    const copper=job.copper.slice()
    const clear=new Set()
    const parts=job.parts.map(part=>{
      const next=candidate?.ref===part.ref ? candidate : this.edits.get(part.ref)??part
      const ids=this.lookup.get(part.ref)
      const old=ids.map(i=>job.copper[i])
      const {pads,bounds}=samePose(next,part)?{pads:old,bounds:part.bounds}:this.kernel.place(part,next,old)
      ids.forEach((id,i)=>{
        if(changedPad(pads[i],old[i])) clear.add(old[i].net)
        copper[id]=pads[i]
      })
      const boxes=pads.map(padBounds)
      if(bounds) boxes.push(bounds)
      const box=extent(boxes)
      const yard=bounds&&box.map((n,i)=>i<2?Math.floor(n)-part.margin:Math.ceil(n)+part.margin)
      return {...next,pads,bounds,box,yard}
    })
    const visible=copper.filter(p=>p.pin||!clear.has(p.net))
    const groups=job.nets.map(()=>[])
    for(const p of copper) if(p.pin) groups[p.net].push(p)
    const span=groups.reduce((n,pads)=>n+netSpan(pads),0)
    const hints=[]
    for(const wire of job.wires) {
      const a=copper[wire.from],b=copper[wire.to]
      if(!clear.has(a.net)) hints.push([a.a,b.a])
    }
    for(const index of clear) {
      const pads=groups[index]
      if(pads.length<=256) hints.push(...placementHints(pads))
      else for(let j=1;j<pads.length;j++) hints.push([pads[j-1].a,pads[j].a])
    }
    const layout={parts,visible,clear,hints,span}
    return {...layout,...reviewPlacement(this.kernel,job,layout)}
  }

  script(connect) {
    const {board,width,height,source}=this.job
    const lines=[`revise ${board} ${width/1000} ${height/1000}`]
    for(const p of this.job.parts) {
      const next=this.edits.get(p.ref)
      if(!next) continue
      lines.push(source[p.line].trim().replace(/^place\s+/,"expect "))
      if(!samePose(p,next)) {
        const [x,y]=next.anchor
        lines.push(`move ${p.ref} ${next.face===1?"F":"B"} ${x/1000} ${y/1000} ${next.angle}`)
      }
      if(next.value!==p.value) lines.push(`value ${p.ref} ${next.value}`)
    }
    if(connect) lines.push(`connect ${connect.width/1000} ${connect.pitch/1000} ${connect.order}`)
    return lines.join("\n")+"\n"
  }
}
