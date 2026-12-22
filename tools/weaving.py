from heapq import heappop, heappush
from itertools import product
import math
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run
from pathfinding import SOURCE, TARGET, clear


def via_allowed(at, blocked):
    return at not in blocked and min(math.dist(at, SOURCE), math.dist(at, TARGET)) >= 1.1


def optimum(faces, penalty):
    done = set()
    heap = [(0, SOURCE, 0)]
    while heap:
        cost, a, face = heappop(heap)
        if a == TARGET and face == 1:
            return cost
        if (a, face) in done:
            continue
        done.add((a, face))
        for dx, dy in product([-1, 0, 1], repeat=2):
            b = a[0] + dx, a[1] + dy
            if (b, face) in done or not clear(a, b, faces[face]):
                continue
            heappush(heap, (cost + (1414 if dx and dy else 1000), b, face))
        if via_allowed(a, faces[1 - face]):
            heappush(heap, (cost + penalty, a, 1 - face))
    return None


def follow(text, faces, penalty):
    at = SOURCE
    face = 0
    cost = 0
    for line in text.splitlines():
        if line.startswith("via "):
            _, signal, x, y, width, hole = line.split()
            assert (signal, width, hole) == ("S", "1", "0.4")
            assert at == (int(x), int(y))
            assert via_allowed(at, faces[1 - face])
            face = 1 - face
            cost += penalty
            continue
        _, signal, layer, width, x, y, u, v = line.split()
        assert (signal, layer, width) == ("S", "FB"[face], "1")
        assert at == (int(x), int(y))
        dx, dy = int(u) - at[0], int(v) - at[1]
        steps = max(abs(dx), abs(dy))
        assert steps > 0 and dx % steps == 0 and dy % steps == 0
        for _ in range(steps):
            b = at[0] + dx // steps, at[1] + dy // steps
            assert clear(at, b, faces[face])
            cost += 1414 if dx and dy else 1000
            at = b
    assert at == TARGET and face == 1
    return cost


def layer_campaign(work):
    rng = Random(829)
    points = [p for p in product(range(1, 12), repeat=2) if p not in (SOURCE, TARGET)]
    path = work / "test.etch"
    for trial in range(16):
        penalty = 1 + trial % 4
        head = f"board Test 12 12\nrules 0.2 0.5 0.2 0.3 0.15\nrouter 1 0.4 {penalty}\n"
        head += "net S\nnet M\nfootprint Port\nland 1 0 0 0.8 0.8 oval off\nend\n"
        head += "place A Port X F 1 1 0 S\nplace B Port X B 11 11 0 S\n"
        head += "footprint Block\nland 1 0 0 0.6 0.6 oval off\nend\n"
        faces = [set(rng.sample(points, trial + 10)), set(rng.sample(points, 25 - trial))]
        for label, blocks in zip("FB", faces):
            for i, (x, y) in enumerate(sorted(blocks)):
                head += f"place {label}{i} Block T {label} {x} {y} 0 M\n"
        path.write_text(head)
        best = optimum(faces, penalty * 1000)
        text = run(0 if best is not None else 2, "path", path, "both", "1", "1", "A.1", "B.1")
        if best is None:
            assert "no path" in text
        else:
            assert follow(text, faces, penalty * 1000) == best
    print("16 two-layer searches agreed with independent Dijkstra costs")


def routes(shop):
    loom = Path("examples/loom.etch")
    keypad = shop.path / "bare.etch"
    keypad.write_text(Path("examples/keys.etch").read_text().split("node A")[0])
    for name, source, order, count in (("loom", loom, "best", 8), ("keys", keypad, "nets", 36)):
        routed = shop.path / f"{name}.etch"
        original = source.read_text()
        text = run(0, "weave", source, "0.3", "0.5", routed, order)
        assert f"{count} paths" in text
        assert routed.read_text().startswith(original)
        run(0, "check", routed, f"examples/{name}.wires")
        board = shop.export(routed)
        report = shop.drc(board)
        assert report["violations"] == report["unconnected_items"] == [], report
        if name == "loom":
            stats = shop.stats(board)
            assert stats["vias"]["through"] == 8
            assert all("(size 0.85)" in row for row in board.read_text().splitlines() if row.strip().startswith("(via "))
        print(name, "passed batch connectivity and KiCad DRC")
    blocked = shop.path / "fail.etch"
    blocked.write_text(loom.read_text() + "length A 10\n")
    output = shop.path / "partial.etch"
    assert "[length]" in run(1, "weave", blocked, "0.3", "0.5", output, "best")
    assert not output.exists()


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        layer_campaign(Path(work))
        routes(Workshop(work))
