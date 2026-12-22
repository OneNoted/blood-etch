import {mkdtempSync,writeFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"
import {spawnSync} from "node:child_process"
import assert from "node:assert/strict"

const root=mkdtempSync(join(tmpdir(),"etch-filter-"))
function run(status,...args) {
  const cmd=spawnSync("transfusion",["run","--",...args],{encoding:"utf8"})
  const text=cmd.stdout+cmd.stderr
  assert.equal(cmd.status,status,text)
  return text.trim()
}

function closure(pressed,rows,cols) {
  const edges=Array.from({length:rows+cols},()=>new Set())
  for(let i=0;i<rows*cols;i++) {
    if(!(pressed&(1<<i))) continue
    const a=Math.floor(i/cols),b=rows+i%cols
    edges[a].add(b)
    edges[b].add(a)
  }
  let bits=0
  for(let i=0;i<rows;i++) {
    const seen=new Set([i])
    for(const node of seen) {
      for(const to of edges[node]) seen.add(to)
      if(node>=rows) bits|=1<<(i*cols+node-rows)
    }
  }
  return bits
}

function solutions(m) {
  const table=Array.from({length:2**(m.rows*m.columns)},()=>[])
  for(let pressed=0;pressed<table.length;pressed++) {
    if(pressed & ~m.present) continue
    table[m.isolated?pressed:closure(pressed,m.rows,m.columns)].push(pressed)
  }
  return table
}

function reference(m,sets) {
  const last=new Map(),held=new Set()
  let previous
  return (time,low)=>{
    const outputs=sets[low]
    const gap=previous!==undefined&&time-previous>m.maxGap
    previous=time
    if(gap) last.clear()
    const result={tick:time>>>0,status:"ok",stable:[],down:[],up:[],pending:[],uncertain:[]}
    for(const {row,column,label} of m.keys) {
      const bit=1<<((row-1)*m.columns+column-1)
      const choices=new Set(outputs.map(mask=>!!(mask&bit)))
      if(choices.size!==1) {
        result.uncertain.push(label)
        last.delete(label)
      } else if(choices.has(held.has(label))) {
        last.delete(label)
      } else {
        if(!last.has(label)) last.set(label,time)
        if(time-last.get(label)>=m.settle) {
          if(held.delete(label)) result.up.push(label)
          else {held.add(label);result.down.push(label)}
          last.delete(label)
        } else result.pending.push(label)
      }
      if(held.has(label)) result.stable.push(label)
    }
    const warnings=[]
    if(gap) warnings.push("gap")
    if(!outputs.length) warnings.push("impossible")
    else if(result.uncertain.length) warnings.push("ambiguous")
    if(warnings.length) result.status=warnings.join("+")
    return result
  }
}

async function example(title,mode,layout) {
  const base=join(root,title)
  const board=base+".etch",recipe=base+".matrix",capture=base+".capture",module=base+".mjs"
  writeFileSync(recipe,`matrix ${title} ${mode} 16 19\n${layout}\n`)
  run(0,"matrix",recipe,board)
  run(0,"decoder",board,recipe,"5","7",module)
  const {matrix:m,Decoder}=await import(pathToFileURL(module))
  const decoder=new Decoder(),other=new Decoder()
  const idle=Array(m.rows).fill(0)
  assert.throws(()=>decoder.push(-1,idle))
  assert.throws(()=>decoder.push(0,[]))
  assert.throws(()=>decoder.push(0,Array(m.rows).fill(1<<m.columns)))
  assert.throws(()=>decoder.push(0,Array(m.rows).fill(1.1)))
  assert.throws(()=>{m.keys[0].label="!"})
  decoder.push(0,idle)
  assert.throws(()=>decoder.push(0,idle))
  assert.throws(()=>decoder.push(-10>>>0,idle))
  assert.equal(decoder.push(2,idle).tick,2)
  decoder.reset()
  const sets=solutions(m)
  const oracle=reference(m,sets)
  const log=[`capture ${title} 5 7`]
  let clock=2**32-101
  const lines=[]
  for(let n=0;n<1000;n++) {
    const low=n<512?n:(Math.floor(n/3)*31)%512
    clock+=n%23===0?8:n%5+1
    const masks=Uint8Array.from(idle,(_,i)=>low>>(i*m.columns)&7)
    const bits=Array.from(masks,v=>v.toString(2).padStart(3,"0").split("").reverse().join("")).join("/")
    const expected=oracle(clock,low)
    const actual=decoder.push(clock>>>0,masks)
    assert.deepEqual(actual,expected)
    log.push(`${actual.tick} ${bits}`)
    lines.push(Object.values(expected).map(x=>Array.isArray(x)?x.join(" ")||"-":x).join("\t"))
  }
  assert.deepEqual(other.push(1,idle).stable,[])
  writeFileSync(capture,log.join("\n"))
  const output=run(1,"filter",board,recipe,capture).split("\n").slice(1)
  assert.deepEqual(output,lines)
  const valid=sets.filter(group=>group.length)
  console.log(`${title}: 512 low masks, ${valid.length} realizable observations, 1000 native and WebAssembly frames agree`)
}

function fullCount() {
  const recipe=join(root,"deck.matrix"),board=join(root,"deck.etch")
  const rows=Array.from({length:6},(_,i)=>"row "+Array.from({length:6},(_,j)=>`K${i}${j}`).join(" "))
  writeFileSync(recipe,`matrix Deck plain 16 16\n${rows.join("\n")}`)
  run(0,"matrix",recipe,board)
  const result=run(1,"decode",board,recipe,Array(6).fill("111111").join("/"))
  assert.match(result,/56294206205 compatible chords/)
  assert.match(result,/Minimum 11:/)
  assert.match(result,/Maximum 36:/)
}

try {
  await example("Dense","plain","row A B C\nrow D E F\nrow G H I")
  await example("Hollow","plain","row A - C\nrow D E F\nrow - H I")
  await example("Series","isolated","row A - C\nrow D E F\nrow - H I")
  fullCount()
} finally {
  rmSync(root,{recursive:true,force:true})
}
