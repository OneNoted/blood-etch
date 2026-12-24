# Etch in a browser

Two WebAssembly libraries come out of the repository. `etch.wasm` is the whole engine with JSON on both sides. `kernel.wasm` is a small set of functions on numbers, for pages that move things sixty times a second. Neither imports anything.

## The whole engine

```sh
etch example dice.etch -o dice.etch
```

`mise run wasm` builds `build/etch.wasm`, roughly 1 MB, or a third of that compressed. The loader is [wasm/etch.js](../wasm/etch.js).

```js
import { loadEtch } from "./etch.js"

const reply = await fetch("etch.wasm")
const ask = await loadEtch(await reply.arrayBuffer())

const board = await (await fetch("dice.etch")).text()
const { value, error } = ask({ ask: "route", board, width: "0.4", pitch: "0.635" })
if (error) console.log(error.message, error.document, error.line)
else console.log(value.board, value.paths, value.vias)
```

Every answer has a `value` or an `error` with a message and, if it is about a line, the document and the line. All texts are the same as those of the program.

| `ask` | More fields | Value |
| --- | --- | --- |
| `inspect` | `board`, `wires` | Everything about the board: copper, parts, findings, missing links. The same as `etch scene` |
| `route` | `board`, `width`, `pitch`, `from`, `to` | `board` with new tracks, `paths`, `vias`, `segments`, `expansions`. Without `from` and `to` it routes all links |
| `edit` | `board`, `script`, `wires` | As above, after an [edit script](revisions.md#edit-scripts) |
| `draw` | `board`, `style`, `back` | SVG. Styles are `copper`, `silk`, `assembly`, `paste`, `template` |
| `pack` | `board`, `wires` | `files` with `layer`, `name`, `text`, `objects`, and `zip` in Base64 |
| `export` | `board` | A KiCad board |
| `keypad` | `recipe` | `board` and `wires` of a [keypad](keypads.md) |
| `lab` | `board`, `recipe` | The keypad with its keys and faults, as the lab page uses it |

`wires`, `back`, `from` and `to` can be left out. Lengths are texts such as `"0.4"`, so that no digit gets lost. Routing takes some milliseconds up to seconds on a large board, so call it in a worker. [site/worker.js](../site/worker.js) and [site/hero.js](../site/hero.js) show how the website does it.

## The kernel

`mise run pages` builds `build/kernel.wasm`, 23 KB, and copies it into the program for the pages it writes.

Call `__wasm_call_ctors()` once after loading. The placement functions work with 32-bit signed integer records in linear memory, in microns. Matrix functions use 64-bit masks. Use little-endian arrays and give each slice argument as a byte offset followed by the number of elements. Supply valid, aligned ranges in the same instance and keep source and destination buffers separate. Call `blood_alloc(bytes, 8)` for storage and `blood_free(offset, bytes)` when finished. Create views after allocation in case memory grows.

All four placement functions return a signed 32-bit integer. A negative result indicates an invalid record. Callers remain responsible for the memory ranges.

### Geometry

`spacing(a, 7, b, 7, gap)` compares two profiles. Each contains `x1 y1 x2 y2 width height rect`.

- Height zero and rect zero describe a swept circular track with rounded ends. Equal endpoints give a disk. Otherwise endpoints must make an axis or 45 degree segment.
- Positive height requires equal endpoints. Set rect to 1 for a rectangle, 0 for an obround.
- Coordinates are within ±2,000,000 µm and widths and heights at most 2,000,000 µm. Width must be positive. Gap is in 0 through 500,000 µm.

The result is 2 for contact or overlap, 1 for a positive distance below the gap and 0 otherwise. Rectangles, disks, obrounds and segments use the same squared-distance routines as native inspection.

### Placement

`place(frame, 8, src, count * 5, dest, capacity)` reads two poses in old, new order. Each is `originX originY face angle`. Coordinates are within 0 through 500,000. Face 1 is front and 2 is back. The angle is 0, 90, 180 or 270 degrees clockwise. Up to 130 rows describe world geometry with `x y width height layers`. A plated pad uses height 0 and layers 3. A surface pad has positive width and height and uses its original face. For body corners set all three trailing fields to zero.

Etch undoes the original rotation and reflection, then applies the new pose. Capacity is measured in integers. A successful call returns the number of rows. A malformed record or short destination leaves the entire destination untouched.

### Placement checks

`edge(row, 12, boardWidth, boardHeight, edgeGap)` checks a copper profile or courtyard against the board. `pair(a, 12, b, 12, boardGap)` checks common-face interactions. Append `kind layers net auxiliary gap` to each profile. Net is a zero-based index in 0 through 511. The last field is the effective clearance for copper. Use 0 for unused fields.

| Kind | Geometry | Auxiliary |
| --- | --- | --- |
| 0 | Track or via | Via drill or 0 |
| 1 | Plated or surface pad | Pad drill or 0 |
| 2 | Silk stroke | 0 |
| 3 | Hardware circle on both faces | Copper exclusion diameter |
| 4 | Courtyard, first seven fields are `left top right bottom 0 0 0` | 0 |

Zero means no detected conflict. Positive results are bit masks. The bits are 1 for clearance, 2 for a short, 4 for a drill web, 8 for ink at a pad, 16 for copper in a hardware exclusion, 32 for overlapping courtyards, 64 for hardware inside a courtyard, 128 for the edge margin and 256 for courtyard overhang. Cases such as two colliding mounting screws do not move in Studio and remain the responsibility of `check`.

See [kernel.js](../pages/studio/kernel.js) for an example caller.

### Matrix masks

Use unsigned 64-bit values for scalar arguments and results below, except the isolation flag and filter status, which use 32-bit integers. In JavaScript pass BigInt for each 64-bit value. Use 1 for isolation and 0 for direct contacts. Rows and columns each range from 1 to 6. Position R1 C1 is the least significant bit. The bit for one-based row `r` and column `c` is at index `(r - 1) * columns + c - 1`. Holes retain their bit positions.

- `forward_edges(pressed, held, block)` gives contacts that can propagate a low from row to column. The held and block masks describe a stuck or open contact.
- `reverse_edges(pressed, held, block, back, isolated)` gives the return direction. Direct switches conduct both ways. An isolated return requires the matching back bit at a closed switch.
- `scan(rows, columns, forward, reverse)` returns the low mask after propagation. It does not mute disconnected external pins. The caller applies that mask separately. Invalid input returns 2⁶².
- `scan_path(rows, columns, forward, reverse, row, column)` returns a shortest path or zero for no path or invalid input. Read four-bit groups from the least significant end until zero. Nodes 1 through `rows` denote row pins. The remaining nodes denote columns, counting from `rows + 1`.
- `certain_keys(rows, columns, present, low, isolated)` returns mandatory key bits or 2⁶² for an invalid or impossible observation. Uncertain positions are the other populated low bits.

### Streaming state

`filter_frame(offset, 48, rows, columns, present, isolated, settle, maxGap, tick, low)` takes an aligned zero-initialized array of 48 unsigned 64-bit words. The byte offset and element count use 32-bit arguments. Keep one array per stream. Use the same dimensions, population, mode and timing until resetting all words to zero. Timing uses milliseconds.

The first word records the accepted tick plus one. Read words 1 through 5 as stable, pending, press, release and uncertain masks. Treat all words as read-only between calls. A negative result leaves the previous frame intact. Return values −1 and −2 indicate invalid configuration or input and invalid clock order, respectively. Nonnegative results use bit 1 for ambiguity, bit 2 for an impossible reading and bit 4 for a sampling gap. See [decoder semantics](decoder.md) and [the module wrapper](../pages/decoder/decoder.js) for timing and event details.

[All guides](README.md)
