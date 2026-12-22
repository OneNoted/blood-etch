# Key state from raw scans

```sh
mise run run -- matrix examples/pocket.matrix pocket.etch
mise run run -- decode pocket.etch examples/pocket.matrix 110/110
mise run run -- decode pocket.etch examples/pocket.matrix 111/111
mise run run -- filter pocket.etch examples/pocket.matrix examples/pocket.capture
mise run decoder -- pocket.etch examples/pocket.matrix 5 7 pocket.mjs
```

Assume a healthy matrix, one coherent sample across rows, and low bits ordered by connector pins. The model omits switch action during the row sweep. Use `diagnose` with known presses to check the fault hypothesis separately. The second decode and filter examples deliberately exit with findings.

## Direct contacts

A low at a hole can still determine a unique chord. In Pocket the top middle key is absent. Seeing `110/110` forces all three remaining contacts in the upper-left rectangle. With `111/111` the middle key of the bottom row must be pressed, plus at least three of the four outside keys. Five chords fit this reading. Individual uncertain keys may have dependencies. Selecting them independently can give an impossible chord.

Etch first closes every occupied switch at an asserted position. A mismatch between the predicted and supplied scan makes the reading impossible. Otherwise this maximal chord is feasible. A switch is mandatory if removing it breaks that closure. Removing dispensable edges successively yields one spanning forest and therefore a minimum chord.

To count all compatible chords, each active connected component must remain connected and different components are independent. For each vertex subset S the number of edge subsets is two raised to the count of available internal switches. Fix the last vertex and subtract every way for its connected component to cover only a proper subset T of S. Each such term combines a connected choice for T and an arbitrary edge subset outside T, with no crossing edges. Smaller subsets are already known. At most twelve vertices give 4,096 subset entries. Counts fit in 64 bits. This counting step runs only in `decode`.

## Timed replay

A log starts with `capture NAME SETTLE_MS GAP_MS`, followed by one `TICK_MS ROWS` line per frame. Use 1 to 60,000 for both settings. Ticks are unsigned decimal 32-bit milliseconds, wrapping at 2³². A forward step must be positive and below 2³¹ ms. Include holes in each bit string. Use at most 1,024 samples in 1,025 lines including the header. Each line allows up to 128 bytes.

For each definite switch that differs from its stable state, a timer begins at the first qualifying sample. The first matching sample at or beyond the settlement interval emits a transition. A return to the stable state or uncertainty cancels a pending change. The stable state starts released. A gap larger than the configured maximum cancels all timers before processing the new frame. An impossible reading holds all stable states and cancels all timers. Applications must decide how to handle stale states and lost input.

## Stream decoder

Import the generated ES module in a host with BigInt and WebAssembly support. Build from the trusted repository with `mise run decoder`. No asset paths or downloads are required at runtime.

```js
import {Decoder, matrix} from "./pocket.mjs"

const keys = new Decoder()
console.log(matrix.keys)
console.log(keys.push(0, [3, 3]).pending)
console.log(keys.push(5, [3, 3]).down)
keys.reset()
```

Use one number per row, with the first column in the **least significant bit**. The first two columns active correspond to mask 3 and to textual `110` on Pocket. Supply an Array or Uint8Array. Read `stable`, `down`, `up`, `pending` and `uncertain` as arrays of key names in grid order. The returned status can be `ok`, `ambiguous`, `impossible`, `gap`, `gap+ambiguous` or `gap+impossible`. Invalid argument shapes or timing throw before accepting a frame. Instances do not share state. Each Blood filter uses 48 unsigned 64-bit words. That excludes the WebAssembly runtime, instance memory and JavaScript allocations.

`mise run decoder-test` enumerates every possible chord for three small grids and checks native and exported behavior against compatible press sets. The supplied capture is synthetic.
