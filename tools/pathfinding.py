from heapq import heappop, heappush
from itertools import product
import math
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run


SOURCE = 1, 1
TARGET = 11, 11


def clear(a, b, barriers):
    if b in barriers or min(b) < 1 or max(b) > 11:
        return False
    if a[0] != b[0] and a[1] != b[1]:
        return (a[0], b[1]) not in barriers and (b[0], a[1]) not in barriers
    return True


def dijkstra(barriers):
    done = set()
    heap = [(0, SOURCE)]
    while heap:
        distance, a = heappop(heap)
        if a == TARGET:
            return distance
        if a in done:
            continue
        done.add(a)
        for dx, dy in product([-1, 0, 1], repeat=2):
            b = a[0] + dx, a[1] + dy
            if b in done or not clear(a, b, barriers):
                continue
            cost = 1414 if dx and dy else 1000
            heappush(heap, (distance + cost, b))
    return None


def follow(text, barriers):
    at = SOURCE
    total = 0
    for line in text.splitlines():
        op, net, face, width, x, y, u, v = line.split()
        assert (op, net, face, width) == ("track", "S", "F", "1")
        assert at == (int(x), int(y))
        dx, dy = int(u) - at[0], int(v) - at[1]
        steps = max(abs(dx), abs(dy))
        assert steps > 0 and dx % steps == 0 and dy % steps == 0
        for _ in range(steps):
            b = at[0] + dx // steps, at[1] + dy // steps
            assert clear(at, b, barriers)
            total += 1414 if dx and dy else 1000
            at = b
    assert at == TARGET
    return total


def shortest_paths(work):
    rng = Random(60017)
    sites = [
        p for p in product(range(1, 12), repeat=2)
        if min(math.dist(p, SOURCE), math.dist(p, TARGET)) > 1
    ]
    header = "board Test 12 12\nrules 0.2 0.5 0.2 0.3 0.15\nnet S\nnet M\n"
    header += "pad A.1 S 1 1 0.8 0.4\npad B.1 S 11 11 0.8 0.4\n"
    path = work / "test.etch"
    found = 0
    for trial in range(25):
        barriers = set()
        for p in rng.sample(sites, len(sites)):
            if len(barriers) >= trial:
                break
            if all(math.dist(p, other) > 1 for other in barriers):
                barriers.add(p)
        if trial == 24:
            barriers = {(x, 6) for x in range(1, 12, 2)} | {(x, 7) for x in range(2, 12, 2)}
        path.write_text(header + "".join(f"via M {x} {y} 0.6 0.3\n" for x, y in sorted(barriers)))
        best = dijkstra(barriers)
        text = run(2 if best is None else 0, "path", path, "F", "1", "1", "A.1", "B.1")
        if best is None:
            assert "no path" in text, text
        else:
            assert follow(text, barriers) == best
            found += 1
    assert 0 < found < 25
    print(f"Dijkstra verified {found} optimal routes and {25 - found} blocked cases")


def slalom(shop):
    source = Path("examples/slalom.etch")
    snapshot = source.read_bytes()
    routed = shop.path / "routed.etch"
    args = ("path", source, "F", "0.3", "0.5", "J1.1", "J2.1")
    preview = run(0, *args)
    assert preview.count("track S") >= 8
    run(0, *args, routed)
    assert routed.read_text().endswith(preview)
    run(3, *args, routed)
    assert source.read_bytes() == snapshot
    run(0, "check", routed, source.with_suffix(".wires"))
    drc = shop.drc(shop.export(routed))
    assert not drc["violations"] and not drc["unconnected_items"], drc
    impossible = shop.path / "impossible.etch"
    run(2, "path", source, "F", "0.3", "0.001", "J1.1", "J2.1", impossible)
    assert not impossible.exists()
    print("Off-grid route passed source, preservation, budget and KiCad checks")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shortest_paths(Path(work))
        slalom(Workshop(work))
