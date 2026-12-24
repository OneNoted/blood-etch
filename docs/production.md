# KiCad and fabrication

Run from the repository root. Use Etch source as the design record. See [visual review and revision](studio.md) to compare layouts.

## Move a layout to KiCad

```sh
build/etch list pins examples/detour.etch
build/etch list parts examples/detour.etch
build/etch check examples/detour.etch --wires examples/detour.wires
build/etch kicad export examples/detour.etch -o detour.kicad_pcb
build/etch kicad project examples/detour.etch -o detour.kicad_pro
```

Detour crosses two signals using a pair of vias. The [wiring schedule](../examples/detour.wires) lists one net and its two or more pins per line. Supply this optional independent file to `check` to flag wrong, missing or extra assignments. Keep a single occurrence of each net and pin. The table from `list pins` gives absolute and local positions in millimeters, `list parts` gives pad bounds. A placement supplies the anchor for reusable parts. For loose pads the first declared pad per reference anchors the footprint.

`kicad export` requires a passing Etch check on the layout alone. Add `--draft` for work in progress. Both write an editable [KiCad board](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/) with embedded [footprints](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/), 1.6 mm nominal thickness and reference text on F.Fab. Use the same stem for the companion project to load the design rules. Schematic, manufacturing stackup and 3D models are outside this exchange.

With KiCad CLI on PATH, `mise run oracle` checks the exported examples with KiCad DRC, compares the position, size and net of every pad and via with its IPC-D-356 netlist, then verifies rejection cases. It uses temporary configuration directories. Open and inspect exports before relying on them.

## Bring routes back from KiCad

```sh
build/etch kicad export examples/axis.etch -o axis.kicad_pcb
build/etch kicad project examples/axis.etch -o axis.kicad_pro
build/etch kicad match examples/axis.etch axis.kicad_pcb
build/etch kicad tracks axis.kicad_pcb
build/etch kicad adopt examples/axis.etch axis.kicad_pcb --wires examples/axis.wires -o routed.etch
```

Edit ordinary tracks or through vias in the exported PCB between `kicad export` and `kicad match`. Keep the two-layer stack, rectangular outline, pads and placements. `kicad match` checks pin identities, assignments, geometry and mounting holes. `kicad tracks` previews routing statements only. `kicad adopt` also verifies the board profile and transfer scope, replaces all old tracks, stitches, vias, nodes and named routes with explicit copper, then checks the result against the Etch rules, constraints and optional pin schedule. A rejected transfer leaves the output uncreated. Open routes therefore fail adoption.

Use Etch exports or KiCad 10 saves of those exports. Etch reads a bounded subset of the [KiCad PCB format](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/), including numbered and directly named nets. The file limit is 512 KiB, with up to 24,576 lists, 65,536 atoms, 32 levels and 4,096 bytes per atom. Use micron coordinates in the original frame and axis or 45-degree segments. Route arcs, zones, groups, locked traces, partial-stack vias and unknown board items prevent transfer. The source retains authority over placements, rules, values, fabrication graphics and hardware. Project settings and metadata do not come back. `kicad adopt` transfers routes only. Use `fab audit` to compare fabrication geometry independently.

`mise run oracle` sends every example through a KiCad save and back and compares the result with the source. It also checks two edited widths and six incompatible donors. It uses `kicad-cli pcb upgrade` on temporary copies only.

## Inspect plot and drill files

```sh
build/etch fab inspect examples/fab/testpoint.gbr
build/etch fab inspect examples/fab/testpoint.gbr --objects
build/etch fab inspect examples/fab/testpoint.drl --objects
build/etch fab expect examples/fab/testpoint.etch F.Cu --objects
build/etch fab compare examples/fab/testpoint.etch F.Cu examples/fab/testpoint.gbr
```

Inventories give tool shape, sizes and usage. `--objects` reports source lines and native file coordinates in millimeters, retaining nanometer precision. KiCad in its default absolute plot mode uses the negative of Etch Y. These readers do not execute commands from input files.

* The [Gerber](https://www.ucamco.com/en/gerber/downloads) reader handles KiCad-style absolute metric 4.5 or 4.6 leading-zero suppression, dark linear draws with circular apertures, C/R/O flashes and selected X2 attributes. It reports file polarity. Macros, aperture holes, clear exposures, arcs, regions and transforms are unsupported.
* The Excellon profile requires M48, METRIC, decimal tool sizes and XY fields, G90, G05 and M30. Drill routes, slots, inch units and suppressed decimal points are unsupported.
* Use printable ASCII, at most 512 KiB per file, 4096 bytes per command or drill line, 32,768 commands or lines, 512 tools and 8192 objects. These readers cover a restricted exchange profile and do not certify files.

## Plot and pack

```sh
build/etch fab job examples/lantern.etch --wires examples/lantern.wires
build/etch fab plot examples/lantern.etch F.Cu -o lantern.gtl
build/etch fab plot examples/lantern.etch drill -o lantern.drl
build/etch fab pack examples/lantern.etch --wires examples/lantern.wires -o lantern.zip
build/etch fab verify examples/lantern.etch lantern.zip --wires examples/lantern.wires
```

`fab job` lists all eight or ten checked files, including empty layers. `fab pack` writes the same set to one new [stored ZIP](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) with a fixed date and `pcb-BOARD` filename stem. The seven or nine [X2 Gerbers](https://www.ucamco.com/en/gerber/downloads) use absolute 4.6 mm coordinates. The combined metric Excellon file distinguishes plated, via and non-plated tools using KiCad-style machine attributes. No separate plating files, manifest, BOM, placement data or source are included. Artwork contains pin, net and component names. Check the recipient's file requirements and inspect the plots before sharing. Empty layers are intentional and may need to be omitted for some workflows.

Etch parses each plot and verifies its object list before writing. `fab verify` rebuilds the job and compares bytes, without unpacking or modifying input. Renaming a file inside the archive, changing timestamps or recompressing it breaks the comparison. A match only confirms the same fabrication bytes. Source changes that do not alter the files can pass. Use `fab audit` to compare an unpacked job by geometry and attributes. `mise run oracle` compares every plot of the examples with the plots of KiCad.

## Audit a KiCad job

`fab expect BOARD LAYER` lists the source projection. Supported layers are `F.Cu`, `B.Cu`, `F.Mask`, `B.Mask`, `F.Paste`, `B.Paste`, `F.SilkS`, `B.SilkS`, `Edge.Cuts` and `drill`.

For a complete check, start in the repository root with a fresh output directory and KiCad CLI on PATH. The CLI writes to the selected directory, so choose an unused job name.

```sh
mkdir lantern-job
build/etch kicad export examples/lantern.etch -o lantern-job/lantern.kicad_pcb
build/etch kicad project examples/lantern.etch -o lantern-job/lantern.kicad_pro
kicad-cli pcb export gerbers --layers F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,Edge.Cuts -o lantern-job lantern-job/lantern.kicad_pcb
kicad-cli pcb export drill -o lantern-job lantern-job/lantern.kicad_pcb
build/etch fab audit examples/lantern.etch lantern-job/lantern --wires examples/lantern.wires
```

Keep the default absolute origin, X2 and net attributes, Protel extensions and combined decimal metric drill output. The stem is the path through the common basename. All eight files in this example must match, even if a layer is empty. The comparison counts exact drawing operations and relevant attributes while ignoring record order, tool numbers and stroke direction. Splitting one stroke or dropping attributes changes the result. Unused tools and unrelated files, including job manifests, are outside this check. `mise run oracle` runs this flow for every example.

[Back to Etch](../README.md)
