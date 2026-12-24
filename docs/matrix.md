# Keypads and scanning

Run the commands from the repository root. Start with Relay for diode isolation or Pocket for direct-contact ambiguity.

## Build a keypad

```sh
build/etch keypad board examples/relay.matrix -o relay.etch
build/etch keypad wires examples/relay.matrix -o relay.wires
build/etch keypad map relay.etch examples/relay.matrix
build/etch keypad overlay relay.etch examples/relay.matrix -o front.svg
build/etch view relay.etch --wires relay.wires -o relay.html
build/etch probe plan relay.etch examples/relay.jig --wires relay.wires
```

Write `matrix NAME plain|isolated PITCH_X PITCH_Y` and two to six `row` lines of two to six keys each. Use unique labels of one to four uppercase letters or digits and `-` for an absent position. Every row and column needs a key. Pitches are 16 to 25 mm. See [Relay](../examples/relay.matrix) and [Compass](../examples/compass.matrix).

A key at row 2 column 3 uses SW23, with terminals 2 and 4 tied to column C3 on J2.3. In plain mode terminals 1 and 3 go to R2 on J1.2. In isolated mode they go to D23.A and the cathode D23.K goes to R2. The silkscreen bar marks the cathode. Both headers are on 2.54 mm centers. These low-voltage examples assume ideal normally open contacts. Check the switch contact pairs, package dimensions, diode behavior and electronics independently.

`keypad map` and `keypad overlay` verify board name and recipe pin assignments, using actual front placement anchors with the supplied recipe labels. Keep the correct revision. Changed labels alone cannot be detected from wiring. The 12 mm circles are paper guides. Print at 100% and check the scale. `mise run oracle` checks the generated boards with KiCad.

## Exercise the matrix

Build `relay.etch` as above. All scan commands verify the board against its recipe.

```sh
build/etch keypad scan relay.etch examples/relay.matrix 7 4 5
build/etch keypad ghosts relay.etch examples/relay.matrix
build/etch keypad trials relay.etch examples/relay.matrix
build/etch keypad scan relay.etch examples/relay.matrix 7 4 5 --fault reverse:4
build/etch keypad diagnose relay.etch examples/relay.matrix examples/relay.samples
```

Assume one low row at a time, other row pins floating, columns with pull-ups, ideal contacts and ideal diodes. A 1 means sensed low. `keypad ghosts` lists minimum three-contact return paths including empty intersections. `keypad scan` takes a fault with `--fault`. Use `open:KEY`, `stuck:KEY`, `reverse:KEY`, `bypass:KEY`, `row:R1` or `column:C1`. Only isolated layouts support diode faults. The last two commands deliberately exit 1. The synthetic scans identify a reversed diode at key 4.

For `keypad diagnose`, start a log with `samples NAME`. Write `read 1100/0100/0000/0000 7 4 5` for rows from top to bottom, columns left to right, then all pressed key labels. Omit labels for idle. Up to 512 distinct chords. Keep holes in the bit strings. `keypad trials` suggests idle, solo and return checks with ideal readings. A dash in that table stands for idle. Labels and bit polarity must match the current specimen.

Diagnosis exits 0 only for a unique healthy match in this model. An ambiguous set gives a next chord when available. It minimizes the worst remaining group among the planned vectors. Analog thresholds, timing, bounce, wiring mistakes and multiple faults can invalidate these predictions. The tests compare the scan with a walk through the contacts.

## Read raw matrix frames

```sh
build/etch keypad board examples/pocket.matrix -o pocket.etch
build/etch keypad decode pocket.etch examples/pocket.matrix 110/110
build/etch keypad replay pocket.etch examples/pocket.matrix examples/pocket.capture
build/etch keypad decoder pocket.etch examples/pocket.matrix --settle 5 --gap 7 -o pocket.mjs
```

The first reading uniquely identifies UP, LT and DN despite a low at an empty position. The synthetic capture includes ambiguity and a gap, so `keypad replay` returns 1. See [key decoding and timed replay](decoder.md) for exact counts, event semantics and live WebAssembly integration.

## Trace a key chord offline

```sh
build/etch keypad lab relay.etch examples/relay.matrix -o lab.html
build/etch keypad scan relay.etch examples/relay.matrix 7 4 5 --fault reverse:4 --paths
```

Open `lab.html` locally. Tap 7, 4 and 5, select `reverse 4` and choose the R1 C2 reading. Inspect the conducting path to the extra 8. The diagram highlights entire nets including branches. It follows the low signal from row to column, opposite conventional current. Keycaps cover the actual switch centers. Toggle with Enter or Space and use Release all to clear.

Capture one simulated sample or the full set of diagnostic vectors. Each scenario keeps its own samples in memory until you close or reload the page. Download `Relay-simulation.samples` to use with `keypad diagnose`. Run `mise run test-pages` with Chromium for an offline browser check.

[Back to Etch](../README.md)
