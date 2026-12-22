import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {existsSync,readFileSync} from "node:fs"
import {join} from "node:path"
import {root,faults,call,evaluate,click,navigate,capture,size,connect,shutdown} from "./browser.mjs"

function etch(name,command,file,status=0) {
  const base="examples/"+name
  const p=spawnSync("transfusion",["run","--",command,base+".etch",base+".jig",file,base+".wires"],{encoding:"utf8"})
  assert.equal(p.status,status,p.stdout+p.stderr)
  return p.stdout+p.stderr
}

async function open(name) {
  const path=join(root,name+".html")
  etch(name,"bench",path)
  await navigate(path)
  assert.equal(await evaluate("document.documentElement.scrollWidth===window.innerWidth"),true)
  const data=await evaluate("JSON.parse(document.getElementById('data').textContent)")
  const nets=new Map()
  for(const row of readFileSync(`examples/${name}.wires`,"utf8").trim().split("\n")) {
    const [net,...pins]=row.split(/\s+/)
    for(const pin of pins) nets.set(pin,net)
  }
  assert.equal(data.contacts.length,nets.size)
  const groups=new Set(nets.values()).size
  assert.equal(data.steps.length,nets.size-groups+groups*(groups-1)/2)
  const observations=data.steps.map(([a,b])=>{
    const pins=[a,b].map(n=>data.contacts[n-1].pin)
    assert.ok(pins.every(pin=>nets.has(pin)))
    return nets.get(pins[0])===nets.get(pins[1])?"join":"apart"
  })
  return {data,observations}
}

async function save(name) {
  await click("#save")
  const path=join(root,name+".readings")
  for(let i=0;i<80 && !existsSync(path);i++) await new Promise(resolve=>setTimeout(resolve,25))
  assert.equal(readFileSync(path,"utf8"),await evaluate("readings()"))
  return path
}

try {
  await connect()
  await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:root},undefined)
  await size(1250,910)
  const {observations}=await open("lantern")
  await capture("bench")
  await click("#apart")
  await click("#back")
  await click("#clear")
  await click("#join")
  await click("#next")
  await click("#join")
  const partial=await save("Lantern")
  assert.match(etch("lantern","grade",partial,1),/INCOMPLETE/)
  await navigate(join(root,"lantern.html"))
  const {root:documentNode}=await call("DOM.getDocument")
  const {nodeId}=await call("DOM.querySelector",{nodeId:documentNode.nodeId,selector:"#upload"})
  await call("DOM.setFileInputFiles",{nodeId,files:[partial]})
  for(let i=0;i<50 && (await evaluate("cursor"))!==1;i++) await new Promise(resolve=>setTimeout(resolve,10))
  assert.equal(await evaluate("cursor"),1)
  assert.equal(await evaluate("answers[2]"),"join")
  await evaluate(`for(const op of ${JSON.stringify(observations.filter((_,i)=>i!==0 && i!==2))}) el(op).click()`)
  assert.equal(await evaluate("answers.includes('')"),false)
  assert.equal(await evaluate("dirty"),true)
  await click("#save")
  await size(390,800)
  const beacon=await open("beacon")
  await capture("bench-mobile")
  await evaluate(`for(const op of ${JSON.stringify(beacon.observations)}) el(op).click()`)
  const full=await save("Beacon")
  assert.match(etch("beacon","grade",full),/820 confirmed/)
  assert.deepEqual(faults,[])
  console.log("Chromium verified offline maps, corrections, resume, download and grading all 820 Beacon pin pairs")
} finally {
  await shutdown()
}
