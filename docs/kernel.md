# Placement module

Build with `mise run kernel`. The file `build/placement.wasm` needs no imports. It works with 32-bit signed integer records in linear memory, in microns. Use little-endian arrays and give each slice argument as a byte offset followed by the number of 32-bit elements. Supply valid, aligned ranges in the same instance and keep source and destination buffers separate. Call `blood_alloc(bytes, 8)` for storage and `blood_free(offset, bytes)` when finished. Create views after allocation in case memory grows.

All four functions return a signed 32-bit integer. A negative result indicates an invalid record. Callers remain responsible for the memory ranges.

## Geometry

`spacing(a, 7, b, 7, gap)` compares two profiles. Each contains `x1 y1 x2 y2 width height rect`.

- Height zero and rect zero describe a swept circular track with rounded ends. Equal endpoints give a disk. Otherwise endpoints must make an axis or 45 degree segment.
- Positive height requires equal endpoints. Set rect to 1 for a rectangle, 0 for an obround.
- Coordinates are within ±2,000,000 µm and widths and heights at most 2,000,000 µm. Width must be positive. Gap is in 0 through 500,000 µm.

The result is 2 for contact or overlap, 1 for a positive distance below the gap and 0 otherwise. Rectangles, disks, obrounds and segments use the same squared-distance routines as native inspection.

## Placement

`place(frame, 8, src, count * 5, dest, capacity)` reads two poses in old, new order. Each is `originX originY face angle`. Coordinates are within 0 through 500,000. Face 1 is front and 2 is back. The angle is 0, 90, 180 or 270 degrees clockwise. Up to 130 rows describe world geometry with `x y width height layers`. A plated pad uses height 0 and layers 3. A surface pad has positive width and height and uses its original face. For body corners set all three trailing fields to zero.

Etch undoes the original rotation and reflection, then applies the new pose. Capacity is measured in integers. A successful call returns the number of rows. A malformed record or short destination leaves the entire destination untouched.

## Placement checks

`edge(row, 12, boardWidth, boardHeight, edgeGap)` checks a copper profile or courtyard against the board. `pair(a, 12, b, 12, boardGap)` checks common-face interactions. Append `kind layers net auxiliary gap` to each profile. Net is a zero-based index in 0 through 511. The last field is the effective clearance for copper. Use 0 for unused fields.

| Kind | Geometry | Auxiliary |
| --- | --- | --- |
| 0 | Track or via | Via drill or 0 |
| 1 | Plated or surface pad | Pad drill or 0 |
| 2 | Silk stroke | 0 |
| 3 | Hardware circle on both faces | Copper exclusion diameter |
| 4 | Courtyard, first seven fields are `left top right bottom 0 0 0` | 0 |

Zero means no detected conflict. Positive results are bit masks. The bits are 1 for clearance, 2 for a short, 4 for a drill web, 8 for ink at a pad, 16 for copper in a hardware exclusion, 32 for overlapping courtyards, 64 for hardware inside a courtyard, 128 for the edge margin and 256 for courtyard overhang. Cases such as two colliding mounting screws do not move in Studio and remain the responsibility of `rules`.

See [kernel.js](../studio/kernel.js) for an example caller and [live.py](../tools/live.py) for independent geometry checks.
