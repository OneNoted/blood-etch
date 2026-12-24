# Etch

Design two-layer printed circuit boards in Blood. Describe footprints, placements and nets in a text file. Route the board, inspect clearances, exchange tracks with KiCad and compare fabrication files against the layout. Etch also builds small keypads and lets you trace how a pressed chord reaches the connector.

[Download the standalone Relay lab](https://github.com/OneNoted/blood-etch/releases/download/v0.23.0/relay.html) and open it locally in a modern browser. Press **7**, **4** and **5**, then choose **reverse 4**. The diode on key 4 blocks the expected read and opens a path to 8. Select R1 C2 to follow the low signal through three switches.

![Relay simulation showing one missed key and one extra low with the conducting path highlighted](docs/images/relay.png)

## Build and run

Etch needs only [Blood](https://github.com/anomalyco/blood). Run these commands from the repository root.

```sh
blood pkg update
mkdir -p build
blood build -o build/etch
build/etch --help
```

`build/etch COMMAND --help` explains one command. With [mise](https://mise.jdx.dev/) installed, `mise run build` and `mise run test` do the same work, `mise tasks` lists the rest. Outputs go to standard output unless `-o FILE` names a file. Etch replaces an existing file only with `--force`.

## Build the keypad

```sh
build/etch keypad board examples/relay.matrix -o relay.etch
build/etch keypad wires examples/relay.matrix -o relay.wires
build/etch check relay.etch --wires relay.wires
build/etch keypad lab relay.etch examples/relay.matrix -o lab.html
```

[Relay](examples/relay.matrix) has 15 buttons on 19.05 mm centers, individual series diodes, two headers and four mounting holes. Change the recipe to adjust the pitch or omit a switch. The generated board is ordinary Etch source. The generated pinout follows the same recipe. For an independent check, write a separate pinout from your circuit.

## Move a component

```sh
build/etch check examples/beacon.etch --wires examples/beacon.wires
build/etch studio examples/beacon.etch --wires examples/beacon.wires -o studio.html
```

Open `studio.html`. Drag a resistor, press **B** to change its side and review the plan. The studio saves an edit script. Use `edit` to apply the script and check the resulting board. The [revision guide](docs/studio.md) also has a ready-made script that moves R4, repairs the routes and produces a side-by-side proof.

![Beacon with two copper layers, mounting holes and an editable placement panel](docs/images/beacon.png)

## Export a checked design

```sh
build/etch kicad export examples/lantern.etch -o lantern.kicad_pcb
build/etch kicad project examples/lantern.etch -o lantern.kicad_pro
build/etch fab pack examples/lantern.etch --wires examples/lantern.wires -o lantern.zip
build/etch fab verify examples/lantern.etch lantern.zip --wires examples/lantern.wires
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

The CLI exits 0 on success, 1 for findings, 2 for invalid input or exhausted budgets and 3 for file errors. Some commands intentionally produce drafts. Use `check` with a pinout before relying on a revision. The offline pages embed layout details. Their templates and the WebAssembly module are part of the program.

[Release notes](docs/releases)
