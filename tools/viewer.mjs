import { spawn, spawnSync } from "node:child_process"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { once } from "node:events"

const root = mkdtempSync(join(tmpdir(),"etch-"))
const browser = spawn(process.env.CHROMIUM || "chromium", [
  "--headless=new","--disable-gpu","--remote-debugging-pipe","--disable-background-networking",
  "--disable-extensions","--disable-sync","--no-first-run",`--user-data-dir=${join(root,"profile")}`,"about:blank"
], {stdio:["ignore","ignore","ignore","pipe","pipe"]})
const pending = new Map()
const faults = []
let id = 0, buffer = "", sessionId
browser.stdio[4].setEncoding("utf8")
browser.stdio[4].on("data",chunk => {
  buffer += chunk
  const lines=buffer.split("\0")
  buffer=lines.pop()
  for (const line of lines) {
    const msg=JSON.parse(line)
    if (msg.id!==undefined) pending.get(msg.id)?.(msg)
    if (msg.method==="Runtime.exceptionThrown") faults.push(msg.params.exceptionDetails)
    if (msg.method==="Network.requestWillBeSent" && !msg.params.request.url.startsWith("file:")) faults.push(msg.params.request.url)
  }
})
function call(method, params={}, sid=sessionId) {
  return new Promise((resolve,reject)=>{
    const seq=++id
    const timeout=setTimeout(()=>reject(new Error(`Timeout in ${method}`)),8000)
    pending.set(seq,msg=>{
      pending.delete(seq)
      clearTimeout(timeout)
      if(msg.error) reject(new Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
    })
    browser.stdio[3].write(JSON.stringify({id:seq,method,params,sessionId:sid})+"\0")
  })
}

async function evaluate(expression) {
  const request=await call("Runtime.evaluate",{expression,returnByValue:true})
  assert.equal(request.exceptionDetails,undefined,JSON.stringify(request.exceptionDetails))
  return request.result.value
}

async function click(selector) {
  const position=await evaluate(`(()=>{
    const target=document.querySelector(${JSON.stringify(selector)})
    target.scrollIntoView({block:"nearest"})
    const r=target.getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2}
  })()`)
  for(const type of ["mousePressed","mouseReleased"]) {
    await call("Input.dispatchMouseEvent",{type,...position,button:"left",clickCount:1})
  }
}

function generate(command,name,output,schedule=name,code=0) {
  const args=["run","--",command,`examples/${name}.etch`,output]
  if(schedule) args.push(`examples/${schedule}.wires`)
  const result=spawnSync("transfusion",args,{encoding:"utf8"})
  assert.equal(result.status,code,result.stdout+result.stderr)
}

async function load(name,schedule=name) {
  const key=name+"-"+schedule
  const html=join(root,key+".html")
  const data=join(root,key+".json")
  generate("viewer",name,html,schedule)
  generate("scene",name,data,schedule)
  const url=pathToFileURL(html).href
  await call("Page.navigate",{url})
  for(let i=0;i<60;i++) {
    await new Promise(resolve=>setTimeout(resolve,30))
    if(await evaluate(`location.href===${JSON.stringify(url)} && document.readyState==='complete'`)) break
  }
  assert.deepEqual(faults,[])
  const parsed=JSON.parse(readFileSync(data,"utf8"))
  assert.deepEqual(await evaluate("job"),parsed)
  assert.equal(await evaluate("elements.size"),parsed.copper.length)
  assert.equal(await evaluate("document.documentElement.scrollWidth===window.innerWidth"),true)
  const ids=parsed.islands.flat().sort((a,b)=>a-b)
  assert.deepEqual(ids,parsed.copper.map((_,i)=>i))
  const lines=readFileSync(`examples/${name}.etch`,"utf8").split("\n")
  for(const item of parsed.copper) assert.equal(parsed.source[item.line],lines[item.line-1])
  return parsed
}

async function capture(name) {
  if(!process.env.ETCH_SCREENSHOTS) return
  const {data}=await call("Page.captureScreenshot",{format:"png"})
  writeFileSync(`build/${process.env.ETCH_SCREENSHOTS}-${name}.png`,Buffer.from(data,"base64"),{flag:"wx"})
}

async function size(width,height) {
  await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false})
}

async function verify() {
  const {targetId}=await call("Target.createTarget",{url:"about:blank"})
  sessionId=(await call("Target.attachToTarget",{targetId,flatten:true})).sessionId
  await call("Runtime.enable")
  await call("Network.enable")
  await call("Page.enable")
  await size(1152,740)
  const keys=await load("keys")
  generate("viewer","keys",join(root,"keys-keys.html"),"keys",3)
  assert.equal(keys.violations,0)
  assert.equal(keys.wiring.length,42)
  await capture("keys")
  await click("#list button")
  assert.equal(await evaluate("selection.net"),0)
  await click("#parts")
  await click("#list button:nth-child(3)")
  assert.equal(await evaluate("selection.ref"),"SW1")
  await capture("part")
  await click("#detail .row")
  assert(await evaluate("zoom>1"))
  await click("#fit")
  await click("#ruler")
  await click("[data-id='6'] circle")
  await click("[data-id='7'] circle")
  assert.match(await evaluate("$('measure').textContent"),/^6.5 mm/)
  await click("#ruler")
  await click("[data-id='6'] circle")
  assert.match(await evaluate("detail.textContent"),/SW1.1.*place SW1/)
  await click("#back")
  assert.equal(await evaluate("drawing.getScreenCTM().a<0"),true)
  assert.equal(await evaluate("Array.from(elements.keys()).some(i=>copper[i].layers===1)"),false)
  await click("#larger")
  assert.equal(await evaluate("zoom"),1.5)
  await click("#fit")
  assert.equal(await evaluate("zoom"),1)
  await size(390,812)
  await load("lantern")
  await click("#back")
  await click("#parts")
  await click("#list button:nth-child(3)")
  await capture("mobile")
  assert.equal(await evaluate("bodyElements.size"),2)
  assert.equal(await evaluate("document.documentElement.scrollHeight"),812)
  await click("#bodies")
  assert.equal(await evaluate("bodyElements.size"),0)
  await size(1000,700)
  const loom=await load("loom")
  assert.equal(loom.wires.length,8)
  await click("#review")
  await click("#list button")
  assert.equal(await evaluate("selection.kind"),"issue")
  await capture("issue")
  await click("#airwires")
  assert.equal(await evaluate("airElements.size"),0)
  const tally=await load("tally")
  assert.equal(tally.mounts.length,4)
  await capture("tally")
  await click("[data-mount='0'] text")
  assert.match(await evaluate("detail.textContent"),/Unplated 2.2 mm/)
  await click("#ruler")
  for (const index of [0,1]) await click(`[data-mount='${index}'] text`)
  assert.match(await evaluate("$('measure').textContent"),/^50 mm/)
  const beacon=await load("beacon")
  assert.equal(beacon.violations,0)
  assert.equal(await evaluate("silkElements.size"),beacon.legends.filter(x=>x.face===1).length)
  await capture("beacon")
  await click("#back")
  assert.equal(await evaluate("silkElements.size"),beacon.legends.filter(x=>x.face===2).length)
  await capture("beacon-back")
  await click("#silk")
  assert.equal(await evaluate("silkElements.size"),0)
  await evaluate("query.value='return';showRows()")
  assert.equal(await evaluate("list.querySelectorAll('button').length"),1)
  await click("#list button")
  assert.match(await evaluate("detail.textContent"),/Return classGap 0.4 mm · Track ≥ 0.5 mm/)
  assert.match(await evaluate("detail.textContent"),/Router via 0.9 mm · Drill 0.4 mm/)
  await size(390,812)
  await load("beacon","")
  assert.equal(await evaluate("$('tools').scrollWidth<=window.innerWidth"),true)
  await size(1000,700)
  const wrong=await load("lantern","bridge")
  assert(wrong.violations>0)
  await click("#review")
  assert.match(await evaluate("list.textContent"),/wiring/)
  assert.deepEqual(faults,[])
  console.log("Chromium verified standalone scenes, probes, snapped dimensions, flipped layers, mobile parts, airwires and schedule findings.")
}

try {
  await verify()
} finally {
  if(browser.exitCode===null) {
    const ended=once(browser,"exit")
    browser.kill()
    await ended
  }
  rmSync(root,{recursive:true,force:true})
}
