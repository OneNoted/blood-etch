# Pages and revisions

## A page to look at

```sh
etch view examples/keys.etch --wires examples/keys.wires -o keys.html
```

`keys.html` holds the board, the lines it was made from and everything the page needs. Open it in a browser or send it to somebody. [This is the same page online.](https://onenoted.github.io/blood-etch/viewer/)

Click a net, a part or a finding to see it on the board, with its line in the file. Drag to pan, use the wheel to zoom.

| Key | |
| --- | --- |
| `1` `2` `3` | Both sides, front, back |
| `F` | Fit the board into the window |
| `A` `P` `S` | Airwires, parts, lettering |
| `M` | Measure between two points. Pads and vias snap to their center unless you hold Alt |

`etch scene` prints the same data as JSON. Coordinates are whole microns, nets and copper are counted from 0, lines from 1.

```sh
etch scene examples/keys.etch --wires examples/keys.wires -o keys.json
```

## A page to move parts

```sh
etch studio examples/beacon.etch --wires examples/beacon.wires -o studio.html
```

Drag a part, or type its position. The arrow keys move it by one step, `R` turns it, `B` puts it on the other side. The page checks distances while you move and shows which tracks have to go. [Try it online.](https://onenoted.github.io/blood-etch/studio/)

**Review plan** saves an edit script, `Beacon.edit`. The page does not keep anything itself, so save before you close it.

```sh
etch edit examples/beacon.etch Beacon.edit --wires examples/beacon.wires --preview
etch edit examples/beacon.etch Beacon.edit --wires examples/beacon.wires -o planned.etch
```

## Edit scripts

[underside.edit](../examples/underside.edit) moves a resistor to the back and repairs its tracks.

```text
revise Beacon 92 44
expect R4 Chip 1k F 42 16 90 LED4 IN4
move R4 B 43.5 10 270
connect 0.3 0.5 best
```

| Statement | Meaning |
| --- | --- |
| `revise NAME WIDTH HEIGHT` | The board this script is for. It comes first |
| `expect REF ...` | Stop unless the `place` statement still says exactly this |
| `move REF F\|B X Y ANGLE` | A new position |
| `value REF VALUE` | A new value |
| `rip NET ...` | Remove the tracks of more nets |
| `connect WIDTH PITCH [ORDER]` | Route what is open afterwards. It comes last |

Etch removes the tracks of every net whose pads moved. Without `connect` the result is a draft that only has to pass `check --rules-only`. `--preview` reports what would change and writes nothing.

## Compare two versions

```sh
etch edit examples/beacon.etch examples/underside.edit --wires examples/beacon.wires -o revised.etch
etch diff examples/beacon.etch revised.etch --wires examples/beacon.wires
etch redline examples/beacon.etch revised.etch F.Cu -o front-change.svg
etch redline examples/beacon.etch revised.etch B.Cu --view back -o back-change.svg
```

`diff` compares what the boards are, not how the files are written: settings, parts, pads and the marks on each fabrication layer. It exits with 1 if there is a difference. `redline` draws one layer of both, with removed marks in red on the left and new ones in green on the right.

[All guides](README.md)
