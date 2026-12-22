from collections import defaultdict
from csv import DictReader
from itertools import combinations
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory
from oracle import run


def table(text):
    return list(DictReader(text.strip().splitlines(), delimiter="\t"))


def groups(pins, pairs):
    graph = defaultdict(set)
    for a, b in pairs:
        graph[a].add(b)
        graph[b].add(a)
    unseen = set(pins)
    result = {}
    while unseen:
        start = unseen.pop()
        stack = [start]
        while stack:
            a = stack.pop()
            result[a] = start
            for b in graph[a] & unseen:
                stack.append(b)
                unseen.remove(b)
    return result


def compare(name, path):
    board = Path("examples", name + ".etch")
    jig = board.with_suffix(".jig")
    wires = board.with_suffix(".wires")
    pins = {}
    for line in wires.read_text().splitlines():
        net, *ends = line.split()
        pins.update(dict.fromkeys(ends, net))
    planned = table(run(0, "sequence", board, jig, wires))
    nets = set(pins.values())
    isolation = set(combinations(sorted(nets), 2))
    assert len(planned) == len(pins) - len(nets) + len(isolation)
    previous = None
    joined = []
    for step in planned:
        a, b = step["pin_left"], step["pin_right"]
        if step["expect"] == "join":
            assert pins[a] == pins[b]
            joined.append((a, b))
        else:
            isolation.remove(tuple(sorted((pins[a], pins[b]))))
            assert previous and any(previous[key] == step[key] for key in ["left", "right"])
        previous = step
    assert not isolation
    assert len(set(groups(pins, joined).values())) == len(nets)
    random = Random(2471)
    pairs = list(combinations(pins, 2))
    for n in [0, 3, 10, len(pairs) // 3, len(pairs)]:
        random.shuffle(pairs)
        observed = pairs[:n]
        selected = [(a, b) for a, b in observed if pins[a] == pins[b]]
        links = groups(pins, selected)
        apart = {tuple(sorted((pins[a], pins[b]))) for a, b in observed if pins[a] != pins[b]}
        missing = len(set(links.values())) - len(nets) + len(nets)*(len(nets)-1)//2 - len(apart)
        text = f"observe {name.title()}\n"
        for a, b in observed:
            op = "join" if pins[a] == pins[b] else "apart"
            text += f"{op} {b} {a}\n"
        path.write_text(text)
        rows = table(run(0, "pending", board, jig, path, wires))
        assert len(rows) == missing
        initial = run(int(bool(missing)), "grade", board, jig, path, wires)
        assert ("INCOMPLETE" in initial) == bool(missing)
        for row in rows:
            a, b = row["pin_left"], row["pin_right"]
            assert (a, b) not in observed and (b, a) not in observed
            text += f"{row['expect']} {a} {b}\n"
        path.write_text(text)
        assert f"{len(pairs)} confirmed" in run(0, "grade", board, jig, path, wires)
    net = next(net for net in sorted(nets) if list(pins.values()).count(net) >= 3)
    a, b, c = [pin for pin in pins if pins[pin] == net][:3]
    d = next(pin for pin in pins if pins[pin] != net)
    path.write_text(f"observe {name.title()}\njoin {a} {b}\njoin {b} {d}\napart {a} {c}\n")
    assert "2 open, 2 short" in run(1, "grade", board, jig, path, wires)
    assert "FAIL" in run(1, "pending", board, jig, path, wires)
    path.write_text(path.read_text() + f"join {c} {d}\n")
    assert "contradicts" in run(2, "grade", board, jig, path, wires)


with TemporaryDirectory() as work:
    for name in ("lantern", "beacon"):
        compare(name, Path(work, "example.readings"))
print("Verified continuity, held leads, isolation, partial partitions, minimum completions and contradictions")
