# Matrix decoder

A scan of a key matrix says which crossings are low, not which keys are down. Etch works out the keys, says when a scan has several explanations, and debounces the result over time.

## Explain one scan

```sh
etch keypad board examples/pocket.matrix -o pocket.etch
etch keypad decode pocket.etch examples/pocket.matrix 110/110
etch keypad decode pocket.etch examples/pocket.matrix 111/111
```

Pocket has two rows of three places without diodes, and the middle of the top row is empty. `110/110` can only be UP, LT and DN: the low at the empty place needs all three. `111/111` fits five chords. DN is certain, and at least three of the other four keys are down. The second command exits with 1, because the answer is not unique.

## Replay scans over time

```sh
etch keypad replay pocket.etch examples/pocket.matrix examples/pocket.capture
```

A capture starts with `capture NAME SETTLE_MS GAP_MS`. Every further line is a time in milliseconds and a scan.

A key changes its state when every scan during the settle time agrees. A scan that contradicts it, or that has several explanations for this key, starts the time again. A pause longer than the gap forgets all keys that were about to change. A scan that no chord explains changes nothing. The example contains a gap and an unclear scan, so it exits with 1.

The clock may wrap around at 2³² milliseconds. A capture has up to 1,024 scans.

## Use it in your own program

```sh
etch keypad decoder pocket.etch examples/pocket.matrix --settle 5 --gap 7 -o pocket.mjs
```

This writes one JavaScript module with the decoder as WebAssembly inside. It loads no other file.

```js
import { Decoder, matrix } from "./pocket.mjs"

const keys = new Decoder()
console.log(matrix.keys)
console.log(keys.push(0, [3, 3]).pending)
console.log(keys.push(5, [3, 3]).down)
keys.reset()
```

`push(time, rows)` takes one number per row, with the first column in the lowest bit, so `110` in the text form is 3. It returns the names of keys in `stable`, `down`, `up`, `pending` and `uncertain`, and a `status`: `ok`, `ambiguous`, `impossible`, `gap`, `gap+ambiguous` or `gap+impossible`. Wrong arguments throw and leave the state as it was. Each `Decoder` has a state of its own.

## How it counts

Etch closes every switch that could be down and compares the resulting scan with the one it got. If they differ, no chord explains it. A key is certain if the scan changes without it. The number of possible chords is counted over the connected groups of rows and columns, which takes at most 4,096 steps for a matrix of six by six.

[All guides](README.md)
