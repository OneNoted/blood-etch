# KiCad and fabrication

Run from the repository root. Use Etch source as the design record. See [visual review and revision](studio.md) to compare layouts.

## Move a layout to KiCad

```sh
mise run run -- pins examples/detour.etch
mise run run -- parts examples/detour.etch
mise run run -- check examples/detour.etch examples/detour.wires
mise run run -- kicad examples/detour.etch detour.kicad_pcb checked
mise run run -- project examples/detour.etch detour.kicad_pro
```

Detour crosses two signals using a pair of vias. The [wiring schedule](../examples/detour.wires) lists one net and its two or more pins per line. Supply this optional independent file to `check` to flag wrong, missing or extra assignments. Keep a single occurrence of each net and pin. The table from `pins` gives absolute and local positions in millimeters, `parts` gives pad bounds. A placement supplies the anchor for reusable parts. For loose pads the first declared pad per reference anchors the footprint.

`kicad` defaults to `draft` for work in progress. `checked` requires a passing Etch check on the layout alone. Both modes write an editable [KiCad board](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/) with embedded [footprints](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/), 1.6 mm nominal thickness and reference text on F.Fab. Use the same stem for the companion project to load the design rules. Schematic, manufacturing stackup and 3D models are outside this exchange.

With optional KiCad CLI 10.0.9 on PATH, run `mise run interop`. The suite uses temporary configuration directories, checks both exported boards with KiCad DRC, compares physical statistics and IPC-D-356 probe data, then verifies rejection cases. Open and inspect exports before relying on them.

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

## Inspect plot and drill files

```sh
mise run run -- gerber examples/fab/testpoint.gbr
mise run run -- gerber examples/fab/testpoint.gbr objects
mise run run -- drill examples/fab/testpoint.drl objects
mise run run -- expect examples/fab/testpoint.etch F.Cu objects
mise run run -- compare examples/fab/testpoint.etch F.Cu examples/fab/testpoint.gbr
mise run fabrication
```

Inventories give tool shape, sizes and usage. `objects` reports source lines and native file coordinates in millimeters, retaining nanometer precision. KiCad in its default absolute plot mode uses the negative of Etch Y. These readers do not execute commands from input files.

* The [Gerber](https://www.ucamco.com/en/gerber/downloads) reader handles KiCad-style absolute metric 4.5 or 4.6 leading-zero suppression, dark linear draws with circular apertures, C/R/O flashes and selected X2 attributes. It reports file polarity. Macros, aperture holes, clear exposures, arcs, regions and transforms are unsupported.
* The Excellon profile requires M48, METRIC, decimal tool sizes and XY fields, G90, G05 and M30. Drill routes, slots, inch units and suppressed decimal points are unsupported.
* Use printable ASCII, at most 512 KiB per file, 4096 bytes per command or drill line, 32,768 commands or lines, 512 tools and 8192 objects. These readers cover a restricted exchange profile and do not certify files. `mise run run -- expect examples/fab/testpoint.etch F.Cu objects
mise run run -- compare examples/fab/testpoint.etch F.Cu examples/fab/testpoint.gbr
mise run fabrication` compares both KiCad plot precisions and combined and separate drills.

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

`expect BOARD LAYER [tools|objects]` lists the source projection. Supported layers are `F.Cu`, `B.Cu`, `F.Mask`, `B.Mask`, `F.Paste`, `B.Paste`, `F.SilkS`, `B.SilkS`, `Edge.Cuts` and `drill`.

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

[Back to Etch](../README.md)
