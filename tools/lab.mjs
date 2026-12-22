import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {existsSync} from "node:fs"
import {join} from "node:path"
import {root,faults,call,evaluate,click,navigate,capture,size,connect,shutdown} from "./browser.mjs"

function run(code,...args) {
  const cmd=spawnSync("transfusion",["run","--",...args],{encoding:"utf8"})
  const text=cmd.stdout+cmd.stderr
  assert.equal(cmd.status,code,text)
  return text
}

async function start(name) {
  const all=[join(root,name+".etch"),"examples/"+name+".matrix"]
  const page=join(root,name+".html")
  run(0,"matrix",all[1],all[0])
  run(0,"lab",...all,page)
  await navigate(page)
  await capture(name+"-lab-start")
  assert.equal(await evaluate("document.documentElement.scrollWidth===document.documentElement.clientWidth"),true)
  return all
}

async function condition(title) {
  await evaluate(`el('fault').value=String(cases.findIndex(f=>f.title===${JSON.stringify(title)}));el('fault').onchange()`)
}

try {
  await connect()
  await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:root},undefined)
  await size(1250,940)
  const board=await start("relay")
  for(const key of [11,21,22]) await click("#SW"+key)
  assert.equal(await evaluate("formatBits(compute(pressed).low)"),"1000/1100/0000/0000")
  await click("#record")
  await condition("reverse 4")
  assert.equal(await evaluate("formatBits(compute(pressed).low)"),"1100/0100/0000/0000")
  assert.match(await evaluate("el('path').textContent"),/SW11.*reverse D21.*SW22/)
  assert.equal(await evaluate("el('save').disabled"),true)
  await capture("lab")
  await click("#b21")
  assert.match(await evaluate("el('result').textContent"),/Missed/)
  await click("#b12")
  await click("#all")
  await click("#save")
  const file=join(root,"Relay-simulation.samples")
  for(let i=0;i<60&&!existsSync(file);i++) await new Promise(resolve=>setTimeout(resolve,20))
  assert.match(run(1,"diagnose",...board,file),/Unique match: reverse 4/)
  await condition("healthy")
  assert.equal(await evaluate("captures[scenario].size"),1)
  await condition("row R1")
  assert.match(await evaluate("el('explanation').textContent"),/Disconnected/)
  await click("#reset")
  await click("#step")
  assert.match(await evaluate("el('held').textContent"),/7/)
  await size(390,860)
  await start("compass")
  for(const key of [12,22,21]) await click("#SW"+key)
  assert.match(await evaluate("el('result').textContent"),/Extra low.*empty position/)
  assert.match(await evaluate("el('path').textContent"),/SW12.*SW22.*SW21/)
  await capture("lab-mobile")
  await click("#reset")
  assert.equal(await evaluate("formatBits(compute(pressed).low)"),"000/000/000")
  assert.deepEqual(faults,[])
  console.log("Chromium verified switch presses, ghost paths, missed keys, different faults, vector capture and native diagnosis of a downloaded simulation")
} finally {
  await shutdown()
}
