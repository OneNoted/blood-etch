# Verification

From the repository root, `mise run test` checks and runs the native Blood tests. The remaining suites are optional. After `mise install` run each task with `mise run NAME`. Each row below groups related tasks.

| Tasks | Checks | Other programs on PATH |
| --- | --- | --- |
| `oracle` | Rational distances, convex hull geometry, CLI exits, SVG, output preservation | None |
| `interop`, `placements`, `surface` | DRC, board statistics, through probes, component coordinates, paste and placement files | KiCad CLI |
| `routing`, `paths`, `weaving` | Spanning trees, lengths, independent shortest paths and batch routing | KiCad CLI |
| `fabrication`, `audit`, `pack` | Gerber and drill inventories, deliberate discrepancies, ZIP directory and member contents | KiCad CLI |
| `transfer`, `classes`, `revisions` | Edited and re-saved routes, class settings, revision and repair | KiCad CLI |
| `mechanics`, `fixtures` | Printed templates, drill sizes, probe placement and exhaustive small fixture solutions | KiCad CLI, rsvg-convert, pdfinfo, pdftotext |
| `live`, `planning` | WebAssembly geometry, all placement orientations and native placement agreement | None |
| `viewer`, `studio-test` | Offline review, component dragging, undo, downloaded edits and phone viewports | Chromium |
| `bench`, `lab-test` | Offline observations, resume, scan simulation and native review of downloads | Chromium |
| `evidence` | Independent connection graph and minimum remaining probe comparisons | None |
| `keypads`, `review` | Matrix layout, overlay and fabrication changes against external plots, rendered proofs and command discovery | KiCad CLI, rsvg-convert, pdftotext |
| `scans`, `decoder-test` | Scan graph reachability, shortest paths, fault diagnosis and exhaustive small-grid debounce checks | None |
| `guides` | Replay CLI examples from the README and every hands-on chapter in disposable project copies | KiCad CLI |

The Python and Node versions are pinned in [mise.toml](../mise.toml). The WebAssembly tasks build the local numeric module through the `kernel` dependency. Browser suites use temporary Chromium profiles. Set `CHROMIUM` to a different Chromium executable if needed. The KiCad checks use separate temporary configuration directories and target `kicad-cli` 10.0.9. The PDF commands are supplied by Poppler.

The guide check runs Etch commands directly with their documented arguments. Each chapter starts in a fresh temporary copy, with the supplied `underside.edit` standing in for a browser download. The browser suites verify actual downloads separately.

Test inputs are local and include intentionally inconsistent layouts, bad schedules, modified manufacturing files and impossible simulated readings. A negative case passes only when Etch rejects or flags it as expected. Tests cover the documented format and geometry subsets. They do not establish electrical performance or manufacturing readiness.

[Back to Etch](../README.md)
