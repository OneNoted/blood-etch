# Layout reference

Run from the repository root. See also [routing and constraints](routing.md) and [KiCad exchange](production.md).

## Try the signal crossover

```sh
build/etch info examples/bridge.etch
build/etch list nets examples/bridge.etch
build/etch draw examples/bridge.etch -o bridge.svg
build/etch draw examples/bridge.etch --view back -o underside.svg
```

Open the SVG in a browser and zoom in. Salmon lines run on the front, cyan lines on the back. Gold rings show through connections. Hover for names and sizes. The default `both` view looks through from the front. Use `front` to hide the back or `back` to see only the underside reflected left to right. Dots are 1 mm apart. An existing output file is replaced only with `--force`.

## Write a layout

Coordinates in millimeters start at the top left of the front face and increase right and down on **both** layers. Write up to three decimal places, including a leading zero for values below one. Use spaces or tabs between fields. See [Bridge](../examples/bridge.etch) for a complete file.

```text
board NAME WIDTH HEIGHT
rules GAP EDGE TRACK DRILL RING
net NAME
pad REF.PIN NET X Y DIAMETER DRILL
via NET X Y DIAMETER DRILL
track NET F|B WIDTH X Y X Y ...
```

Begin with one rectangular board. Optionally state minimum copper separation, edge clearance, track width, hole diameter and radial annular ring before the first copper. Defaults are `0.2 0.5 0.2 0.3 0.15`. Declare each case-sensitive net before use. Names, references and pin numbers allow ASCII letters, digits, `+`, `-` and `_` up to 40 characters. A through pad has a unique pin name. A via has no pin. Each joins front to back. Track points form a continuous polyline with round ends. Every step must be horizontal, vertical or diagonal at 45 degrees.

## Reuse a footprint

[Axis](../examples/axis.etch) uses a four-way header on opposite faces.

```text
footprint Row4
body -5.08 -1.27 5.08 1.27 0.25
hole 1 -3.81 0 1.8 1
hole 2 -1.27 0 1.8 1
hole 3 1.27 0 1.8 1
hole 4 3.81 0 1.8 1
end

place J1 Row4 Header F 5 10 90 P CLK DATA GND
place J2 Row4 Header B 29 10 270 P CLK DATA GND
```

`hole PIN X Y DIAMETER DRILL` accepts signed local coordinates. Optional `body LEFT TOP RIGHT BOTTOM MARGIN` describes a rectangle in the same frame. `place REF FOOTPRINT VALUE F|B X Y ANGLE NET ...` binds pins in declaration order. The underside reflects local X before a clockwise rotation of 0, 90, 180 or 270 degrees. Finally the origin moves to X,Y on the board. Reference and value use the same alphabet as net names. Keep loose pads and placements on separate references.

```sh
build/etch list bom examples/axis.etch
build/etch list bodies examples/axis.etch
build/etch draw examples/axis.etch --style assembly --view back -o axis.svg
```

A declared body enables a courtyard around the union of body and pad bounds with the requested margin. Etch checks containment and same-face courtyard overlap. Parts with no body skip these tests. The assembly guide shows the selected face, all visible plated holes, a red ring at each first declared pin and dotted courtyards. `mise run oracle` compares all eight mounting transforms with KiCad. Use `list bom` for quantities by pattern and value. Tables are tab-separated text. Import reference fields as plain text in spreadsheet software.

## Mix surface and through parts

[Lantern](../examples/lantern.etch) is a three-channel indicator layout. It uses two front and one rear resistor and lamp pairs. A shared return crosses to the front through two vias.

```text
footprint Lamp
body -1.1 -0.7 1.1 0.7 0.35
land K -1 0 1 1.5 rect 0.05
land A 1 0 1 1.5 oval 0.05
end
```

`land PIN X Y WIDTH HEIGHT rect|oval [INSET|off]` creates a single-face terminal. Dimensions follow the local footprint axes. The minimum track width also applies to the smaller land dimension. The optional paste inset reduces the opening on each edge. Omit it for full size or use `off` to keep copper and mask without paste. Through holes and surface lands may share a pattern.

```sh
build/etch check examples/lantern.etch --wires examples/lantern.wires
build/etch fab positions examples/lantern.etch -o parts.csv
build/etch draw examples/lantern.etch --style paste --view back -o paste.svg
```

`fab positions` uses the placement anchor, upward positive Y, counterclockwise angles and millimeters to match KiCad position files. By default it leaves out every component with a drilled pad. Add `--all` to include those. Verify origins and rotations against your equipment. The paste drawing shows black apertures, viewed from the requested mounting side. The underside proof is mirrored. Use production tools for stencil preparation.

`mise run oracle` compares both CSV selections and the paste apertures with KiCad.

## Fit a switch panel

```sh
build/etch check examples/tally.etch --wires examples/tally.wires
build/etch list mounts examples/tally.etch
build/etch view examples/tally.etch --wires examples/tally.wires -o tally.html
build/etch draw examples/tally.etch --style template -o mounting.svg
```

[Tally](../examples/tally.etch) is a four-contact panel with a common return. The example uses idealized two-pin contacts on 6 mm centers. Check actual component dimensions before use. `mount H1 3 3 2.2 5` places an unplated hole at (3, 3) with a 2.2 mm drill and 5 mm diameter reserved for hardware on **both** faces. Mount references share the component namespace. Up to 64 are allowed. The hole uses the minimum drill, web and edge rules. The hardware circle must stay on the board, clear courtyards and avoid other hardware. Etch excludes copper to the larger of that circle and the hole plus a radial clearance equal to the larger of the gap and edge minimums. A* routing observes that exclusion.

The mounting template requires physical checks to pass. Select `--view front` or `--view back` and print at 100%. Verify the 20 mm scale bar. The table measures from the displayed top left, so back X equals board width minus front X. Larger boards may need oversize media. Check reference text on crowded layouts. The viewer keeps front coordinates in all views and snaps distance measurements to mounting centers.

KiCad exports holes without pins, nets, BOM lines or placement entries. Drill files distinguish plated and non-plated tools. Hardware circles are fabrication graphics. Recheck hardware clearances after any changes in KiCad. `mise run oracle` compares the drill files with KiCad.

## Letter an indicator board

```sh
build/etch check examples/beacon.etch --wires examples/beacon.wires
build/etch view examples/beacon.etch --wires examples/beacon.wires -o beacon.html
build/etch draw examples/beacon.etch --style silk --view back -o rear.svg
build/etch fab pack examples/beacon.etch --wires examples/beacon.wires -o beacon.zip
```

[Beacon](../examples/beacon.etch) is an eight-channel indicator layout with idealized LEDs and series resistors. Nine header terminals fan out to the channels and common return. The viewer overlays the front legend in Both and Front and the underside artwork in Back. Toggle it with `S` or select a stroke to see its source statement.

```text
label F 15 27 0 0.38 0.22 BEACON
silk F 0.18 8.5 30 12 30 13.5 28.5 15 30
```

`label FACE X Y ANGLE STEP WIDTH TEXT` centers a string with a grid height of six steps and a four-step glyph width. Choose widths from 0.12 mm through one grid step. The built-in font accepts up to 64 uppercase letters, digits, spaces and `+ - _ / . : > < =`. Whitespace between words collapses. Angle is clockwise as seen on that face in 90 degree increments. Centers always use front coordinates. Etch reverses the rear lettering in board space for printing. `silk FACE WIDTH X Y X Y ...` draws an axis or 45-degree polyline directly in front coordinates.

Up to 128 statements and 4096 strokes. The edge margin applies. The board gap separates distinct statements, exposed pads and hardware circles. Strokes within one statement may touch. Check readability, body occlusion and your fabricator’s minimum widths before use. Ink does not add copper. KiCad receives board lines. `kicad adopt` requires those lines to agree with the source. When either face has ink, `fab job`, `fab pack` and `fab audit` include **both** `F.SilkS` and `B.SilkS`. Add both to the KiCad export list in the audit example.

## Review a layout

```sh
build/etch check examples/bridge.etch --rules-only
build/etch list islands examples/bridge.etch
build/etch check examples/bridge.etch
```

`check --rules-only` checks edge clearance to the rectangular outline, drill diameter, radial annular ring, width, shorts and minimum spacing. GAP applies between different nets on a common layer and between any two drill edges. An exact minimum passes. `check` alone also requires at least one net, two named pads per net, a single connected island per net, connected track ends and a single-layer connection on each face of every via. `list islands` prints each physically connected same-net group.

Connectivity uses positive overlap of copper shapes on a shared face. Through connections act as solid disks. The model omits material removed from holes, solder mask, tolerances, three-dimensional part shapes and electrical behavior. These are layout studies for low-voltage hobby use. No example has been verified on hardware.

The tests compare clearances with exact fractions and with sampled outlines. Etch returns 0 on success, 1 for findings, 2 for invalid input or exceeded budgets, 3 for file errors.

[Back to Etch](../README.md)
