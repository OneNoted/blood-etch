# Routing

Tracks can come from the router, from a list of pins and points you write, or from both.

## Let Etch route the board

```sh
etch list airwires examples/loom.etch
etch autoroute examples/loom.etch --width 0.3 --pitch 0.5 -o woven.etch
etch check woven.etch --wires examples/loom.wires
etch draw woven.etch -o loom.svg
```

Loom swaps eight pairs of signals between two rows of pads on opposite sides. `list airwires` shows what is missing: the shortest set of links that would connect every net. `autoroute` finds a way for each of them and adds `track` and `via` statements to a copy of the file. It writes nothing unless the finished board passes `check`.

- `--width` is the width of new tracks. A net class with a larger minimum wins.
- `--pitch` is the grid of the search. Pins between the grid lines are reached as well. A finer grid finds narrower gaps and needs more time and memory.
- `--order` is the order of the links: `nets`, `reverse`, `short` or `long`. The default, `best`, tries all four and keeps the cheapest result, then the one with fewer vias and fewer segments.

The router never moves a track that is already there, neither yours nor its own. When it gives up, another pitch, a narrower track or a different placement often helps.

## Route one pair

```sh
etch route examples/slalom.etch J1.1 J2.1 --side front --width 0.3 --pitch 0.5 -o routed.etch
etch check routed.etch --wires examples/slalom.wires
```

Without `--side` the way may use both sides. The board has to pass `check --rules-only` before the search starts.

## Choose the vias

`router DIAMETER DRILL COST` sets the vias that Etch adds. `COST` is the detour in millimeters that one via is worth: with 1 the router changes sides often, with 20 it goes a long way round first. `router CLASS DIAMETER DRILL COST` does the same for one net class.

## Rules for some nets

```text
class Supply 0.4 0.5 GND VIN
router Supply 0.9 0.4 10
```

`class NAME GAP TRACK NET ...` gives nets a larger gap and wider tracks than the board. Where two nets meet, the larger gap counts. The width of pads, the distance to the edge and the distance between holes stay as in `rules`.

```sh
etch list classes examples/beacon.etch
etch margins examples/beacon.etch --window 0.4
```

`margins` shows for each net where the narrowest track is and which gap is closest to its minimum, with line numbers. It looks at gaps up to `--window` above the minimum.

## Write tracks yourself

```text
node A R1 F 10.75 9
stitch RETURN GND 80 6.8 0.9 0.4
route F 0.35 J1.1 yx @A SW1.1 SW1.3
route B 0.35 J2.2 diag SW2.2 6,26 SW2.4
```

- `node NAME NET F|B X Y` names a point, `stitch NAME NET X Y DIAMETER DRILL` a via.
- `route F|B WIDTH FROM ... TO` connects pins, named points (`@A`) and points like `6,26`.
- A word before a point says how to reach it: `xy` goes sideways first, `yx` up or down first, `diag` starts with 45 degrees, `axis` ends with it. Without a word the way has to be straight.

These routes follow a part when you move it. [keys.etch](../examples/keys.etch) is routed this way.

## Limit lengths

`length NET MAX` limits the tracks of a net, `skew NET NET MAX` the difference between two nets. `check` adds up the center lines on both sides, with every branch and without the height of the vias.

```sh
etch list lengths examples/keys.etch
etch check examples/keys.etch --wires examples/keys.wires
```

## Start over with a net

```sh
etch rip examples/bridge.etch DATA -o stripped.etch
etch list airwires stripped.etch
etch autoroute stripped.etch --width 0.3 --pitch 0.5 -o repaired.etch
etch check repaired.etch --wires examples/bridge.wires
```

`rip` removes the tracks, vias and routes of the nets you name.

## Limits of a search

One search covers up to 65,536 grid points and stops after 32,768 steps. A run of `autoroute` takes up to 128 links and 150,000 steps. That no way was found on one grid does not mean there is none.

[All guides](README.md)
