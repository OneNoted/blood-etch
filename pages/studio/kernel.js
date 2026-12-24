"use strict"

const warningNames = new Map([
  [1,"Clearance"], [2,"Short"], [4,"Drill web"], [8,"Silk over pad"],
  [16,"Mount keepout"], [32,"Courtyard overlap"], [64,"Hardware overlap"],
  [128,"Edge clearance"], [256,"Courtyard overhang"]
])

class PlacementKernel {
  constructor(bytes) {
    this.api=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
    this.api.__wasm_call_ctors()
    this.base=this.api.blood_alloc(5600,8)
    this.memory=new Int32Array(this.api.memory.buffer,this.base,1400)
  }

  place(old, next, pads) {
    const data=this.memory
    data.set([...old.anchor,old.face,old.angle,...next.anchor,next.face,next.angle])
    let n=8
    for (const p of pads) {
      data.set([...p.a,p.width,p.height,p.layers],n)
      n+=5
    }
    if (old.bounds) {
      const [l,t,r,b]=old.bounds
      data.set([l,t,0,0,0,r,b,0,0,0],n)
      n+=10
    }
    const size=n-8
    const count=this.api.place(this.base,8,this.base+32,size,this.base+2800,size)
    if (count!==size/5) throw Error("Rejected placement transform")
    const transformed=pads.map((pad,i)=>{
      const start=700+5*i
      const a=[data[start],data[start+1]]
      return {...pad,a,b:a,width:data[start+2],height:data[start+3],layers:data[start+4]}
    })
    let bounds
    if (old.bounds) {
      const p=700+5*pads.length
      bounds=[Math.min(data[p],data[p+5]),Math.min(data[p+1],data[p+6]),
              Math.max(data[p],data[p+5]),Math.max(data[p+1],data[p+6])]
    }
    return {pads:transformed,bounds}
  }

  edge(record, job) {
    this.memory.set(record)
    return this.api.edge(this.base,12,job.width,job.height,job.rules.edge)
  }

  pair(a,b,gap) {
    this.memory.set(a)
    this.memory.set(b,12)
    return this.api.pair(this.base,12,this.base+48,12,gap)
  }
}

function featureBounds([x,y,u,v,w,h,rect,kind,side,owner,hole]) {
  if (kind===4) return [x,y,u,v]
  const dx=(kind===3?hole:w)/2, dy=h?h/2:dx
  return [Math.min(x,u)-dx,Math.min(y,v)-dy,Math.max(x,u)+dx,Math.max(y,v)+dy]
}

function liveRecords(job, snapshot) {
  const rows=[]
  function append(label,ref,record) {
    rows.push({label,ref,record,bounds:featureBounds(record)})
  }
  for(const p of snapshot.visible) {
    const ref=p.pin.split(".")[0]
    append(p.pin || `${job.nets[p.net]} line ${p.line}`,ref,
      [...p.a,...p.b,p.width,p.height,Number(p.shape==="rect"),Number(!!p.pin),p.layers,p.net,p.hole,job.classes[p.net].gap])
  }
  for(const p of snapshot.parts) {
    if(p.yard) append(p.ref,p.ref,[...p.yard,0,0,0,4,p.face,0,0,0])
  }
  for(const m of job.mounts) {
    append(m.ref,"",[...m.center,...m.center,m.head,0,0,3,3,0,m.relief,0])
  }
  for(const l of job.legends) {
    for(const line of l.strokes) append(`silk line ${l.line}`,"",[...line,l.width,0,0,2,l.face,0,0,0])
  }
  return rows.sort((a,b)=>a.bounds[0]-b.bounds[0])
}

function reviewPlacement(kernel,job,snapshot) {
  const records=liveRecords(job,snapshot)
  const findings=new Map()
  const affected=new Set()
  const reach=job.classes.reduce((max,p)=>Math.max(max,p.gap),job.rules.gap)
  function collect(mask,a,b) {
    if(mask<0) throw Error("Rejected placement geometry")
    if(!mask) return
    for(const item of [a,b]) if(item?.ref) affected.add(item.ref)
    for(const [code,title] of warningNames) {
      if(!(mask&code)) continue
      const text=b ? `${a.label} · ${b.label}` : a.label
      if(findings.size<64) findings.set(`${code}:${text}`,{title,text,ref:a.ref||b?.ref})
    }
  }
  let checks=0,probes=0
  for(let i=0;i<records.length;i++) {
    const a=records[i]
    if(a.ref) collect(kernel.edge(a.record,job),a)
    for(let j=i+1;j<records.length;j++) {
      const b=records[j]
      if(b.bounds[0]>a.bounds[2]+reach) break
      if(++probes>1000000) return {findings:[...findings.values()],affected,incomplete:true}
      if(!a.ref&&!b.ref) continue
      if(b.bounds[1]>a.bounds[3]+reach||b.bounds[3]<a.bounds[1]-reach) continue
      if(++checks>50000) return {findings:[...findings.values()],affected,incomplete:true}
      collect(kernel.pair(a.record,b.record,job.rules.gap),a,b)
    }
  }
  return {findings:[...findings.values()],affected,incomplete:findings.size===64}
}
