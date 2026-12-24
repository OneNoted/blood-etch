"use strict"
const el=id=>document.getElementById(id)
const {model,kernel}=JSON.parse(el("scene").textContent)
const {keys,rows,columns,isolated,cases,vectors,width,height,nets,mounts,copper}=model
const binary=Uint8Array.from(atob(kernel),c=>c.charCodeAt(0))
const api=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
api.__wasm_call_ctors()
const nr=BigInt(rows),nc=BigInt(columns)
const cell=(r,c)=>(r-1)*columns+c-1
const bit=i=>1n<<BigInt(i)
const cells=Array.from({length:rows*columns},(_,index)=>({
  index,row:Math.floor(index/columns)+1,column:index%columns+1,flag:bit(index)
}))
for(const key of keys) cells[cell(key.row,key.column)].key=key
let scenario=0
let pressed=0n
let selected=null
const captures=cases.map(()=>new Map())

function compute(mask) {
  const {held,block,back,mute}=cases[scenario]
  const forward=api.forward_edges(mask,BigInt(held),BigInt(block))
  const reverse=api.reverse_edges(mask,BigInt(held),BigInt(block),BigInt(back),isolated)
  const low=api.scan(nr,nc,forward,reverse)&~BigInt(mute)
  return {low,forward,reverse}
}

function route(target,snapshot) {
  if(!(target.flag&snapshot.low)) return []
  let path=api.scan_path(nr,nc,snapshot.forward,snapshot.reverse,BigInt(target.row),BigInt(target.column))
  const nodes=[]
  while(path) {
    nodes.push(Number(path&15n))
    path>>=4n
  }
  return nodes
}

function formatKeys(mask) {
  return cells.filter(c=>c.key&&(mask&c.flag)).map(c=>c.key.label).join(" ")
}

function formatBits(mask) {
  let bits=""
  for(const c of cells) {
    if(c.row>1&&c.column===1) bits+="/"
    bits+=mask&c.flag?"1":"0"
  }
  return bits
}

function outcome(c,low) {
  if(pressed&c.flag) return low&c.flag?"active":"miss"
  return low&c.flag?"extra":""
}

function capture(mask) {
  const records=captures[scenario]
  if(records.size>=512&&!records.has(mask)) return false
  const phrase=formatKeys(mask)
  records.set(mask,`read ${formatBits(compute(mask).low)}${phrase?" "+phrase:""}`)
  return true
}

function sampleFile() {
  const lines=[`samples ${model.board}`,...captures[scenario].values()]
  return lines.join("\n")+"\n"
}
