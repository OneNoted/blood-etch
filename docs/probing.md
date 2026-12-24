# Bare-board comparisons

Run from the repository root. All supplied logs are synthetic. Test one unpowered, unpopulated specimen at a time.

## Plan bare-board contacts

```sh
build/etch probe sites examples/lantern.etch --side front --tip 0.2 --error 0.05
build/etch probe plan examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires
build/etch probe map examples/lantern.etch examples/lantern.jig --side back --wires examples/lantern.wires -o back.svg
```

`probe sites BOARD` shows candidate centers on exposed named pads. `--tip` is the circular contact diameter and `--error` a radial registration allowance. The full disk of diameter `tip + 2 × error` must stay on the mask opening and off every bore. Exact tangency passes. Etch tries a surface center and distinct cardinal offsets at the allowable extent. On a plated ring it tries four directions at the midpoint of the allowable integer-micron radius interval, rounded down. Vias and traces have no probe openings.

A jig file starts with `fixture NAME F|B|both TIP ERROR PITCH`. The name must match the layout. PITCH is the nominal minimum center spacing on a single face, at least the registered disk diameter. Optional statements follow.

- `contact REF.PIN F|B C|N|E|S|W` locks a site. Directions use **front coordinates on either face**. North decreases Y.
- `exclude F|B X Y DIAMETER` keeps registered disks outside a circular area on one face.

`probe plan` assigns one probe per named pad after a full layout check. Probe IDs follow source pad order from one. Both coordinates are in the front frame. Use `view_x_mm` instead of X for a mirrored underside. `probe map` prints viewed cross centers and a separate numbered key. Check the 20 mm gauge and disable print scaling. Crosses specify no hole size.

The search covers discrete sites only. It stops at 128 pads, 64 exclusions, 4,096 branches or one million bore or pitch comparisons. No solution means the given menu could not meet these constraints. An exhausted budget is inconclusive. The model omits components, moving mechanics, individual spring tolerances, material and contact behavior. The tests compare small fixtures with an exhaustive search.

## Record bare-board observations

```sh
build/etch probe sequence examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires
build/etch probe sheet examples/lantern.etch examples/lantern.jig --wires examples/lantern.wires -o bench.html
build/etch probe pending examples/lantern.etch examples/lantern.jig examples/lantern.readings
build/etch probe grade examples/lantern.etch examples/lantern.jig examples/lantern.readings
```

Open `bench.html` locally. Record observed states using J and A, move with the arrow keys, clear mistakes, save and resume the downloaded sheet. It hides expected outcomes and only resumes files using its scheduled pairs. Save before closing and check the download. There is no automatic storage or instrument interface.

For hand-written logs, begin with `observe NAME` and enter one `join REF.PIN REF.PIN` or `apart REF.PIN REF.PIN` per observed pair. Use consistent binary criteria on an unpowered, unpopulated board and keep each board revision, fixture and specimen separate. Files check board name and pad identifiers only. Probe numbers follow the current fixture.

The supplied synthetic log is intentionally incomplete. Expect exit 1 with 112 unresolved pairs. `probe grade` accepts alternative pairs, propagates joins and tests separation between connected groups. It returns 0 only for a complete match, 1 for a mismatch or incomplete observations and 2 for invalid logs, including inconsistent evidence. Mismatches count terminal pairs, including inferred pairs. `probe pending` plans a minimum completion assuming all remaining tests agree with the design. Both `probe pending` and `probe sequence` include expected outcomes. Keep those distinct from readings.

Run `mise run test-pages` for a Chromium test of recording, downloading, resuming and grading.

[Back to Etch](../README.md)
