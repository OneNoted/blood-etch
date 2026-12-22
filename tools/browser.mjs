import { spawn, spawnSync } from "node:child_process"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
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

async function navigate(html) {
  const url=pathToFileURL(html).href
  await call("Page.navigate",{url})
  for(let i=0;i<60;i++) {
    await new Promise(resolve=>setTimeout(resolve,30))
    if(await evaluate(`location.href===${JSON.stringify(url)} && document.readyState==='complete'`)) break
  }
  assert.deepEqual(faults,[])
}

async function capture(name) {
  if(!process.env.ETCH_SCREENSHOTS) return
  const {data}=await call("Page.captureScreenshot",{format:"png"})
  writeFileSync(`build/${process.env.ETCH_SCREENSHOTS}-${name}.png`,Buffer.from(data,"base64"),{flag:"wx"})
}

async function size(width,height) {
  await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false})
}

async function connect() {
  const {targetId}=await call("Target.createTarget",{url:"about:blank"})
  sessionId=(await call("Target.attachToTarget",{targetId,flatten:true})).sessionId
  await call("Runtime.enable")
  await call("Network.enable")
  await call("Page.enable")
}

async function shutdown() {
  if(browser.exitCode===null) {
    const ended=once(browser,"exit")
    browser.kill()
    await ended
  }
  rmSync(root,{recursive:true,force:true})
}

export {root, faults, call, evaluate, click, generate, navigate, capture, size, connect, shutdown}
