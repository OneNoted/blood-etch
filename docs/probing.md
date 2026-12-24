# Probing

Before you solder anything, you can measure whether a bare board has the connections it should have. Etch plans where probes can touch, in which order to compare pins, and grades what you found.

All measurements in the examples are made up. Work on a board without parts and without power.

## Plan the probes

```sh
etch probe sites examples/lantern.etch --side front --tip 0.2 --error 0.05
etch probe plan examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires
etch probe map examples/lantern.etch examples/lantern.jig --side back --wires examples/lantern.wires -o back.svg
```

`sites` lists where a tip of this diameter can touch each pad without leaving the opening in the solder mask or slipping into a hole, even if it is off by the error. `plan` picks one place for every pin, following a jig file:

```text
fixture Lantern both 0.2 0.05 2.2
contact J1.1 B W
exclude F 6 12 0.35
```

- `fixture NAME F|B|both TIP ERROR PITCH`: the probes, and how close two of them may be on one side
- `contact REF.PIN F|B C|N|E|S|W`: use this side and the center, or the edge in this direction as seen from the front
- `exclude F|B X Y DIAMETER`: keep this circle free, for a screw or a pin

`map` draws the points at full size, with a bar of 20 mm to check the print.

The search looks at up to 128 pads and gives up after 4,096 attempts. It knows nothing about springs, plates or components.

## Measure and grade

```sh
etch probe sequence examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires
etch probe sheet examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires -o bench.html
etch probe grade examples/lantern.etch examples/lantern.jig examples/lantern.readings
etch probe pending examples/lantern.etch examples/lantern.jig examples/lantern.readings
```

`sequence` lists the pairs to compare and what to expect. `sheet` writes a page for the bench that asks for one pair after the other without telling you the expected answer. Press `J` for joined and `A` for apart, then save the file.

You can also write the readings by hand:

```text
observe Lantern
join J1.1 R1.2
apart J1.1 J1.2
```

`grade` compares them with the nets. Joined pins form groups, so not every pair has to be measured. It exits with 0 only if everything is covered and right. The example is incomplete on purpose, and `pending` lists what is missing.

[All guides](README.md)
