# Layout files

A layout is a text file with one statement per line. Coordinates are millimeters with up to three decimal places. They start at the top left corner of the front and grow to the right and down, also for things on the back.

| Statement | Meaning |
| --- | --- |
| `board NAME WIDTH HEIGHT` | A rectangular board. This comes first |
| `rules GAP EDGE TRACK DRILL RING` | Minimums for the whole board. Default `0.2 0.5 0.2 0.3 0.15` |
| `net NAME` | A net, before its first use |
| `class NAME GAP TRACK NET ...` | Larger minimums for some nets |
| `router [CLASS] DIAMETER DRILL COST` | The vias that the router adds. Default `0.8 0.4 8` |
| `mount REF X Y DRILL HEAD` | A hole without copper, and the space its screw needs |
| `footprint NAME` to `end` | A component, see [below](#footprints) |
| `place REF FOOTPRINT VALUE F\|B X Y ANGLE NET ...` | A component on the front or back |
| `pad REF.PIN NET X Y DIAMETER DRILL` | A single plated hole |
| `track NET F\|B WIDTH X Y X Y ...` | Copper through these points |
| `via NET X Y DIAMETER DRILL` | A plated hole between the sides |
| `node`, `stitch`, `route`, `length`, `skew` | Tracks between names, see [routing](routing.md) |
| `label F\|B X Y ANGLE STEP WIDTH TEXT` | Lettering |
| `silk F\|B WIDTH X Y X Y ...` | A printed line |

Names of nets, parts and pins are case-sensitive and have up to 40 ASCII letters, digits, `+`, `-` and `_`. Every step of a track is horizontal, vertical or at 45 degrees. [bridge.etch](../examples/bridge.etch) is a complete file with 18 statements.

```sh
etch info examples/bridge.etch
etch list nets examples/bridge.etch
etch draw examples/bridge.etch -o bridge.svg
etch draw examples/bridge.etch --view back -o underside.svg
```

The drawing shows both sides from the front, with the front in salmon, the back in blue and holes in gold. `--view front` hides the back. `--view back` shows the back as you see it when you turn the board over.

## Footprints

```text
footprint Lamp
body -1.1 -0.7 1.1 0.7 0.35
land K -1 0 1 1.5 rect 0.05
land A 1 0 1 1.5 oval 0.05
end

place D1 Lamp Red F 6 7 90 GND LED1
```

- `body LEFT TOP RIGHT BOTTOM MARGIN` is the outline of the component. With the margin around body and pads it forms a courtyard. Courtyards on the same side must not overlap. A footprint without a body skips this check.
- `hole PIN X Y DIAMETER DRILL` is a plated hole.
- `land PIN X Y WIDTH HEIGHT rect|oval [INSET|off]` is a pad on the side of the component. The inset makes the opening for solder paste smaller on every edge. `off` leaves the paste out.

On the back, the footprint is mirrored left to right first. Then it is turned clockwise by 0, 90, 180 or 270 degrees and moved to its place. The nets of `place` follow the order of the pins.

```sh
etch list bom examples/lantern.etch
etch list bodies examples/lantern.etch
etch draw examples/lantern.etch --style assembly --view back -o assembly.svg
etch draw examples/lantern.etch --style paste --view back -o paste.svg
etch fab positions examples/lantern.etch -o parts.csv
```

The assembly drawing marks the first pin of each part with a red ring and draws courtyards as dots. The position file uses the same axes and angles as KiCad: Y grows upwards and angles turn counterclockwise. It leaves out parts with drilled pins unless you add `--all`.

## Mounting holes

```sh
etch list mounts examples/tally.etch
etch draw examples/tally.etch --style template -o mounting.svg
```

`mount H1 3 3 2.2 5` drills 2.2 mm and keeps a circle of 5 mm free of copper and components on both sides. Print the template at 100 percent and check it with a ruler against the bar of 20 mm before you drill. Its table counts from the corner you see, so X on the back is the board width minus X on the front.

## Lettering

```sh
etch draw examples/beacon.etch --style silk --view back -o rear.svg
```

`label F 15 27 0 0.38 0.22 BEACON` centers a text. A letter is six steps high and four wide, so this one is 2.28 mm high, with lines of 0.22 mm. The font has capitals, digits, space and `+ - _ / . : > < =`. Text on the back is mirrored for you, while its center still uses front coordinates.

Lettering has to stay clear of the board edge, of pads, of screws and of other lettering. When a board has any, the fabrication files include a layer for both sides.

## What a check covers

```sh
etch check examples/bridge.etch --rules-only
etch check examples/bridge.etch
etch list islands examples/bridge.etch
```

`--rules-only` looks at sizes and distances. A distance that is exactly the minimum passes. The full check also wants every net connected, no track that ends in nothing, and a use for every via on both sides.

`check` knows shapes in a plane. It does not know currents, heat, solder mask bridges or the tolerances of a factory.

## Limits

| | |
| --- | --- |
| Board | 500 × 500 mm |
| File | 512 KiB, 8,192 lines of 4,096 bytes |
| Nets | 512, in 64 classes |
| Components | 512, of 256 footprints with 128 pins each |
| Copper | 4,096 pads, vias and track segments |
| Mounting holes | 64 |
| Lettering | 128 statements, 4,096 strokes, 64 characters each |

[All guides](README.md)
