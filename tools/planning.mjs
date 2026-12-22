import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {runInNewContext} from "node:vm"
import {spawnSync} from "node:child_process"
import assert from "node:assert/strict"

const root=mkdtempSync(join(tmpdir(),"placement-"))
const code=["kernel","model"].map(name=>readFileSync(`studio/${name}.js`,"utf8")).join("\n")
const create=runInNewContext(code+"\n(job,bytes)=>new Studio(job,new PlacementKernel(bytes))")
const bytes=readFileSync("build/placement.wasm")

function run(status,...args) {
  const cmd=spawnSync("transfusion",["run","--",...args],{encoding:"utf8"})
  const text=cmd.stdout+cmd.stderr
  assert.equal(cmd.status,status,text)
  return text
}

function open(path,name) {
  const target=join(root,name+".json")
  run(0,"scene",path,target)
  return create(JSON.parse(readFileSync(target,"utf8")),bytes)
}

function plannedBeacon() {
  const s=open("examples/beacon.etch","beacon")
  assert.equal(s.snapshot.findings.length,0)
  const part=s.parts.get("R4")
  s.commit(part.ref,{...part,anchor:[43500,10000],face:2,angle:270})
  assert.equal(s.snapshot.findings.length,0)
  assert.equal(s.snapshot.hints.length,2)
  assert.equal(s.script({width:300,pitch:500,order:"best"}),readFileSync("examples/underside.edit","utf8"))
  s.commit(part.ref,{...part,anchor:[43500,16000],face:2,angle:270})
  assert(s.snapshot.findings.some(issue=>issue.title==="Silk over pad"))
  s.travel(true)
  assert.equal(s.snapshot.findings.length,0)
  s.travel(false)
  assert(s.snapshot.findings.length>0)
  s.commit(part.ref,part)
  assert.equal(s.edits.size,0)
  assert.equal(s.snapshot.span,s.startSpan)
}

function sweep(name,ref,positions) {
  const base=`examples/${name}.etch`
  const model=open(base,name)
  assert.equal(model.snapshot.findings.length,0)
  const plan=join(root,"shift.edit")
  let count=0
  for(const [x,y] of positions) for (const face of [1,2]) for (const angle of [0,90,180,270]) {
    const part=model.parts.get(ref)
    model.commit(ref,{...part,anchor:[x,y],face,angle})
    assert.equal(model.snapshot.incomplete,false)
    const problems=model.snapshot.findings
    writeFileSync(plan,model.script())
    const file=join(root,`${name}-${count++}.etch`)
    const text=run(problems.length?1:0,"edit",base,plan,file)
    if(problems.length) {
      assert(text.includes("violations"))
      continue
    }
    const result=open(file,name+count)
    const moved=model.snapshot.parts.find(p=>p.ref===ref)
    const actual=result.snapshot.parts.find(p=>p.ref===ref)
    for(const key of ["bounds","yard","box","anchor","angle","face"]) {
      assert.equal(JSON.stringify(moved[key]),JSON.stringify(actual[key]))
    }
    assert.equal(model.snapshot.span,result.snapshot.span)
    assert.equal(model.snapshot.visible.length,result.snapshot.visible.length)
    for(let i=0;i<actual.pads.length;i++) {
      const expected=moved.pads[i]
      const found=actual.pads[i]
      for(const field of ["a","width","height","layers","net"]) assert.equal(String(found[field]),String(expected[field]))
    }
  }
  return count
}

try {
  plannedBeacon()
  const n=sweep("lantern","R1",[[10000,10000],[1150,4000],[18000,13000]])
  const m=sweep("tally","SW1",[[4800,6000],[22500,12000],[13500,16000]])
  console.log(`Native placement agreed with ${n+m} interactive geometry checks, plus guard text, history and silk feedback`)
} finally {
  rmSync(root,{recursive:true,force:true})
}
