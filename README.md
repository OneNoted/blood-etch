# Etch

A printed circuit board workshop in Blood. Describe two-layer layouts in a text file and inspect the copper from either face.

## Build

Install [mise](https://mise.jdx.dev/) and review [mise.toml](mise.toml). Mise builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter once and shares it between projects.

```sh
mise trust
mise install
mise run test
mise run run -- --help
```

## Try the signal crossover

```sh
mise run run -- info examples/bridge.etch
mise run run -- nets examples/bridge.etch
mise run run -- svg examples/bridge.etch bridge.svg
mise run run -- svg examples/bridge.etch underside.svg back
```

Open the SVG in a browser and zoom in. Salmon lines run on the front, cyan lines on the back. Gold rings show through connections. Hover for names and sizes. The default `both` view looks through from the front. Use `front` to hide the back or `back` to see only the underside reflected left to right. Dots are 1 mm apart. Output files must be new.

## Write a layout

Coordinates in millimeters start at the top left of the front face and increase right and down on **both** layers. Write up to three decimal places, including a leading zero for values below one. Use spaces or tabs between fields. See [Bridge](examples/bridge.etch) for a complete file.

```text
board NAME WIDTH HEIGHT
rules GAP EDGE TRACK DRILL RING
net NAME
pad REF.PIN NET X Y DIAMETER DRILL
via NET X Y DIAMETER DRILL
track NET F|B WIDTH X Y X Y ...
```

Begin with one rectangular board. Optionally state minimum copper separation, edge clearance, track width, hole diameter and radial annular ring before the first copper. Defaults are `0.2 0.5 0.2 0.3 0.15`. Declare each case-sensitive net before use. Names, references and pin numbers allow ASCII letters, digits, `+`, `-` and `_` up to 40 characters. A through pad has a unique pin name. A via has no pin. Each joins front to back. Track points form a continuous polyline with round ends. Every step must be horizontal, vertical or diagonal at 45 degrees.

## Review a layout

```sh
mise run run -- rules examples/bridge.etch
mise run run -- islands examples/bridge.etch
mise run run -- check examples/bridge.etch
mise run oracle
```

`rules` checks edge clearance to the rectangular outline, drill diameter, radial annular ring, width, shorts and minimum spacing. GAP applies between different nets on a common layer and between any two drill edges. An exact minimum passes. `check` also requires at least one net, two named pads per net, a single connected island per net, connected track ends and a single-layer connection on each face of every via. `islands` prints each physically connected same-net group.

Connectivity uses positive overlap of copper shapes on a shared face. Through connections act as solid disks. The model omits material removed from holes, solder mask, tolerances, component bodies and electrical behavior. These are layout studies for low-voltage hobby use. No example has been verified on hardware.

`mise run oracle` uses Python rational geometry to check 11,040 feature pairs and exercises SVG parsing and CLI failures. Etch returns 0 on success, 1 for rule violations, 2 for invalid input or exceeded budgets, 3 for file errors.

## Move a layout to KiCad

```sh
mise run run -- pins examples/detour.etch
mise run run -- parts examples/detour.etch
mise run run -- check examples/detour.etch examples/detour.wires
mise run run -- kicad examples/detour.etch detour.kicad_pcb checked
mise run run -- project examples/detour.etch detour.kicad_pro
```

Detour crosses two signals using a pair of vias. The [wiring schedule](examples/detour.wires) lists one net and its two or more pins per line. Supply this optional independent file to `check` to flag wrong, missing or extra assignments. Keep a single occurrence of each net and pin. The table from `pins` gives absolute and local positions in millimeters, `parts` gives pad bounds. The first declared pad per reference anchors the footprint.

`kicad` defaults to `draft` for work in progress. `checked` requires a passing Etch check on the layout alone. Both modes write an editable [KiCad board](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/) with embedded [footprints](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/), 1.6 mm nominal thickness and reference text on F.Fab. Use the same stem for the companion project to load the design rules. Schematic, manufacturing stackup, courtyard and 3D models are outside this exchange.

With optional KiCad CLI 10.0.9 on PATH, run `mise run interop`. The suite uses temporary configuration directories, checks both exported boards with KiCad DRC, compares physical statistics and IPC-D-356 probe data, then verifies rejection cases. Open and inspect exports before relying on them.

## Limits

Dimensions up to 500 mm, 512 nets, 4096 copper features including individual track segments, 512 KiB per UTF-8 input, 8192 source lines and 4096 bytes per line. Only regular files are accepted. Rule checks stop with an error above 524,288 sweep comparisons or 32,768 nearby pairs. Reports count every failure and show the first 64.

[Release notes](docs/releases)
