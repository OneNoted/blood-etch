# Your first board

An electronic die: a battery, a button, a small microcontroller and seven LEDs. Save it and look at it.

```sh
etch example dice.etch -o dice.etch
etch info dice.etch
etch draw dice.etch --style assembly -o parts.svg
```

## Read the file

`dice.etch` is plain text. The first lines give the board its name, its size and its rules.

```text
board Dice 76.2 35.56
rules 0.2 0.5 0.2 0.3 0.15
router 1 0.5 1
```

`rules` holds five minimums in millimeters: the gap between copper of different nets, the distance to the edge, the width of a track, the diameter of a hole and the ring of copper around it. `router` describes the vias that Etch may add: diameter, hole, and how many millimeters of detour one of them is worth.

A net is a set of pins that have to be connected. Power gets wider tracks than the signals.

```text
net VCC
net GND
net MID
class Power 0.2 0.6 VCC GND
```

A footprint describes a component once, around its own origin. `hole` is a pin that goes through the board, `land` a flat pad on one side.

```text
footprint Chip
body -1.6 -0.8 1.6 0.8 0.25
land 1 -1.905 0 1.4 1.8 rect 0.05
land 2 1.905 0 1.4 1.8 rect 0.05
end
```

`place` puts a component on the board: name, footprint, value, side, position, angle, and one net for each pin in the order of the footprint.

```text
place R4 Chip 1k F 36.83 17.78 0 MID L4
```

The [layout guide](layout.md) has every statement.

## Route it

```sh
etch check dice.etch
etch autoroute dice.etch --width 0.4 --pitch 0.635 -o routed.etch
etch check routed.etch
```

The first check finds 28 missing connections. `autoroute` adds them as `track` and `via` statements at the end of a copy. The last check is clean.

The pins of this board lie on multiples of 0.635 mm, so a search grid of that size gives straight tracks. A finer `--pitch` finds more ways and takes longer.

`check` only knows the nets you wrote. If you have a list of pins from somewhere else, such as a schematic, let Etch compare the two.

```sh
etch example dice.wires -o dice.wires
etch check routed.etch --wires dice.wires
```

## Look at it

```sh
etch view routed.etch --wires dice.wires -o dice.html
```

`dice.html` is one file that works without a network. Click a net to follow it, press `M` to measure, `3` to turn the board over.

## Move a part

`etch studio routed.etch -o studio.html` writes a page to drag parts by hand. The same can be a file. Save this as `move.edit`:

```text
revise Dice 76.2 35.56
move R4 B 36.83 17.78 0
connect 0.4 0.635 best
```

`etch edit routed.etch move.edit -o moved.etch` puts R4 on the back, removes the tracks that led to it and routes them again. More on this in [pages and revisions](revisions.md).

## Make the files

```sh
etch fab pack routed.etch --wires dice.wires -o dice.zip
etch fab positions routed.etch -o positions.csv
etch list bom routed.etch
```

`dice.zip` holds the Gerber files of every layer and one drill file. `positions.csv` tells a pick-and-place machine where the parts go. Nobody has built this board yet. Compare the files with the rules of your factory, and the footprints with the parts you buy.

[All guides](README.md)
