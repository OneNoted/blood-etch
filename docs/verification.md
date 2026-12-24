# Verification

From the repository root, `mise run test` runs all Blood tests. They need nothing but Blood. The other suites compare Etch with programs that share no code with it, or use its pages like a visitor.

| Task | Checks | Other programs on PATH |
| --- | --- | --- |
| `test` | Everything below without other programs: clearances against exact fractions, routes against exhaustive search, scans against graph walks, and the output of the examples against `tests/golden` | None |
| `oracle` | DRC, netlist, plots, drill hits, placement files and re-imported routes of the examples, of routed, revised and generated boards, plus faults that both programs must find | Python, KiCad CLI |
| `test-pages` | Viewer, studio, lab and probe sheet in headless Chromium, and the decoder module | Node, Chromium |
| `test-library` | The WebAssembly library gives what the program prints | Node |

`tests/golden/commands` lists the recorded commands. After a change that is meant, `mise run golden` records them again and Git shows what changed. Set `CHROMIUM` to a different Chromium executable if needed. The KiCad checks use separate temporary configuration directories.

Test inputs are local and include intentionally inconsistent layouts, bad schedules, modified manufacturing files and impossible simulated readings. A negative case passes only when Etch rejects or flags it as expected. Tests cover the documented format and geometry subsets. They do not establish electrical performance or manufacturing readiness.

[Back to Etch](../README.md)
