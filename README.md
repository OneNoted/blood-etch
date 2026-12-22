# Etch

A printed circuit board workshop in Blood. Describe two-layer layouts in a text file and inspect the copper from either face.

## Build

Install [mise](https://mise.jdx.dev/) and review [mise.toml](mise.toml). Mise builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter once and shares it between projects.

```sh
mise trust
mise install
mise run test
mise run run -- --help
```

Use `mise run run -- help routing` for a topic, `mise run run -- help path` for one command or `mise run run -- help all` for the full list.

## Build a keypad

```sh
mise run run -- matrix examples/relay.matrix relay.etch
mise run run -- matrix-wires examples/relay.matrix relay.wires
mise run run -- keymap relay.etch examples/relay.matrix
mise run run -- overlay relay.etch examples/relay.matrix front.svg
mise run run -- viewer relay.etch relay.html relay.wires
mise run run -- fixture relay.etch examples/relay.jig relay.wires
```

Write `matrix NAME plain|isolated PITCH_X PITCH_Y` and two to six `row` lines of two to six keys each. Use unique labels of one to four uppercase letters or digits and `-` for an absent position. Every row and column needs a key. Pitches are 16 to 25 mm. See [Relay](examples/relay.matrix) and [Compass](examples/compass.matrix).

A key at row 2 column 3 uses SW23, with terminals 2 and 4 tied to column C3 on J2.3. In plain mode terminals 1 and 3 go to R2 on J1.2. In isolated mode they go to D23.A and the cathode D23.K goes to R2. The silkscreen bar marks the cathode. Both headers are on 2.54 mm centers. These low-voltage examples assume ideal normally open contacts. Check the switch contact pairs, package dimensions, diode behavior and electronics independently.

Keymap and overlay verify board name and recipe pin assignments, using actual front placement anchors with the supplied recipe labels. Keep the correct revision. Changed labels alone cannot be detected from wiring. The 12 mm circles are paper guides. Print at 100% and check the scale. Run `mise run keypads` for KiCad, rsvg-convert and Poppler checks.

## Exercise the matrix

Build `relay.etch` as above. All scan commands verify the board against its recipe.

```sh
mise run run -- scan relay.etch examples/relay.matrix 7 4 5
mise run run -- ghosts relay.etch examples/relay.matrix
mise run run -- vectors relay.etch examples/relay.matrix
mise run run -- inject relay.etch examples/relay.matrix reverse 4 7 4 5
mise run run -- diagnose relay.etch examples/relay.matrix examples/relay.samples
```

Assume one low row at a time, other row pins floating, columns with pull-ups, ideal contacts and ideal diodes. A 1 means sensed low. `ghosts` lists minimum three-contact return paths including empty intersections. `inject` takes a fault and target before the chord. Use `open KEY`, `stuck KEY`, `reverse KEY`, `bypass KEY`, `row R1` or `column C1`. Only isolated layouts support diode faults. The last two commands deliberately exit 1. The synthetic scans identify a reversed diode at key 4.

For `diagnose`, start a log with `samples NAME`. Write `read 1100/0100/0000/0000 7 4 5` for rows from top to bottom, columns left to right, then all pressed key labels. Omit labels for idle. Up to 512 distinct chords. Keep holes in the bit strings. `vectors` suggests idle, solo and return checks with ideal readings. A dash in that table stands for idle. Labels and bit polarity must match the current specimen.

Diagnosis exits 0 only for a unique healthy match in this model. An ambiguous set gives a next chord when available. It minimizes the worst remaining group among the planned vectors. Analog thresholds, timing, bounce, wiring mistakes and multiple faults can invalidate these predictions. Run `mise run scans` to compare native diagnosis and the WebAssembly scan kernel to graph walks.

## Read raw matrix frames

```sh
mise run run -- matrix examples/pocket.matrix pocket.etch
mise run run -- decode pocket.etch examples/pocket.matrix 110/110
mise run run -- filter pocket.etch examples/pocket.matrix examples/pocket.capture
mise run decoder -- pocket.etch examples/pocket.matrix 5 7 pocket.mjs
```

The first reading uniquely identifies UP, LT and DN despite a low at an empty position. The synthetic capture includes ambiguity and a gap, so `filter` returns 1. See [key decoding and timed replay](docs/decoder.md) for exact counts, event semantics and live WebAssembly integration.

## Trace a key chord offline

```sh
mise run lab -- relay.etch examples/relay.matrix lab.html
mise run run -- explain relay.etch examples/relay.matrix --fault reverse 4 7 4 5
```

Open `lab.html` locally. Tap 7, 4 and 5, select `reverse 4` and choose the R1 C2 reading. Inspect the conducting path to the extra 8. The diagram highlights entire nets including branches. It follows the low signal from row to column, opposite conventional current. Keycaps cover the actual switch centers. Toggle with Enter or Space and use Release all to clear.

Capture one simulated sample or the full set of diagnostic vectors. Each scenario keeps its own samples in memory until you close or reload the page. Download `Relay-simulation.samples` to use with `diagnose`. The exporter requires trusted `lab/` files and a fresh WebAssembly build. The mise task builds it. Run `mise run lab-test` with Chromium for an offline browser check.

## Move parts offline

```sh
mise run studio -- examples/beacon.etch studio.html examples/beacon.wires
```

Open `studio.html` locally in a WebAssembly-capable browser. The command builds the [placement module](docs/kernel.md) and embeds it, the editor and the scene in the document. Use templates and compiled modules from a trusted checkout. To see the same layout without editing, use `viewer`.

Drag a placed part, or choose it from the list, type its position and press **Set placement**. Coordinates always use the front frame. In Back view the horizontal axis is mirrored. Arrows nudge by one snap step, Shift multiplies it by ten, `R` turns clockwise and `B` changes side. `F` fits the board. Drag the background to pan. Undo retains up to 100 changes. Inline pads and mounts stay fixed.

Net span sums the width and height of each net’s pad-center bounds. This is a placement estimate. When a pad changes, its old routes disappear and dashed guides suggest connections. The live checks cover pad spacing, drill webs, courtyards, mounting clearance and silk at pads. They stop after 1,000,000 sweep visits or 50,000 nearby pairs and show up to 64 conflicts. Always validate the saved plan with `edit`.

Select **Review plan**. Enable rerouting to require complete connectivity. Download `Beacon.edit` into your working directory before closing the page. Changes live in memory only.

```sh
mise run run -- edit examples/beacon.etch Beacon.edit - examples/beacon.wires
mise run run -- edit examples/beacon.etch Beacon.edit revised.etch examples/beacon.wires
```

Run `mise run live` for WebAssembly geometry comparisons, `mise run planning` for native agreement and `mise run studio-test` for desktop and mobile browser checks. These optional tasks use Node 26 on PATH. The last also needs Chromium.

## Review a board offline

```sh
mise run run -- viewer examples/keys.etch keys.html examples/keys.wires
mise run run -- viewer examples/loom.etch loom.html
mise run run -- scene examples/keys.etch keys.json examples/keys.wires
```

Run from the project root so Etch can read the bundled `viewer/` templates. Open either HTML file directly in a modern browser. It contains all styles, behavior and geometry. No server is needed. The output includes original layout statements for copper and any supplied wiring schedule.

Select a pin to inspect its net, source line and connected copper. Search by pin or switch to Parts and try `SW1`, then Center part. In Checks select a finding to highlight affected features when available. Loom starts with eight missing connections. The dotted lines show routing suggestions. The optional schedule checks the actual named pads against an independent pinout. The viewer can export designs with violations. Use `check` to enforce a pass.

Drag to pan and use the wheel or `+` and `-` to zoom. `F` fits the board. `1`, `2` and `3` show both layers, front and mirrored back. `A` and `P` toggle airwires and parts. Press `M` and pick two points to measure. Pads and vias snap to center unless Alt is held. Escape leaves measure mode or clears selection. Dimensions and cursor positions always use front coordinates. Free picks are approximate. Labels are positioned clear of their own pads where space permits, and may overlap neighboring parts.

The `scene` command exports the same data as JSON. Coordinates are integer microns with the top-left origin. Net, copper and island indices start at zero. `routing` and `classes` follow `nets` order. `islands` partitions `copper` by connectivity, and airwire endpoints and finding feature lists refer to copper indices. Source line numbers start at one. Only the first 64 findings have details. `mise run viewer` exercises HTML and JSON exports in a temporary Chromium profile with Node 26 and Chromium on PATH.

## Revise an assembly

```sh
mise run run -- edit examples/beacon.etch examples/underside.edit - examples/beacon.wires
mise run run -- edit examples/beacon.etch examples/underside.edit underside.etch examples/beacon.wires
mise run run -- viewer underside.etch underside.html examples/beacon.wires
```

Omit the output or use `-` for a preview. Both modes run the entire plan and report changes to length and via count. [Underside](examples/underside.edit) moves one resistor to the back, repairs two nets and checks the result.

```text
revise Beacon 92 44
expect R4 Chip 1k F 42 16 90 LED4 IN4
move R4 B 43.5 10 270
connect 0.3 0.5 best
```

- Start with `revise NAME WIDTH HEIGHT` matching the board. An optional `expect` checks the rest of an original `place` statement token for token, including numbers and pin assignments.
- `move REF F|B X Y ANGLE` sets a new absolute position and orientation in the original front coordinates. `value REF VALUE` revises the BOM value. Use each at most once per placed part. Inline pads, mounts and silk stay fixed.
- Etch clears all routing on nets whose pad centers, faces or dimensions change. `rip NET ...` clears additional nets. The standalone `rip BOARD OUT.etch NET ...` only parses and removes routes. It can start a repair on a board with rule violations.
- Without `connect` the draft must pass `rules` and any supplied pin schedule. See [Stagger](examples/stagger.edit) for a draft you can finish with `weave`. The optional final `connect WIDTH PITCH [ORDER]` repairs **all** open pairs with the batch router and requires a full check. The default order is `nets`.
- The summary marks removed routing as `clear`, rebuilt routing as `reset` and newly extended nets as `extend`. Deltas round after subtraction. Lengths exclude via barrels.

Write up to 2,048 lines with 4,096 bytes per line. All changes are evaluated together. Recheck labels and component selection after moving parts. `mise run revisions` verifies the two plans and partial row removal with KiCad CLI.

## Compare two revisions

```sh
mise run run -- edit examples/beacon.etch examples/underside.edit revised.etch examples/beacon.wires
mise run run -- changes examples/beacon.etch revised.etch examples/beacon.wires
mise run run -- redline examples/beacon.etch revised.etch F.Cu front-change.svg
mise run run -- redline examples/beacon.etch revised.etch B.Cu back-change.svg back
```

`changes BASE REVISION [PINOUT.wires]` validates both designs and lists changed settings, mounts, placements, pad details and plot counts. The example returns 1 for three changed fields and seven affected layers. An unchecked design also returns 1 with its violations. The count includes all changed fields, with details for the first 64. Use `redline BASE REVISION LAYER OUT.svg [front|back]` for one fabrication layer. Red marks removals on the left. Green marks additions on the right. Gray marks match. Select a face independently of the layer. The back view mirrors both boards around the same full span.

The review compares the realized design. It ignores unused definitions, document order and source-only edits. Plot operations match by coordinates, tool geometry and relevant attributes. A split track and a single equivalent stroke differ. Tooltips show the source line and metric plot coordinates with Y increasing upward. Mask marks show openings. Print without scaling and check the gauge. `mise run review` compares counts across ten KiCad layers and renders each proof with rsvg-convert and Poppler.

## Plan bare-board contacts

```sh
mise run run -- access examples/lantern.etch F 0.2 0.05
mise run run -- fixture examples/lantern.etch examples/lantern.jig examples/lantern.wires
mise run run -- jigmap examples/lantern.etch examples/lantern.jig B back.svg examples/lantern.wires
```

`access BOARD F|B TIP ERROR` shows candidate centers on exposed named pads. TIP is the circular contact diameter and ERROR a radial registration allowance. The full disk of diameter `TIP + 2 × ERROR` must stay on the mask opening and off every bore. Exact tangency passes. Etch tries a surface center and distinct cardinal offsets at the allowable extent. On a plated ring it tries four directions at the midpoint of the allowable integer-micron radius interval, rounded down. Vias and traces have no probe openings.

A jig file starts with `fixture NAME F|B|both TIP ERROR PITCH`. The name must match the layout. PITCH is the nominal minimum center spacing on a single face, at least the registered disk diameter. Optional statements follow.

- `contact REF.PIN F|B C|N|E|S|W` locks a site. Directions use **front coordinates on either face**. North decreases Y.
- `exclude F|B X Y DIAMETER` keeps registered disks outside a circular area on one face.

`fixture` assigns one probe per named pad after a full layout check. Probe IDs follow source pad order from one. Both coordinates are in the front frame. Use `view_x_mm` instead of X for a mirrored underside. `jigmap` prints viewed cross centers and a separate numbered key. Check the 20 mm gauge and disable print scaling. Crosses specify no hole size.

The search covers discrete sites only. It stops at 128 pads, 64 exclusions, 4,096 branches or one million bore or pitch comparisons. No solution means the given menu could not meet these constraints. An exhausted budget is inconclusive. The model omits components, moving mechanics, individual spring tolerances, material and contact behavior. The optional `mise run fixtures` uses KiCad CLI, rsvg-convert and Poppler.

## Record bare-board observations

```sh
mise run run -- sequence examples/lantern.etch examples/lantern.jig examples/lantern.wires
mise run run -- bench examples/lantern.etch examples/lantern.jig bench.html examples/lantern.wires
mise run run -- pending examples/lantern.etch examples/lantern.jig examples/lantern.readings
mise run run -- grade examples/lantern.etch examples/lantern.jig examples/lantern.readings
```

Open `bench.html` locally. Record observed states using J and A, move with the arrow keys, clear mistakes, save and resume the downloaded sheet. Bench requires the trusted `bench/` assets when exporting. It hides expected outcomes and only resumes files using its scheduled pairs. Save before closing and check the download. There is no automatic storage or instrument interface.

For hand-written logs, begin with `observe NAME` and enter one `join REF.PIN REF.PIN` or `apart REF.PIN REF.PIN` per observed pair. Use consistent binary criteria on an unpowered, unpopulated board and keep each board revision, fixture and specimen separate. Files check board name and pad identifiers only. Probe numbers follow the current fixture.

The supplied synthetic log is intentionally incomplete. Expect exit 1 with 112 unresolved pairs. `grade` accepts alternative pairs, propagates joins and tests separation between connected groups. It returns 0 only for a complete match, 1 for a mismatch or incomplete observations and 2 for invalid logs, including inconsistent evidence. Mismatches count terminal pairs, including inferred pairs. `pending` plans a minimum completion assuming all remaining tests agree with the design. Both `pending` and `sequence` include expected outcomes. Keep those distinct from readings.

Run `mise run evidence` for an independent graph check and `mise run bench` for a Chromium download and resume test.

## Letter an indicator board

```sh
mise run run -- check examples/beacon.etch examples/beacon.wires
mise run run -- viewer examples/beacon.etch beacon.html examples/beacon.wires
mise run run -- legend examples/beacon.etch rear.svg back
mise run run -- pack examples/beacon.etch beacon.zip examples/beacon.wires
```

[Beacon](examples/beacon.etch) is an eight-channel indicator layout with idealized LEDs and series resistors. Nine header terminals fan out to the channels and common return. The viewer overlays the front legend in Both and Front and the underside artwork in Back. Toggle it with `S` or select a stroke to see its source statement.

```text
label F 15 27 0 0.38 0.22 BEACON
silk F 0.18 8.5 30 12 30 13.5 28.5 15 30
```

`label FACE X Y ANGLE STEP WIDTH TEXT` centers a string with a grid height of six steps and a four-step glyph width. Choose widths from 0.12 mm through one grid step. The built-in font accepts up to 64 uppercase letters, digits, spaces and `+ - _ / . : > < =`. Whitespace between words collapses. Angle is clockwise as seen on that face in 90 degree increments. Centers always use front coordinates. Etch reverses the rear lettering in board space for printing. `silk FACE WIDTH X Y X Y ...` draws an axis or 45-degree polyline directly in front coordinates.

Up to 128 statements and 4096 strokes. The edge margin applies. The board gap separates distinct statements, exposed pads and hardware circles. Strokes within one statement may touch. Check readability, body occlusion and your fabricator’s minimum widths before use. Ink does not add copper. KiCad receives board lines. `adopt` requires those lines to agree with the source. When either face has ink, `job`, `pack` and `audit` include **both** `F.SilkS` and `B.SilkS`. Add both to the KiCad export list in the audit example.

## Fit a switch panel

```sh
mise run run -- check examples/tally.etch examples/tally.wires
mise run run -- mounts examples/tally.etch
mise run run -- viewer examples/tally.etch tally.html examples/tally.wires
mise run run -- template examples/tally.etch mounting.svg front
```

[Tally](examples/tally.etch) is a four-contact panel with a common return. The example uses idealized two-pin contacts on 6 mm centers. Check actual component dimensions before use. `mount H1 3 3 2.2 5` places an unplated hole at (3, 3) with a 2.2 mm drill and 5 mm diameter reserved for hardware on **both** faces. Mount references share the component namespace. Up to 64 are allowed. The hole uses the minimum drill, web and edge rules. The hardware circle must stay on the board, clear courtyards and avoid other hardware. Etch excludes copper to the larger of that circle and the hole plus a radial clearance equal to the larger of the gap and edge minimums. A* routing observes that exclusion.

The mounting template requires physical checks to pass. Select `front` or `back` and print at 100%. Verify the 20 mm scale bar. The table measures from the displayed top left, so back X equals board width minus front X. Larger boards may need oversize media. Check reference text on crowded layouts. The viewer keeps front coordinates in all views and snaps distance measurements to mounting centers.

KiCad exports holes without pins, nets, BOM lines or placement entries. Drill files distinguish plated and non-plated tools. Hardware circles are fabrication graphics. Recheck hardware clearances after any changes in KiCad. `mise run mechanics` uses KiCad CLI, rsvg-convert, pdfinfo and pdftotext to verify the example and one deliberate collision.

## Try the signal crossover

```sh
mise run run -- info examples/bridge.etch
mise run run -- nets examples/bridge.etch
mise run run -- svg examples/bridge.etch bridge.svg
mise run run -- svg examples/bridge.etch underside.svg back
```

Open the SVG in a browser and zoom in. Salmon lines run on the front, cyan lines on the back. Gold rings show through connections. Hover for names and sizes. The default `both` view looks through from the front. Use `front` to hide the back or `back` to see only the underside reflected left to right. Dots are 1 mm apart. Output files must be new.

## Write a layout

Coordinates in millimeters start at the top left of the front face and increase right and down on **both** layers. Write up to three decimal places, including a leading zero for values below one. Use spaces or tabs between fields. See [Bridge](examples/bridge.etch) for a complete file.

```text
board NAME WIDTH HEIGHT
rules GAP EDGE TRACK DRILL RING
net NAME
pad REF.PIN NET X Y DIAMETER DRILL
via NET X Y DIAMETER DRILL
track NET F|B WIDTH X Y X Y ...
```

Begin with one rectangular board. Optionally state minimum copper separation, edge clearance, track width, hole diameter and radial annular ring before the first copper. Defaults are `0.2 0.5 0.2 0.3 0.15`. Declare each case-sensitive net before use. Names, references and pin numbers allow ASCII letters, digits, `+`, `-` and `_` up to 40 characters. A through pad has a unique pin name. A via has no pin. Each joins front to back. Track points form a continuous polyline with round ends. Every step must be horizontal, vertical or diagonal at 45 degrees.

## Set clearance and routing rules by net

```text
net GND
net VIN
class Supply 0.4 0.5 GND VIN
router Supply 0.9 0.4 10
```

Write `class NAME GAP TRACK NET ...` after `rules` and the named nets, before copper. The two minima must meet or exceed the board defaults. Assign each net once at most. Up to 64 names are allowed, distinct ignoring case and excluding `Default`. Spell class references exactly. The larger gap of two nets applies to their copper on a shared face. Land sizes, edge clearance and drill webs retain board limits. These are geometric choices. They give no current rating.

The optional `router CLASS VIA DRILL COST` replaces the board router policy for the class. This controls newly routed vias only. `weave` increases each requested width where needed. `path` requires the requested width to meet the net minimum.

```sh
mise run run -- classes examples/beacon.etch
mise run run -- margins examples/beacon.etch 0.4
mise run run -- kicad examples/beacon.etch beacon.kicad_pcb checked
mise run run -- project examples/beacon.etch beacon.kicad_pro
mise run run -- ruledeck examples/beacon.etch beacon.kicad_dru
```

`margins BOARD WINDOW` reports the narrowest track and the least clearance slack per net in millimeters, with source lines. Only pairs separated by at most their required gap plus WINDOW compete. Contacts take precedence. Dashes mark missing data. Measurements round down to microns and ties prefer earlier lines. This report is informational. Use `check` to enforce limits.

Search a class name under Nets in the viewer or inspect `classes` in scene JSON. For KiCad keep all three exports together. The project carries clearance assignments and preferred sizes, and the [custom rules](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html) enforce class track minima. `mise run classes` checks assignments, routing and failing examples in KiCad CLI and compares margin measurements with Python.

## Reuse a footprint

[Axis](examples/axis.etch) uses a four-way header on opposite faces.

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
mise run run -- bom examples/axis.etch
mise run run -- bodies examples/axis.etch
mise run run -- assembly examples/axis.etch axis.svg back
mise run placements
```

A declared body enables a courtyard around the union of body and pad bounds with the requested margin. Etch checks containment and same-face courtyard overlap. Parts with no body skip these tests. The assembly guide shows the selected face, all visible plated holes, a red ring at each first declared pin and dotted courtyards. The optional KiCad test exercises all eight mounting transforms. Use `bom` for quantities by pattern and value. Tables are tab-separated text. Import reference fields as plain text in spreadsheet software.

## Mix surface and through parts

[Lantern](examples/lantern.etch) is a three-channel indicator layout. It uses two front and one rear resistor and lamp pairs. A shared return crosses to the front through two vias.

```text
footprint Lamp
body -1.1 -0.7 1.1 0.7 0.35
land K -1 0 1 1.5 rect 0.05
land A 1 0 1 1.5 oval 0.05
end
```

`land PIN X Y WIDTH HEIGHT rect|oval [INSET|off]` creates a single-face terminal. Dimensions follow the local footprint axes. The minimum track width also applies to the smaller land dimension. The optional paste inset reduces the opening on each edge. Omit it for full size or use `off` to keep copper and mask without paste. Through holes and surface lands may share a pattern.

```sh
mise run run -- check examples/lantern.etch examples/lantern.wires
mise run run -- positions examples/lantern.etch parts.csv
mise run run -- paste examples/lantern.etch paste.svg back
mise run surface
```

`positions` uses the placement anchor, upward positive Y, counterclockwise angles and millimeters to match KiCad position files. The default `smd` subset excludes every component with a drilled pad. Append `all` to include those. Verify origins and rotations against your equipment. `paste` shows black apertures, viewed from the requested mounting side. The underside proof is mirrored. Use production tools for stencil preparation.

The optional `surface` task compares both CSV selections to KiCad, checks counts and DRC and compares aperture sizes, positions and forms with KiCad paste Gerbers.

## Route named pins

[Keys](examples/keys.etch) is a nine-button scan matrix with three front rows, three rear columns and headers for an external controller. Both pins on each side of a switch are explicitly joined. This study assumes a normally open switch connecting the two sides. There are no isolation diodes. Multiple simultaneous presses can give ambiguous readings.

```text
node NAME NET F|B X Y
stitch NAME NET X Y DIAMETER DRILL
route F|B WIDTH REF.PIN ... END
length NET MAX
skew NET NET MAX
```

`node` defines a location on a face. `stitch` creates a through via. Refer to either as `@NAME`. Routes start and end on a pin or named point and inherit the starting net. Intermediate points can also be `X,Y` pairs. Direct legs follow axes or 45 degree diagonals. Insert `xy`, `yx`, `diag` or `axis` before a point to approach it by horizontal first, vertical first, diagonal first or diagonal last. For example, `route B 0.35 J2.2 diag SW2.2 SW2.4`.

```sh
mise run run -- check examples/keys.etch examples/keys.wires
mise run run -- lengths examples/keys.etch
mise run run -- airwires examples/keys.etch
mise run run -- svg examples/keys.etch keys.svg ratsnest
mise run routing
```

Remove a route in a working copy to see missing connections. The ratsnest links disconnected pin groups by minimum total straight-line distance between pin centers. Pink lines or rings indicate required face changes. Obstacles and copper groups without named pins do not participate. At most 262,144 inter-island pin pairs may be considered. The optional KiCad test compares the plan with independent spanning trees.

`length` caps the total planar centerline length of a net. `skew` caps the absolute difference between two totals. `check` compares exact sums before rounding to 0.001 mm for display. Totals include all branches and repeated segments, excluding pad interiors beyond trace endpoints and vertical via barrels. They do not measure delay.

## Find a path

[Slalom](examples/slalom.etch) deliberately leaves its signal open. Find a path around three barriers, preview the track statements, then save them with a copy of the input.

```sh
mise run run -- path examples/slalom.etch F 0.3 0.5 J1.1 J2.1
mise run run -- path examples/slalom.etch F 0.3 0.5 J1.1 J2.1 routed.etch
mise run run -- check routed.etch examples/slalom.wires
mise run run -- svg routed.etch route.svg front
mise run paths
```

`path BOARD F|B|both WIDTH PITCH FROM TO [OUT.etch]` requires separate pins on the same net and selected face. The input must pass `rules`. A* searches a bounded grid augmented with exact terminal rows, columns and board edge limits. Diagonals require equal spans in both axes. Grid costs use 1000 per axial micrometer and 1414 per micrometer of diagonal projection. All steps check the complete swept width against other nets. Etch reparses the revised text and verifies placement, clearance and connectivity of the chosen pair before writing. Run `check` separately for remaining routes and budgets.

The grid allows 65,536 points with up to 2048 regular pitch intervals on either axis. One path allows 131,072 tile entries, 32,768 vertex expansions, 1,500,000 candidate probes, 100,000 exact tests and 512 compacted segments. A finer pitch can reveal narrow passages but uses more memory. No path on one grid says nothing about routability at other pitches. `mise run paths` uses Python Dijkstra and KiCad CLI to check solutions independently.

## Switch faces and finish a board

[Loom](examples/loom.etch) is a pair-swapping adapter with one row of contact lands per face. It starts with eight missing links. To connect them all, try the following commands.

```sh
mise run run -- airwires examples/loom.etch
mise run run -- weave examples/loom.etch 0.3 0.5 woven.etch best
mise run run -- check woven.etch examples/loom.wires
mise run run -- svg woven.etch loom.svg
mise run weaving
```

`path` accepts `both` to permit vias. Use `router DIAMETER DRILL COST` once after any `rules` and before copper. The last field is the equivalent distance in millimeters for each layer change. Defaults are 0.8, 0.4 and 8. The first two increase as needed for board minima. New vias keep clear of all existing pads and vias, including those on the same net. Through terminals can start or end on either layer.

`weave BOARD WIDTH PITCH OUT.etch [nets|reverse|short|long|best]` attempts a minimum tree of links in declaration order by net, reversed order, or by increasing or decreasing span. `best` compares distinct orders, preferring the lowest sum of grid and via costs, then fewer vias and segments. Each order has a 128-link, 150,000-expansion, 4,000,000-probe and 300,000-exact-test limit. Single-path limits apply within each order. The router is greedy. It keeps existing signals and successful earlier routes fixed, so an order can fail on a routable design. No output is created unless the final source passes `check`. Verify independent wiring schedules separately.

`mise run weaving` compares two-face paths against an independent solver and checks automatically routed Loom and Keys exports with KiCad CLI.

## Review a layout

```sh
mise run run -- rules examples/bridge.etch
mise run run -- islands examples/bridge.etch
mise run run -- check examples/bridge.etch
mise run oracle
```

`rules` checks edge clearance to the rectangular outline, drill diameter, radial annular ring, width, shorts and minimum spacing. GAP applies between different nets on a common layer and between any two drill edges. An exact minimum passes. `check` also requires at least one net, two named pads per net, a single connected island per net, connected track ends and a single-layer connection on each face of every via. `islands` prints each physically connected same-net group.

Connectivity uses positive overlap of copper shapes on a shared face. Through connections act as solid disks. The model omits material removed from holes, solder mask, tolerances, three-dimensional part shapes and electrical behavior. These are layout studies for low-voltage hobby use. No example has been verified on hardware.

`mise run oracle` uses Python rational geometry to check 11,040 round pairs and 3,800 mixed pairs and exercises SVG parsing and CLI failures. Etch returns 0 on success, 1 for rule violations, 2 for invalid input or exceeded budgets, 3 for file errors.

## Move a layout to KiCad

```sh
mise run run -- pins examples/detour.etch
mise run run -- parts examples/detour.etch
mise run run -- check examples/detour.etch examples/detour.wires
mise run run -- kicad examples/detour.etch detour.kicad_pcb checked
mise run run -- project examples/detour.etch detour.kicad_pro
```

Detour crosses two signals using a pair of vias. The [wiring schedule](examples/detour.wires) lists one net and its two or more pins per line. Supply this optional independent file to `check` to flag wrong, missing or extra assignments. Keep a single occurrence of each net and pin. The table from `pins` gives absolute and local positions in millimeters, `parts` gives pad bounds. A placement supplies the anchor for reusable parts. For loose pads the first declared pad per reference anchors the footprint.

`kicad` defaults to `draft` for work in progress. `checked` requires a passing Etch check on the layout alone. Both modes write an editable [KiCad board](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/) with embedded [footprints](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/), 1.6 mm nominal thickness and reference text on F.Fab. Use the same stem for the companion project to load the design rules. Schematic, manufacturing stackup and 3D models are outside this exchange.

With optional KiCad CLI 10.0.9 on PATH, run `mise run interop`. The suite uses temporary configuration directories, checks both exported boards with KiCad DRC, compares physical statistics and IPC-D-356 probe data, then verifies rejection cases. Open and inspect exports before relying on them.

## Inspect plot and drill files

```sh
mise run run -- gerber examples/fab/testpoint.gbr
mise run run -- gerber examples/fab/testpoint.gbr objects
mise run run -- drill examples/fab/testpoint.drl objects
mise run fabrication
```

Inventories give tool shape, sizes and usage. `objects` reports source lines and native file coordinates in millimeters, retaining nanometer precision. KiCad in its default absolute plot mode uses the negative of Etch Y. These readers do not execute commands from input files.

* The [Gerber](https://www.ucamco.com/en/gerber/downloads) reader handles KiCad-style absolute metric 4.5 or 4.6 leading-zero suppression, dark linear draws with circular apertures, C/R/O flashes and selected X2 attributes. It reports file polarity. Macros, aperture holes, clear exposures, arcs, regions and transforms are unsupported.
* The Excellon profile requires M48, METRIC, decimal tool sizes and XY fields, G90, G05 and M30. Drill routes, slots, inch units and suppressed decimal points are unsupported.
* Use printable ASCII, at most 512 KiB per file, 4096 bytes per command or drill line, 32,768 commands or lines, 512 tools and 8192 objects. These readers cover a restricted exchange profile and do not certify files. `mise run fabrication` compares both KiCad plot precisions and combined and separate drills.

## Bring routes back from KiCad

```sh
mise run run -- kicad examples/axis.etch axis.kicad_pcb checked
mise run run -- project examples/axis.etch axis.kicad_pro
mise run run -- match examples/axis.etch axis.kicad_pcb
mise run run -- traces axis.kicad_pcb
mise run run -- adopt examples/axis.etch axis.kicad_pcb routed.etch examples/axis.wires
```

Edit ordinary tracks or through vias in the exported PCB between export and `match`. Keep the two-layer stack, rectangular outline, pads and placements. `match` checks pin identities, assignments, geometry and mounting holes. `traces` previews routing statements only. `adopt` also verifies the board profile and transfer scope, replaces all old tracks, stitches, vias, nodes and named routes with explicit copper, then checks the result against the Etch rules, constraints and optional pin schedule. A rejected transfer leaves the output uncreated. Open routes therefore fail adoption.

Use Etch exports or KiCad 10 saves of those exports. Etch reads a bounded subset of the [KiCad PCB format](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/), including numbered and directly named nets. The file limit is 512 KiB, with up to 24,576 lists, 65,536 atoms, 32 levels and 4,096 bytes per atom. Use micron coordinates in the original frame and axis or 45-degree segments. Route arcs, zones, groups, locked traces, partial-stack vias and unknown board items prevent transfer. The source retains authority over placements, rules, values, fabrication graphics and hardware. Project settings and metadata do not come back. `adopt` transfers routes only. Use `audit` to compare fabrication geometry independently.

`mise run transfer` exercises six boards through a KiCad save and compares all fifty re-imported production layers with the donor plots. It also checks two edited widths and six incompatible donors. This suite uses `kicad-cli pcb upgrade` on temporary copies only.

## Plot and pack

```sh
mise run run -- job examples/lantern.etch examples/lantern.wires
mise run run -- plot examples/lantern.etch F.Cu lantern.gtl
mise run run -- plot examples/lantern.etch drill lantern.drl
mise run run -- pack examples/lantern.etch lantern.zip examples/lantern.wires
mise run run -- recheck examples/lantern.etch lantern.zip examples/lantern.wires
```

`job` previews all eight or ten checked files, including empty layers. `pack` writes the same set to one new [stored ZIP](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) with a fixed date and `pcb-BOARD` filename stem. The seven or nine [X2 Gerbers](https://www.ucamco.com/en/gerber/downloads) use absolute 4.6 mm coordinates. The combined metric Excellon file distinguishes plated, via and non-plated tools using KiCad-style machine attributes. No separate plating files, manifest, BOM, placement data or source are included. Artwork contains pin, net and component names. Check the recipient's file requirements and inspect the plots before sharing. Empty layers are intentional and may need to be omitted for some workflows.

Etch parses each plot and verifies its object list before writing. `recheck` rebuilds the job and compares bytes, without unpacking or modifying input. Renaming a file inside the archive, changing timestamps or recompressing it breaks the comparison. A match only confirms the same fabrication bytes. Source changes that do not alter the files can pass. Use `audit` to compare an unpacked job by geometry and attributes. `mise run pack` verifies ZIP fields, repeatability, rejection of changes and agreement with independent KiCad plots for Lantern, Tally, Keys and Beacon.

## Audit a KiCad job

Run `mise run run -- compare examples/fab/testpoint.etch F.Cu examples/fab/testpoint.gbr` for a standalone comparison. `expect BOARD LAYER [tools|objects]` lists the source projection. Supported layers are `F.Cu`, `B.Cu`, `F.Mask`, `B.Mask`, `F.Paste`, `B.Paste`, `F.SilkS`, `B.SilkS`, `Edge.Cuts` and `drill`.

For a complete check, start in the repository root with a fresh output directory and KiCad CLI on PATH. The CLI writes to the selected directory, so choose an unused job name.

```sh
mkdir lantern-job
mise run run -- kicad examples/lantern.etch lantern-job/lantern.kicad_pcb checked
mise run run -- project examples/lantern.etch lantern-job/lantern.kicad_pro
kicad-cli pcb export gerbers --layers F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,Edge.Cuts -o lantern-job lantern-job/lantern.kicad_pcb
kicad-cli pcb export drill -o lantern-job lantern-job/lantern.kicad_pcb
mise run run -- audit examples/lantern.etch lantern-job/lantern examples/lantern.wires
```

Keep the default absolute origin, X2 and net attributes, Protel extensions and combined decimal metric drill output. The stem is the path through the common basename. All eight files in this example must match, even if a layer is empty. The comparison counts exact drawing operations and relevant attributes while ignoring record order, tool numbers and stroke direction. Splitting one stroke or dropping attributes changes the result. Unused tools and unrelated files, including job manifests, are outside this check. `mise run audit` exercises the real export flow with three layouts and six simultaneous discrepancies.

## Limits

Dimensions up to 500 mm, 512 nets, 256 footprint definitions with up to 128 terminals each, 512 placements, 2048 nodes, 512 length constraints, 4096 copper features including individual track segments, 512 KiB per UTF-8 input, 8192 source lines and 4096 bytes per line. Only regular files are accepted. Rule checks stop with an error above 524,288 sweep comparisons or 32,768 nearby pairs. Reports count every failure and show the first 64.

[Release notes](docs/releases)
