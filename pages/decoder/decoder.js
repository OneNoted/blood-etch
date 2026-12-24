const bytes=Uint8Array.from(atob(payload.kernel),c=>c.charCodeAt(0))
const module=new WebAssembly.Module(bytes)
for(const key of payload.model.keys) {
  Object.freeze(key.at)
  Object.freeze(key)
}
Object.freeze(payload.model.keys)
export const matrix=Object.freeze(payload.model)
const {rows,columns,isolated,present,settle,maxGap}=matrix
const flags=matrix.keys.map(key=>1n<<BigInt((key.row-1)*columns+key.column-1))

function labels(mask) {
  return matrix.keys.filter((_,i)=>mask&flags[i]).map(key=>key.label)
}

function pack(values) {
  if(!(values instanceof Uint8Array||Array.isArray(values))||values.length!==rows)
    throw new TypeError(`Expected ${rows} row masks`)
  let bits=0n
  for(let i=0;i<rows;i++) {
    const mask=values[i]
    if(!Number.isInteger(mask)||mask<0||mask>=2**columns)
      throw new RangeError(`Expected a ${columns}-bit mask on R${i+1}`)
    bits|=BigInt(mask)<<BigInt(i*columns)
  }
  return bits
}

export class Decoder {
  #api=new WebAssembly.Instance(module).exports
  #base=this.#api.blood_alloc(384,8)
  #state=new BigUint64Array(this.#api.memory.buffer,this.#base,48)
  constructor() {
    this.#api.__wasm_call_ctors()
    this.reset()
  }
  reset() {
    this.#state.fill(0n)
  }
  push(tick,masks) {
    if(!Number.isInteger(tick)||tick<0||tick>=2**32) throw new RangeError("Expected uint32 milliseconds")
    const low=pack(masks)
    const result=this.#api.filter_frame(this.#base,48,BigInt(rows),BigInt(columns),BigInt(present),
      isolated,BigInt(settle),BigInt(maxGap),BigInt(tick),low)
    if(result===-2) throw new RangeError("Expected forward tick distance below 2147483648 ms")
    if(result<0) throw new RangeError("Rejected frame")
    const status=["ok","ambiguous","impossible","","gap","gap+ambiguous","gap+impossible"][result]
    const state=this.#state
    return {tick,status,stable:labels(state[1]),down:labels(state[3]),up:labels(state[4]),
      pending:labels(state[2]),uncertain:labels(state[5])}
  }
}
