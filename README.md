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

The reader checks syntax, references, center coordinates, positive sizes and drill fit. It does not evaluate clearances or connectivity in this release. These are layout studies for low-voltage hobby use. No example has been verified on hardware.

## Limits

Dimensions up to 500 mm, 512 nets, 4096 copper features including individual track segments, 512 KiB per UTF-8 input, 8192 source lines and 4096 bytes per line. Only regular files are accepted.

[Release notes](docs/releases)
