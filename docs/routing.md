# Routing and constraints

Run from the repository root. Begin with a complete [layout](layout.md) or one of the deliberately unfinished Slalom or Loom designs.

## Route named pins

[Keys](../examples/keys.etch) is a nine-button scan matrix with three front rows, three rear columns and headers for an external controller. Both pins on each side of a switch are explicitly joined. This study assumes a normally open switch connecting the two sides. There are no isolation diodes. Multiple simultaneous presses can give ambiguous readings.

```text
node NAME NET F|B X Y
stitch NAME NET X Y DIAMETER DRILL
route F|B WIDTH REF.PIN ... END
length NET MAX
skew NET NET MAX
```

`node` defines a location on a face. `stitch` creates a through via. Refer to either as `@NAME`. Routes start and end on a pin or named point and inherit the starting net. Intermediate points can also be `X,Y` pairs. Direct legs follow axes or 45 degree diagonals. Insert `xy`, `yx`, `diag` or `axis` before a point to approach it by horizontal first, vertical first, diagonal first or diagonal last. For example, `route B 0.35 J2.2 diag SW2.2 SW2.4`.

```sh
build/etch check examples/keys.etch --wires examples/keys.wires
build/etch list lengths examples/keys.etch
build/etch list airwires examples/keys.etch
build/etch draw examples/keys.etch --airwires -o keys.svg
```

Remove a route in a working copy to see missing connections. The airwires link disconnected pin groups by minimum total straight-line distance between pin centers. Pink lines or rings indicate required face changes. Obstacles and copper groups without named pins do not participate. At most 262,144 inter-island pin pairs may be considered. The tests compare the plan with independent spanning trees.

`length` caps the total planar centerline length of a net. `skew` caps the absolute difference between two totals. `check` compares exact sums before rounding to 0.001 mm for display. Totals include all branches and repeated segments, excluding pad interiors beyond trace endpoints and vertical via barrels. They do not measure delay.

## Set clearance and routing rules by net

```text
net GND
net VIN
class Supply 0.4 0.5 GND VIN
router Supply 0.9 0.4 10
```

Write `class NAME GAP TRACK NET ...` after `rules` and the named nets, before copper. The two minima must meet or exceed the board defaults. Assign each net once at most. Up to 64 names are allowed, distinct ignoring case and excluding `Default`. Spell class references exactly. The larger gap of two nets applies to their copper on a shared face. Land sizes, edge clearance and drill webs retain board limits. These are geometric choices. They give no current rating.

The optional `router CLASS VIA DRILL COST` replaces the board router policy for the class. This controls newly routed vias only. `autoroute` increases each requested width where needed. `route` requires the requested width to meet the net minimum.

```sh
build/etch list classes examples/beacon.etch
build/etch margins examples/beacon.etch --window 0.4
build/etch kicad export examples/beacon.etch -o beacon.kicad_pcb
build/etch kicad project examples/beacon.etch -o beacon.kicad_pro
build/etch kicad rules examples/beacon.etch -o beacon.kicad_dru
```

`margins BOARD --window MM` reports the narrowest track and the least clearance slack per net in millimeters, with source lines. Only pairs separated by at most their required gap plus that window compete. Contacts take precedence. Dashes mark missing data. Measurements round down to microns and ties prefer earlier lines. This report is informational. Use `check` to enforce limits.

Search a class name under Nets in the viewer or inspect `classes` in the JSON of `scene`. For KiCad keep all three exports together. The project carries clearance assignments and preferred sizes, and the [custom rules](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html) enforce class track minima. `mise run oracle` checks that KiCad finds the same width and gap violations, to the micron.

## Find a path

[Slalom](../examples/slalom.etch) deliberately leaves its signal open. Find a path around three barriers. The result is a copy of the input with the new track statements at its end.

```sh
build/etch route examples/slalom.etch J1.1 J2.1 --side front --width 0.3 --pitch 0.5 -o routed.etch
build/etch check routed.etch --wires examples/slalom.wires
build/etch draw routed.etch --view front -o route.svg
```

`route BOARD FROM TO` requires separate pins on the same net. `--side front` or `--side back` keeps the path on one face. The input must pass `check --rules-only`. A* searches a bounded grid augmented with exact terminal rows, columns and board edge limits. Diagonals require equal spans in both axes. Grid costs use 1000 per axial micrometer and 1414 per micrometer of diagonal projection. All steps check the complete swept width against other nets. Etch reparses the revised text and verifies placement, clearance and connectivity of the chosen pair before writing. Run `check` separately for remaining routes and budgets.

The grid allows 65,536 points with up to 2048 regular pitch intervals on either axis. One path allows 131,072 tile entries, 32,768 vertex expansions, 1,500,000 candidate probes, 100,000 exact tests and 512 compacted segments. A finer pitch can reveal narrow passages but uses more memory. No path on one grid says nothing about routability at other pitches. The tests compare the cost of random routes with an exhaustive relaxation.

## Switch faces and finish a board

[Loom](../examples/loom.etch) is a pair-swapping adapter with one row of contact lands per face. It starts with eight missing links. To connect them all, try the following commands.

```sh
build/etch list airwires examples/loom.etch
build/etch autoroute examples/loom.etch --width 0.3 --pitch 0.5 -o woven.etch
build/etch check woven.etch --wires examples/loom.wires
build/etch draw woven.etch -o loom.svg
```

Without `--side`, `route` may use vias. Use `router DIAMETER DRILL COST` once after any `rules` and before copper. The last field is the equivalent distance in millimeters for each layer change. Defaults are 0.8, 0.4 and 8. The first two increase as needed for board minima. New vias keep clear of all existing pads and vias, including those on the same net. Through terminals can start or end on either layer.

`autoroute BOARD --order nets|reverse|short|long|best` attempts a minimum tree of links in declaration order by net, reversed order, or by increasing or decreasing span. `best`, the default, compares distinct orders, preferring the lowest sum of grid and via costs, then fewer vias and segments. Each order has a 128-link, 150,000-expansion, 4,000,000-probe and 300,000-exact-test limit. Single-path limits apply within each order. The router is greedy. It keeps existing signals and successful earlier routes fixed, so an order can fail on a routable design. No output is created unless the final source passes `check`. Verify independent wiring schedules separately.

`mise run oracle` checks the automatically routed Loom and Keys boards with KiCad.

## Replace one route

`rip` removes routing statements on the selected nets while retaining the other signals. The result is a draft. Inspect its open pairs and reconnect them before export.

```sh
build/etch rip examples/bridge.etch DATA -o stripped.etch
build/etch list airwires stripped.etch
build/etch autoroute stripped.etch --width 0.3 --pitch 0.5 -o repaired.etch
build/etch check repaired.etch --wires examples/bridge.wires
```

[Back to Etch](../README.md)
