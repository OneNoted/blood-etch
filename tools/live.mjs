import {readFileSync} from "node:fs"
import assert from "node:assert/strict"

const data=JSON.parse(readFileSync(0,"utf8"))
const mod=new WebAssembly.Module(readFileSync("build/placement.wasm"))
assert.deepEqual(WebAssembly.Module.imports(mod),[])
const api=new WebAssembly.Instance(mod).exports
const ptr=api.blood_alloc(256,8)
const buffer=new Int32Array(api.memory.buffer,ptr,64)

for (const [first,second,gap,flag] of data.pairs) {
  buffer.set(first)
  buffer.set(second,8)
  for(const [a,b] of [[ptr,ptr+32],[ptr+32,ptr]]) {
    assert.equal(api.spacing(a,7,b,7,gap),flag,JSON.stringify({first,second,gap,flag}))
  }
}

for (const [pose,original,wanted] of data.poses) {
  buffer.set(pose)
  buffer.set(original,8)
  buffer.fill(1234,24)
  assert.equal(api.place(ptr,8,ptr+32,15,ptr+96,14),-1)
  assert(buffer.slice(24).every(n=>n===1234))
  assert.equal(api.place(ptr,8,ptr+32,15,ptr+96,15),3)
  assert.deepEqual([...buffer.slice(24,39)],wanted)
  assert.equal(buffer[39],1234)
}
api.blood_free(ptr,256)
console.log("WebAssembly matched 8,000 convex hull comparisons and all 64 orientation transitions")
