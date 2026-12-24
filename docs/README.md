# Guides

Start with [your first board](first-board.md). It goes from a text file to a ZIP for the factory in six commands.

| You want to | Guide |
| --- | --- |
| Write footprints, placements, copper and lettering | [Layout files](layout.md) |
| Let Etch find the tracks, or describe them yourself | [Routing](routing.md) |
| Look at a board, move parts, compare two versions | [Pages and revisions](revisions.md) |
| Write or read Gerber and drill files | [Fabrication files](fabrication.md) |
| Edit tracks in KiCad and bring them back | [KiCad](kicad.md) |
| Generate a keypad and simulate its faults | [Keypads](keypads.md) |
| Turn raw matrix scans into key presses | [Matrix decoder](decoder.md) |
| Measure a bare board with probes | [Probing](probing.md) |
| Use the engine in your own web page | [Etch in a browser](browser.md) |
| Run the tests and the comparison with KiCad | [Tests](tests.md) |

The commands use the files in [examples](../examples), so run them in a clone of the repository with `etch` on your `PATH`. After a build from source, `export PATH="$PWD/build:$PATH"` puts it there.

`etch --help` lists the commands and `etch COMMAND --help` their arguments. Results and findings go to standard output, or to a file with `-o FILE`. An existing file is only replaced with `--force`, and a layout, recipe or script only by another one. `-` as a file name is standard input, and with `-o` standard output. Lengths are millimeters.

| Status | Meaning |
| --- | --- |
| 0 | Clean |
| 1 | The board has findings |
| 2 | The input is wrong, or a limit was reached |
| 3 | A file cannot be read or written |
