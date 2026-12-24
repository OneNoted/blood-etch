# Changelog

## 0.26.0

- Etch builds with [Blood](https://blood-lang.org) itself. Programs for Linux and macOS are attached to each release. They contain the page templates and the examples, so they work in any folder.
- [A website](https://onenoted.github.io/blood-etch/) with a board that is routed again while you drag its parts, a keypad with diodes to turn around, and [an editor](https://onenoted.github.io/blood-etch/editor/) for your own files.
- `etch.wasm` offers the whole engine to other web pages. [This is how to use it](docs/browser.md).
- `etch example` prints or saves twelve example files. A new one is an electronic die that waits for its tracks.
- The commands have a new form, see below. Every command explains its arguments with `--help`.
- Results go to standard output unless `-o` names a file. So do findings, which used to go to standard error: `etch check board.etch > report.txt` works. `-` is standard input, and with `-o` standard output.
- `--force` replaces an existing file, which was not possible before. It never replaces a layout, a recipe or a script with something else, such as a drawing. A full disk leaves no half of a file behind.
- Error messages name the document and the line. A missing file is reported before a mistake in a layout, so some such cases exit with 3 instead of 2.
- `keypad scan --paths` exits with 1 if the scan has findings, `route` without `-o` prints the whole layout, and `probe grade` lists open pairs before shorted ones.
- ZIP files mark their names as UTF-8. `fab verify` compares the files inside, so ZIP files from earlier versions still pass.
- The viewer, the studio and the keypad lab have the same colors.
- The guides are sorted by topic and shorter.
- The scripts in Python and Node are gone, except for the comparison with KiCad and the browser tests. Drawings are no longer converted to PDF to measure the page, and KiCad plots with 4.5 digits, in inches or with separate files for plated holes are no longer compared.

Layouts, wiring schedules, edit scripts, recipes and jig files work as before, and Gerber, drill and KiCad files are the same byte for byte.

| Before | Now |
| --- | --- |
| `rules` | `check --rules-only` |
| `nets`, `pins`, `parts`, `bodies`, `mounts`, `bom`, `islands`, `airwires`, `classes`, `lengths` | `list nets` and so on |
| `svg`, `legend`, `assembly`, `paste`, `template` | `draw --style` |
| `viewer` | `view` |
| `path`, `weave` | `route`, `autoroute` |
| `changes` | `diff` |
| `job`, `pack`, `recheck`, `plot`, `positions`, `expect`, `compare`, `audit` | `fab job`, `fab pack`, `fab verify`, `fab plot` and so on |
| `gerber`, `drill` | `fab inspect` |
| `kicad`, `project`, `ruledeck`, `match`, `traces`, `adopt` | `kicad export`, `kicad project`, `kicad rules`, `kicad match`, `kicad tracks`, `kicad adopt` |
| `access`, `fixture`, `jigmap`, `sequence`, `bench`, `grade`, `pending` | `probe sites`, `probe plan`, `probe map`, `probe sequence`, `probe sheet`, `probe grade`, `probe pending` |
| `matrix`, `matrix-wires`, `keymap`, `overlay`, `lab`, `ghosts`, `vectors`, `diagnose`, `decode`, `filter`, `decoder` | `keypad board`, `keypad wires`, `keypad map`, `keypad overlay`, `keypad lab`, `keypad ghosts`, `keypad trials`, `keypad diagnose`, `keypad decode`, `keypad replay`, `keypad decoder` |
| `scan`, `explain`, `inject` | `keypad scan` with `--paths` and `--fault` |

## Earlier versions

- 0.25.0: compare two revisions of a board, and draw what one layer lost and gained.
- 0.24.0: work out the pressed keys from raw matrix scans, with debouncing and a JavaScript module.
- 0.23.0: the keypad lab as an offline page.
- 0.22.0: simulate broken switches, diodes and wires, and find the fault from recorded scans.
- 0.21.0: generate routed keypads from a recipe.
- 0.20.0: record and grade measurements of a bare board.
- 0.19.0: plan probes for a bare board.
- 0.18.0: the studio, a page to move parts.
- 0.17.0: edit scripts that move parts and repair their tracks.
- 0.16.0: net classes with their own gaps and widths.
- 0.15.0: lettering, and the Beacon board.
- 0.14.0: bring tracks back from KiCad.
- 0.13.0: write Gerber and drill files directly.
- 0.12.0: mounting holes, and the Tally panel.
- 0.11.0: the viewer as an offline page, and scenes as JSON.
- 0.10.0: compare a whole job from KiCad with the board.
- 0.9.0: read Gerber and Excellon files.
- 0.8.0: route a whole board on both sides.
- 0.7.0: find a way for one connection.
- 0.6.0: tracks between named pins, length limits, and the Keys board.
- 0.5.0: surface-mounted parts and solder paste.
- 0.4.0: footprints that can be placed several times.
- 0.3.0: export to KiCad and check against a wiring schedule.
- 0.2.0: check distances and connections.
- 0.1.0: read a layout and draw it.
