# KiCad

The text file stays the original. KiCad gets a copy to look at, or to draw tracks in.

## Export

```sh
etch kicad export examples/detour.etch -o detour.kicad_pcb
etch kicad project examples/detour.etch -o detour.kicad_pro
etch kicad export examples/beacon.etch -o beacon.kicad_pcb
etch kicad project examples/beacon.etch -o beacon.kicad_pro
etch kicad rules examples/beacon.etch -o beacon.kicad_dru
```

Use the same name for all files, so that KiCad finds the design rules. `rules` is only needed for a board with net classes, because KiCad keeps minimum widths of classes in a file of their own. `export` refuses a board with findings unless you add `--draft`.

The board has two layers, footprints with their pads, tracks, vias, holes and lettering. There is no schematic and there are no 3D models.

## Bring tracks back

```sh
etch kicad export examples/axis.etch -o axis.kicad_pcb
etch kicad match examples/axis.etch axis.kicad_pcb
etch kicad tracks axis.kicad_pcb
etch kicad adopt examples/axis.etch axis.kicad_pcb --wires examples/axis.wires -o routed.etch
```

Change tracks and vias in KiCad and leave everything else alone.

- `match` tells whether parts, pads and holes still agree with the text file.
- `tracks` prints the copper of the KiCad board as statements.
- `adopt` replaces the tracks of your file with those from KiCad, checks the result and writes it. If the outline, a part, a pad or the lettering was changed, or the board breaks a rule of your file, it writes nothing.

Etch reads boards that it exported itself, also after KiCad 10 has saved them, up to 512 KiB. Points have to lie on whole microns, and tracks have to be straight, at 0, 45 or 90 degrees. Arcs, zones, groups, locked tracks and buried vias are refused.

[Tests](tests.md) describes how Etch is compared with KiCad.

[All guides](README.md)
