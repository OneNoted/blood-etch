# Etch

Design two-layer printed circuit boards in Blood. Describe footprints, placements and nets in a text file. Route the board, inspect clearances, exchange tracks with KiCad and compare fabrication files against the layout. Etch also builds small keypads and lets you trace how a pressed chord reaches the connector.

[Download the standalone Relay lab](https://github.com/OneNoted/blood-etch/releases/download/v0.23.0/relay.html) and open it locally in a modern browser. Press **7**, **4** and **5**, then choose **reverse 4**. The diode on key 4 blocks the expected read and opens a path to 8. Select R1 C2 to follow the low signal through three switches.

![Relay simulation showing one missed key and one extra low with the conducting path highlighted](docs/images/relay.png)

## Build and run

Install [mise](https://mise.jdx.dev/), review [mise.toml](mise.toml) and run these commands from the repository root. Mise builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter and provides Python and Node for verification.

```sh
mise trust
mise install
mise run test
mise run run -- --help
```

Use `mise run run -- help routing` for a topic, `mise run run -- help path` for one command or `mise run run -- help all` for the full list. Run examples with fresh output paths. Etch refuses to overwrite an existing file.

## Build the keypad

```sh
mise run run -- matrix examples/relay.matrix relay.etch
mise run run -- matrix-wires examples/relay.matrix relay.wires
mise run run -- check relay.etch relay.wires
mise run lab -- relay.etch examples/relay.matrix lab.html
```

[Relay](examples/relay.matrix) has 15 buttons on 19.05 mm centers, individual series diodes, two headers and four mounting holes. Change the recipe to adjust the pitch or omit a switch. The generated board is ordinary Etch source. The generated pinout follows the same recipe. For an independent check, write a separate pinout from your circuit.

## Move a component

```sh
mise run run -- check examples/beacon.etch examples/beacon.wires
mise run studio -- examples/beacon.etch studio.html examples/beacon.wires
```

Open `studio.html`. Drag a resistor, press **B** to change its side and review the plan. The studio saves an edit script. Use `edit` to apply the script and check the resulting board. The [revision guide](docs/studio.md) also has a ready-made script that moves R4, repairs the routes and produces a side-by-side proof.

![Beacon with two copper layers, mounting holes and an editable placement panel](docs/images/beacon.png)

## Export a checked design

```sh
mise run run -- kicad examples/lantern.etch lantern.kicad_pcb checked
mise run run -- project examples/lantern.etch lantern.kicad_pro
mise run run -- pack examples/lantern.etch lantern.zip examples/lantern.wires
mise run run -- recheck examples/lantern.etch lantern.zip examples/lantern.wires
```

Open the project in KiCad for further inspection. The ZIP contains Gerber and drill files. Check your fabricator’s requirements and review the plots before sharing. The [fabrication guide](docs/production.md) shows how to verify KiCad plots independently.

## Guides

| Task | Guide |
| --- | --- |
| Define footprints, placements, copper and legends | [Layout reference](docs/layout.md) |
| Route named pins, set net classes and find paths | [Routing and constraints](docs/routing.md) |
| Explore layouts offline and review changes | [Studio, viewer and revisions](docs/studio.md) |
| Exchange layouts and inspect artwork | [KiCad and fabrication](docs/production.md) |
| Plan fixtures and grade continuity observations | [Bare-board comparisons](docs/probing.md) |
| Build switch arrays and simulate faults | [Keypads and scanning](docs/matrix.md) |
| Decode ambiguous readings and debounce frames | [Streaming decoder](docs/decoder.md) |
| Call numeric WebAssembly exports | [Kernel interfaces](docs/kernel.md) |
| Reproduce independent checks | [Verification](docs/verification.md) |

## Scope

All examples are low-voltage hobby studies with idealized footprints. None has been tested on hardware. Check component dimensions, contact wiring and electrical behavior separately. Layout checks use planar shapes and model through connections as solid disks. They omit the material removed by drilling and do not establish manufacturability.

Boards use a rectangular outline up to 500 × 500 mm, integer microns and horizontal, vertical or 45-degree tracks. Limits include 512 nets, 256 footprint definitions with 128 terminals each, 512 placements, 2,048 nodes, 512 length constraints and 4,096 copper features including individual segments. Layout sources are regular UTF-8 files up to 512 KiB with at most 8,192 lines of 4,096 bytes. Rules checks stop above 524,288 sweep comparisons or 32,768 nearby pairs.

The CLI exits 0 on success, 1 for findings, 2 for invalid input or exhausted budgets and 3 for file errors. Some commands intentionally produce drafts. Use `check` with a pinout before relying on a revision. The offline tools embed layout details and require trusted templates and WebAssembly modules when exporting.

[Release notes](docs/releases)
