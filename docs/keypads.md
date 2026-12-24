# Keypads

A recipe of a few lines becomes a routed keypad with switches, diodes, headers and mounting holes. Then you can simulate how a controller scans it, and what happens when something on it is broken.

[The keypad on the website](https://onenoted.github.io/blood-etch/#keypad) runs the same recipe.

## Write a recipe

```text
matrix Relay isolated 19.05 19.05
row 7 8 9 UP
row 4 5 6 DN
row 1 2 3 ESC
row - 0 DEL GO
```

`matrix NAME plain|isolated PITCH_X PITCH_Y` is followed by two to six rows with two to six keys. A label has one to four capitals or digits, `-` leaves a place empty. `isolated` puts a diode next to every switch, `plain` does without. The pitch is 16 to 25 mm; 19.05 mm is the usual distance of keyboard keys.

```sh
etch keypad board examples/relay.matrix -o relay.etch
etch keypad wires examples/relay.matrix -o relay.wires
etch keypad map relay.etch examples/relay.matrix
etch keypad overlay relay.etch examples/relay.matrix -o front.svg
etch check relay.etch --wires relay.wires
```

The key in row 2, column 3 is SW23 with diode D23. Rows go to J1, columns to J2. `overlay` draws a paper template for the keys, to print at 100 percent. The board is an ordinary [layout file](layout.md), so everything else works with it. Compare the footprint of the switch with the part you buy.

## Press keys

```sh
etch keypad lab relay.etch examples/relay.matrix -o lab.html
etch keypad scan relay.etch examples/relay.matrix 7 4 5
etch keypad scan relay.etch examples/relay.matrix 7 4 5 --fault reverse:4 --paths
```

The controller pulls one row low at a time and reads which columns become low. With all diodes in place, 7, 4 and 5 read as 7, 4 and 5. With the diode of 4 the wrong way round, 4 disappears and 8 appears, and `--paths` shows how the signal got there.

Faults are `open:KEY`, `stuck:KEY`, `reverse:KEY`, `bypass:KEY` (the diode conducts both ways), `row:R1` and `column:C1`. A scan with a wrong key exits with 1.

## Find ghosts

```sh
etch keypad board examples/compass.matrix -o compass.etch
etch keypad ghosts compass.etch examples/compass.matrix
```

Without diodes, three keys at the corners of a rectangle also close the fourth corner. `ghosts` lists all such chords, also those that end at an empty place.

## Find the fault

```sh
etch keypad trials relay.etch examples/relay.matrix
etch keypad diagnose relay.etch examples/relay.matrix examples/relay.samples
```

`trials` lists chords to press on a real keypad, and what should be read. Write down what you do read:

```text
samples Relay
read 1100/0100/0000/0000 7 4 5
```

Rows go from top to bottom and columns from left to right, 1 means low, and the pressed keys follow. `diagnose` compares up to 512 such lines with every single fault it knows and says which ones explain them. If several do, it names the chord that tells them apart best. The example finds the reversed diode of key 4.

## What the simulation leaves out

Contacts and diodes are ideal, one row is low at a time, the other rows float and the columns have pull-ups. Bouncing, voltage drops and two faults at once can give other readings.

Reading keys from a live matrix is described in the [decoder guide](decoder.md).

[All guides](README.md)
