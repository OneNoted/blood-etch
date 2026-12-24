# Tests

```sh
mise run test
```

runs all Blood tests. They need nothing but Blood. Other tasks compare Etch with programs that share no code with it, or use its pages like a visitor.

| Task | What it checks | Needs |
| --- | --- | --- |
| `test` | Distances against exact fractions, routes against an exhaustive search, scans against a walk through the contacts, and the output of all examples against `tests/golden` | |
| `oracle` | 14 boards in KiCad: its design rule check, its netlist, every Gerber plot, drill hits and part positions, and the way back after KiCad saved them. Also faults that both have to find | Python, KiCad 10 |
| `test-pages` | The pages that Etch writes, and the decoder module | Node, Chromium |
| `test-site` | The website: dragging with mouse and finger, the editor, hostile links, and that its ZIP equals the one of the program | Node, Chromium |
| `test-library` | The WebAssembly library gives what the program prints | Node |
| `guides` | Every command of the README and these guides | |

`tests/golden/commands` lists the recorded commands. After a change that is meant, `mise run golden` records them again, and Git shows what changed. `CHROMIUM` names another browser.

The tests cover the format and the geometry. They cannot say whether a circuit works or whether a factory accepts a board.

[All guides](README.md)
