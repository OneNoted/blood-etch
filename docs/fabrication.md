# Fabrication files

## Write them

```sh
etch fab job examples/lantern.etch --wires examples/lantern.wires
etch fab pack examples/lantern.etch --wires examples/lantern.wires -o lantern.zip
etch fab verify examples/lantern.etch lantern.zip --wires examples/lantern.wires
```

`fab pack` checks the board and writes one ZIP with seven Gerber files and a drill file, or nine and one if the board has lettering. `fab job` lists the same files with their sizes and checksums. `fab verify` tells whether a ZIP still holds the files that the board gives now.

- Gerber files are X2, in millimeters with six decimals. They contain the names of pins, nets and parts. Look at them before you publish a board that is not public.
- One Excellon file has all holes. Its tools say whether a hole is plated, a via or neither.
- Some layers can be empty. They are included, since a missing file raises more questions than an empty one.
- The same board gives the same ZIP, byte for byte. Dates inside are fixed.

A single layer, or the positions for a pick-and-place machine:

```sh
etch fab plot examples/lantern.etch F.Cu -o lantern.gtl
etch fab plot examples/lantern.etch drill -o lantern.drl
etch fab positions examples/lantern.etch --all -o positions.csv
```

Layers are `F.Cu`, `B.Cu`, `F.Mask`, `B.Mask`, `F.Paste`, `B.Paste`, `F.SilkS`, `B.SilkS`, `Edge.Cuts` and `drill`.

## Read them

```sh
etch fab inspect examples/fab/testpoint.gbr
etch fab inspect examples/fab/testpoint.drl --objects
etch fab expect examples/fab/testpoint.etch F.Cu --objects
etch fab compare examples/fab/testpoint.etch F.Cu examples/fab/testpoint.gbr
```

`inspect` lists the tools of a Gerber or drill file, and with `--objects` every mark. `expect` lists what a layer of the board should contain. `compare` puts the two side by side. The order of the marks and the numbers of the tools do not matter, their size, position and net do.

The readers cover what KiCad writes for boards like these, not all of Gerber:

- Gerber: millimeters with 4.5 or 4.6 digits, circles, rectangles and ovals, straight lines. No macros, arcs, regions or clear polarity.
- Excellon: millimeters with decimal points, drilled holes. No slots and no inches.
- Files up to 512 KiB with 8,192 marks and 512 tools.

## Compare a whole job from KiCad

```sh
mkdir lantern-job
etch kicad export examples/lantern.etch -o lantern-job/lantern.kicad_pcb
etch kicad project examples/lantern.etch -o lantern-job/lantern.kicad_pro
kicad-cli pcb export gerbers --layers F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,Edge.Cuts -o lantern-job lantern-job/lantern.kicad_pcb
kicad-cli pcb export drill -o lantern-job lantern-job/lantern.kicad_pcb
etch fab audit examples/lantern.etch lantern-job/lantern --wires examples/lantern.wires
```

`audit` takes the common start of the file names and compares all layers. Add `F.SilkS,B.SilkS` for a board with lettering. Keep KiCad's defaults for origin, X2 attributes and file extensions.

[All guides](README.md)
