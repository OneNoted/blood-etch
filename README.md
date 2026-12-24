# Etch

Etch designs two-layer printed circuit boards from a text file: it routes the connections, checks the clearances, and writes Gerber files, drill files and KiCad boards.

**[Try it in the browser](https://onenoted.github.io/blood-etch/)** | [Guides](docs/README.md) | [Releases](https://github.com/OneNoted/blood-etch/releases/latest) | [![CI](https://github.com/OneNoted/blood-etch/actions/workflows/ci.yml/badge.svg)](https://github.com/OneNoted/blood-etch/actions/workflows/ci.yml)

[![A circuit board with red tracks on the front and blue tracks on the back, a chosen chip, and below it the line of text that places the chip](docs/etch.webp)](https://onenoted.github.io/blood-etch/)

Drag a part on this board in your browser and all 28 connections are routed again while you move it. The yellow line below the board is the line in the file that changes.

## What you can do

- **Write a board as text.** `place R4 Chip 1k F 36.83 17.78 0 MID L4` puts a resistor on the front and connects both ends. You can compare two boards in Git like source code. See [layout files](docs/layout.md).
- **Let it find the tracks.** `etch autoroute` connects every net on both sides and only writes a board that passes its own check. See [routing](docs/routing.md).
- **Get files for a factory.** `etch fab pack` writes Gerber X2 and drill files into one ZIP, and `etch fab compare` checks somebody else's plot against your board. See [fabrication files](docs/fabrication.md).
- **Use KiCad for the tracks.** Export a board, draw in KiCad, and `etch kicad adopt` brings the copper back if nothing else was changed. See [KiCad](docs/kicad.md).
- **Generate a keypad and break it.** Five lines describe 15 keys. [Turn one diode around](https://onenoted.github.io/blood-etch/#keypad) and see which key appears that nobody pressed. See [keypads](docs/keypads.md).
- **Send somebody a board.** `etch view` and `etch studio` write one HTML file each, to look around in a board or to move its parts. See [pages and revisions](docs/revisions.md).

## Install

**In the browser:** the [editor](https://onenoted.github.io/blood-etch/editor/) opens and saves your own files. Nothing is uploaded.

**As a program:** take `etch-linux-x86_64.tar.gz`, `etch-linux-arm64.tar.gz` or `etch-macos-arm64.tar.gz` from the [latest release](https://github.com/OneNoted/blood-etch/releases/latest), unpack it and run `etch/etch --help`. It is a single file.

**From source:** you need Clang and [Blood](https://blood-lang.org).

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/OneNoted/blood-etch
cd blood-etch
blood pkg update
mkdir -p build
blood build -o build/etch
export PATH="$PWD/build:$PATH"
```

## A first session

The program contains the board from the picture.

```console
$ etch example dice.etch -o dice.etch
Wrote the example dice.etch to dice.etch
$ etch autoroute dice.etch --width 0.4 --pitch 0.635 -o routed.etch
Wrote 28 paths, 102 segments and 12 vias to routed.etch
0 links already reached, 1984 search steps
Order nets, cost 391817630, 2 of 4 orders passed
$ etch check routed.etch
Dice   0 violations
$ etch fab pack routed.etch -o dice.zip
Wrote 10 files for Dice to dice.zip
layer      objects  bytes  crc32     file
F.Cu       133      8743   29EEBA5B  pcb-Dice-F_Cu.gtl
B.Cu       47       3162   29E0179F  pcb-Dice-B_Cu.gbl
F.Mask     46       2198   79A395B4  pcb-Dice-F_Mask.gts
B.Mask     16       846    8291DC6E  pcb-Dice-B_Mask.gbs
F.Paste    30       1479   6272DAF3  pcb-Dice-F_Paste.gtp
B.Paste    0        127    3087D866  pcb-Dice-B_Paste.gbp
Edge.Cuts  4        285    BBF45953  pcb-Dice-Edge_Cuts.gm1
drill      28       810    9DDB4FD1  pcb-Dice.drl
F.SilkS    20       1108   6951ABF6  pcb-Dice-F_Silkscreen.gto
B.SilkS    0        128    0CF389BF  pcb-Dice-B_Silkscreen.gbo
$ etch view routed.etch -o dice.html
Wrote a page about Dice to dice.html
```

Open `dice.html` to follow the nets. [Your first board](docs/first-board.md) explains the file line by line.

## How it works

Everything is a whole number of microns, and distances are compared as exact squares, so a gap of exactly 0.2 mm passes and one of 0.199 mm does not. The router is an A* search over both sides at once, where a via costs as much as a detour of your choice. After each connection it reads the resulting text again from the start.

| Folder | What is in it |
| --- | --- |
| [engine](engine) | Reading, checking, routing, drawing, Gerber, KiCad, keypads |
| [cli](cli) | The program |
| [wasm](wasm) | The engine as one WebAssembly function, JSON in and out |
| [kernel](kernel) | Geometry and key scans on plain numbers, for the pages |
| [pages](pages) | The HTML pages that Etch writes |
| [site](site) | The website |
| [tests](tests) | Recorded output, browser tests, and the comparison with KiCad |

If you want to read Blood, start with [engine/route/search.blood](engine/route/search.blood), the router, or [engine/geometry/shape.blood](engine/geometry/shape.blood), the exact distances. The engine has no function that touches a file, a clock or a network. In Blood such a function has to say so in its signature. Property tests compare the router with an exhaustive search and the distances with fractions, and [14 boards are plotted by KiCad as well](docs/tests.md) and compared mark by mark.

## Limits

- Two copper layers, a rectangular outline up to 500 mm, tracks at 0, 45 and 90 degrees. No copper areas, no arcs, no schematic.
- The router never moves a track it has laid. On a crowded board it can give up where a person would find a way. One run takes up to 128 missing connections.
- Etch checks geometry, not electronics. The footprints in the examples are idealized, and none of these boards has been manufactured. Compare the files with the rules of your factory.
- Blood is pre-alpha. A build from source can break with a new version of it.

## More

- [All guides](docs/README.md) and the [changelog](CHANGELOG.md)
- [Farad](https://github.com/OneNoted/blood-farad) simulates the circuit before you lay it out.
- [Rivet](https://github.com/OneNoted/blood-rivet) models the case around the board.
- Etch belongs to a [collection of programs written in Blood](https://github.com/OneNoted/blood-transfusions-boogaloo).
