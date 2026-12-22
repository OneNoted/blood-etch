import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {spawnSync} from "node:child_process"
import assert from "node:assert/strict"

const binary=readFileSync("build/placement.wasm")
const {scan,scan_path}=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports

function walk(rows,cols,fwd,rev,checkPaths=false) {
  const edges=Array.from({length:rows+cols},()=>[])
  for(let i=0;i<rows*cols;i++) {
    const row=Math.floor(i/cols),col=rows+i%cols
    const flag=1n<<BigInt(i)
    if(fwd&flag) edges[row].push(col)
    if(rev&flag) edges[col].push(row)
  }
  let answer=0n
  for(let row=0;row<rows;row++) {
    const seen=new Set([row]),distances=new Map([[row,0]])
    for(const node of seen) {
      for(const to of edges[node]) {
        if(!seen.has(to)) distances.set(to,distances.get(node)+1)
        seen.add(to)
      }
      if(node>=rows) answer|=1n<<BigInt(row*cols+node-rows)
    }
    if(!checkPaths) continue
    for(let col=0;col<cols;col++) {
      let path=scan_path(BigInt(rows),BigInt(cols),fwd,rev,BigInt(row+1),BigInt(col+1))
      if(!seen.has(rows+col)) {
        assert.equal(path,0n)
        continue
      }
      assert.equal(Number(path&15n),row+1)
      let last=row,steps=0
      while((path>>=4n)!==0n) {
        const node=Number(path&15n)-1
        assert.ok(edges[last].includes(node))
        last=node
        steps++
      }
      assert.equal(last,rows+col)
      assert.equal(steps,distances.get(rows+col))
    }
  }
  return answer
}

function compare(rows,cols,fwd,rev,paths=false) {
  assert.equal(scan(BigInt(rows),BigInt(cols),fwd,rev),walk(rows,cols,fwd,rev,paths))
}

function wasm() {
  for(let f=0n;f<512n;f++) for(let b=0n;b<512n;b++) compare(3,3,f,b)
  let seed=9813n
  function bits(n) {
    seed=BigInt.asUintN(64,seed*6364136223846793005n+1442695040888963407n)
    return seed>>BigInt(64-n)
  }
  for(let rows=1;rows<=6;rows++) for(let cols=1;cols<=6;cols++) {
    for(let i=0;i<200;i++) compare(rows,cols,bits(rows*cols),bits(rows*cols),true)
  }
  assert.equal(scan(6n,6n,1n<<36n,0n),1n<<62n)
  console.log("Compared 269344 directed graphs and 88200 path queries against a separate breadth-first search")
}

function run(status,...args) {
  const result=spawnSync("transfusion",["run","--",...args],{encoding:"utf8"})
  const text=result.stdout+result.stderr
  assert.equal(result.status,status,text)
  return text.trim()
}

function trials(root,isolated) {
  const id=isolated?"isolated":"plain"
  const spec=join(root,id+".matrix"),board=join(root,id+".etch"),file=join(root,id+".samples")
  writeFileSync(spec,`matrix Test ${id} 17 18\nrow A B C\nrow D E F\n`)
  run(0,"matrix",spec,board)
  const vectors=run(0,"vectors",board,spec).split("\n").slice(1).map(s=>s.split("\t")[0])
  const cases=["healthy"]
  for(const key of "ABCDEF") {
    cases.push("open "+key,"stuck "+key)
    if(isolated) cases.push("reverse "+key,"bypass "+key)
  }
  cases.push("row R1","row R2","column C1","column C2","column C3")
  const flags=key=>1n<<BigInt("ABCDEF".indexOf(key))
  function sense(fault,keys) {
    const [kind,target]=fault.split(" ")
    let fwd=0n,rev=0n
    for(const key of "ABCDEF") {
      const bad=key===target
      if(bad&&kind==="open") continue
      if(!keys.includes(key)&&!(bad&&kind==="stuck")) continue
      if(!bad||kind!=="reverse") fwd|=flags(key)
      if(!isolated||(bad&&["reverse","bypass"].includes(kind))) rev|=flags(key)
    }
    const result=walk(2,3,fwd,rev)
    return [1,2].map(r=>[1,2,3].map(c=>{
      if(target==="R"+r||target==="C"+c) return 0
      return Number(result>>BigInt((r-1)*3+c-1)&1n)
    }).join("")).join("/")
  }
  for(const fault of cases) {
    const lines=vectors.map(keys=>"read "+sense(fault,keys)+(keys==="-"?"":" "+keys))
    writeFileSync(file,"samples Test\n"+lines.join("\n"))
    const answer=run(fault==="healthy"?0:1,"diagnose",board,spec,file)
    assert.equal(answer,"Unique match: "+fault)
  }
  console.log(`Identified every ${id} model from independently simulated scans using ${vectors.length} chords`)
}

wasm()
const root=mkdtempSync(join(tmpdir(),"scans-"))
try {
  trials(root,true)
  trials(root,false)
  const recipe="examples/relay.matrix",board=join(root,"relay.etch")
  run(0,"matrix",recipe,board)
  assert.equal(run(1,"diagnose",board,recipe,"examples/relay.samples"),"Unique match: reverse 4")
} finally {
  rmSync(root,{recursive:true,force:true})
}
