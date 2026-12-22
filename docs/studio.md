# Visual review and revision

Run from the repository root. Choose new output names as you go. The revision examples use the eight-channel Beacon layout.

## Review a board offline

```sh
mise run run -- viewer examples/keys.etch keys.html examples/keys.wires
mise run run -- viewer examples/loom.etch loom.html
mise run run -- scene examples/keys.etch keys.json examples/keys.wires
```

Run from the project root so Etch can read the bundled `viewer/` templates. Open either HTML file directly in a modern browser. It contains all styles, behavior and geometry. No server is needed. The output includes original layout statements for copper and any supplied wiring schedule.

Select a pin to inspect its net, source line and connected copper. Search by pin or switch to Parts and try `SW1`, then Center part. In Checks select a finding to highlight affected features when available. Loom starts with eight missing connections. The dotted lines show routing suggestions. The optional schedule checks the actual named pads against an independent pinout. The viewer can export designs with violations. Use `check` to enforce a pass.

Drag to pan and use the wheel or `+` and `-` to zoom. `F` fits the board. `1`, `2` and `3` show both layers, front and mirrored back. `A` and `P` toggle airwires and parts. Press `M` and pick two points to measure. Pads and vias snap to center unless Alt is held. Escape leaves measure mode or clears selection. Dimensions and cursor positions always use front coordinates. Free picks are approximate. Labels are positioned clear of their own pads where space permits, and may overlap neighboring parts.

The `scene` command exports the same data as JSON. Coordinates are integer microns with the top-left origin. Net, copper and island indices start at zero. `routing` and `classes` follow `nets` order. `islands` partitions `copper` by connectivity, and airwire endpoints and finding feature lists refer to copper indices. Source line numbers start at one. Only the first 64 findings have details. `mise run viewer` exercises HTML and JSON exports in a temporary Chromium profile with Node 26 from mise and Chromium on PATH.

## Move parts offline

```sh
mise run studio -- examples/beacon.etch studio.html examples/beacon.wires
```

Open `studio.html` locally in a WebAssembly-capable browser. The command builds the [placement module](kernel.md) and embeds it, the editor and the scene in the document. Use templates and compiled modules from a trusted checkout. To see the same layout without editing, use `viewer`.

Drag a placed part, or choose it from the list, type its position and press **Set placement**. Coordinates always use the front frame. In Back view the horizontal axis is mirrored. Arrows nudge by one snap step, Shift multiplies it by ten, `R` turns clockwise and `B` changes side. `F` fits the board. Drag the background to pan. Undo retains up to 100 changes. Inline pads and mounts stay fixed.

Net span sums the width and height of each net’s pad-center bounds. This is a placement estimate. When a pad changes, its old routes disappear and dashed guides suggest connections. The live checks cover pad spacing, drill webs, courtyards, mounting clearance and silk at pads. They stop after 1,000,000 sweep visits or 50,000 nearby pairs and show up to 64 conflicts. Always validate the saved plan with `edit`.

Select **Review plan**. Enable rerouting to require complete connectivity. Download `Beacon.edit` into your working directory before closing the page. Changes live in memory only.

```sh
mise run run -- edit examples/beacon.etch Beacon.edit - examples/beacon.wires
mise run run -- edit examples/beacon.etch Beacon.edit planned.etch examples/beacon.wires
```

Run `mise run live` for WebAssembly geometry comparisons, `mise run planning` for native agreement and `mise run studio-test` for desktop and mobile browser checks. These optional tasks use Node 26 from mise. The last also needs Chromium.

## Revise an assembly

```sh
mise run run -- edit examples/beacon.etch examples/underside.edit - examples/beacon.wires
mise run run -- edit examples/beacon.etch examples/underside.edit underside.etch examples/beacon.wires
mise run run -- viewer underside.etch underside.html examples/beacon.wires
```

Omit the output or use `-` for a preview. Both modes run the entire plan and report changes to length and via count. [Underside](../examples/underside.edit) moves one resistor to the back, repairs two nets and checks the result.

```text
revise Beacon 92 44
expect R4 Chip 1k F 42 16 90 LED4 IN4
move R4 B 43.5 10 270
connect 0.3 0.5 best
```

- Start with `revise NAME WIDTH HEIGHT` matching the board. An optional `expect` checks the rest of an original `place` statement token for token, including numbers and pin assignments.
- `move REF F|B X Y ANGLE` sets a new absolute position and orientation in the original front coordinates. `value REF VALUE` revises the BOM value. Use each at most once per placed part. Inline pads, mounts and silk stay fixed.
- Etch clears all routing on nets whose pad centers, faces or dimensions change. `rip NET ...` clears additional nets. The standalone `rip BOARD OUT.etch NET ...` only parses and removes routes. It can start a repair on a board with rule violations.
- Without `connect` the draft must pass `rules` and any supplied pin schedule. See [Stagger](../examples/stagger.edit) for a draft you can finish with `weave`. The optional final `connect WIDTH PITCH [ORDER]` repairs **all** open pairs with the batch router and requires a full check. The default order is `nets`.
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

The review compares the realized design. It ignores unused definitions and reorderings that preserve the result. For loose pads the first pad of a reference sets its origin. Reordering those pins may change `positions` with `all` selected, even when every plot matches. Plot operations match by coordinates, tool geometry and relevant attributes. A split track and a single equivalent stroke differ. Tooltips show the source line and metric plot coordinates with Y increasing upward. Mask marks show openings. Print without scaling and check the gauge. `mise run review` compares counts across ten KiCad layers and renders each proof with rsvg-convert and Poppler.

[Back to Etch](../README.md)
