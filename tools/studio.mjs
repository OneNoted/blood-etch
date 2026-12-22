import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {existsSync,readFileSync} from "node:fs"
import {join} from "node:path"
import {root,faults,call,evaluate,click,generate,navigate,capture,size,connect,shutdown} from "./browser.mjs"

async function open(name) {
  const page=join(root,name+".html")
  generate("studio",name,page)
  generate("studio",name,page,name,3)
  await navigate(page)
  assert.equal(await evaluate("document.documentElement.scrollWidth===window.innerWidth"),true)
  assert.equal(await evaluate("studio.snapshot.findings.length"),0)
}

async function dragPart(ref,dx,dy) {
  const [x,y,scale]=await evaluate(`(()=>{
    const at=new DOMPoint(...studio.parts.get("${ref}").anchor)
    const matrix=drawing.getScreenCTM()
    const loc=at.matrixTransform(matrix)
    return [loc.x, loc.y, matrix.a]
  })()`)
  await call("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",clickCount:1})
  const next={x:x+dx*scale,y:y+dy*Math.abs(scale)}
  await call("Input.dispatchMouseEvent",{type:"mouseMoved",...next,buttons:1,button:"left"})
  await call("Input.dispatchMouseEvent",{type:"mouseReleased",...next,button:"left",clickCount:1})
}

async function testPlan() {
  await open("beacon")
  await capture("studio")
  await dragPart("R4",1500,-6000)
  assert.equal(await evaluate("active"),"R4")
  assert.deepEqual(await evaluate("selectedPose().anchor"),[43500,10000])
  await evaluate("$('side').value=2;$('angle').value=270")
  await click("#apply")
  assert.equal(await evaluate("studio.snapshot.findings.length"),0)
  await capture("modified")
  await click("#undo")
  assert.equal(await evaluate("selectedPose().face"),1)
  await click("#redo")
  assert.equal(await evaluate("selectedPose().face"),2)
  await click("#review")
  await click("#connect")
  await capture("plan")
  const expected=readFileSync("examples/underside.edit","utf8")
  assert.equal(await evaluate("$('script').value"),expected)
  const target=join(root,"Beacon.edit")
  await click("#download")
  for(let i=0;i<80&&!existsSync(target);i++) await new Promise(resolve=>setTimeout(resolve,25))
  assert.equal(readFileSync(target,"utf8"),expected)
  const result=spawnSync("transfusion",["run","--","edit","examples/beacon.etch",target,"-","examples/beacon.wires"],{encoding:"utf8"})
  assert.equal(result.status,0,result.stderr)
  assert.match(result.stdout,/Full layout check passed/)
  await click("#close")
  await click('[data-face="2"]')
  await evaluate("$('y').value=16")
  await click("#apply")
  assert.match(await evaluate("$('warnings').textContent"),/Silk over pad/)
  await capture("silk-warning")
  await click("#revert")
  assert.equal(await evaluate("studio.edits.size"),0)
}

async function testResponsive() {
  await size(390,812)
  await open("tally")
  await capture("phone")
  await dragPart("SW1",12000,0)
  assert.match(await evaluate("$('warnings').textContent"),/Courtyard/)
  await call("Input.dispatchKeyEvent",{type:"keyDown",key:"z",modifiers:2})
  assert.equal(await evaluate("studio.edits.size"),0)
  await call("Input.dispatchKeyEvent",{type:"keyDown",key:"r"})
  assert.equal(await evaluate("selectedPose().angle"),90)
  await call("Input.dispatchKeyEvent",{type:"keyDown",key:"b"})
  await click('[data-face="2"]')
  await click("#fit")
  await dragPart("SW1",2500,0)
  assert.deepEqual(await evaluate("selectedPose().anchor"),[12500,12000])
  assert.equal(await evaluate("document.documentElement.scrollHeight"),812)
  await open("bridge")
  assert.match(await evaluate("$('editing').textContent"),/No placed footprints/)
}

try {
  await connect()
  await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:root},undefined)
  await size(1250,800)
  await testPlan()
  await testResponsive()
  assert.deepEqual(faults,[])
  console.log("Chromium verified drag, mirrored placement, checked download, history, warnings and mobile editing")
} finally {
  await shutdown()
}
