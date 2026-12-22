from collections import defaultdict
import csv
from io import StringIO
from itertools import combinations
import math
from pathlib import Path
from random import Random
import re
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from interop import Workshop
from oracle import run


def table(action, source):
    return list(csv.DictReader(StringIO(run(0, action, source)), delimiter="\t"))


def kruskal(points, edges):
    groups = {name: name for name in points}
    distances = []
    for u, v in edges:
        a, b = groups[u], groups[v]
        if a == b:
            continue
        groups = {vertex: a if group == b else group for vertex, group in groups.items()}
        distances.append(math.dist(points[u], points[v]))
    assert len(set(groups.values())) == 1
    return sorted(distances)


def verify_tree(source):
    points = defaultdict(dict)
    for pin in table("pins", source):
        points[pin["net"]][pin["ref"] + "." + pin["pin"]] = float(pin["x_mm"]), float(pin["y_mm"])
    tree = defaultdict(list)
    for row in table("airwires", source):
        tree[row["net"]].append((row["from"], row["to"]))
    assert set(tree) == set(points)
    for net, vertices in points.items():
        edges = sorted(combinations(vertices, 2), key=lambda pair: math.dist(*(vertices[v] for v in pair)))
        assert len(tree[net]) == len(vertices) - 1
        assert kruskal(vertices, tree[net]) == kruskal(vertices, edges)


def trees(shop):
    source = shop.path / "pins.etch"
    rng = Random(231)
    for trial in range(20):
        lines = ["board Pins 100 100", "net N"]
        for i, index in enumerate(rng.sample(range(900), 24)):
            x, y = 2 + index % 30 * 3, 2 + index // 30 * 3
            lines.append(f"pad T{i}.1 N {x} {y} 1 0.4")
        source.write_text("\n".join(lines))
        verify_tree(source)
    print("20 independent spanning tree comparisons passed")


def verify_lengths(board, source):
    text = board.read_text()
    nets = {int(i): name for i, name in re.findall(r'\(net (\d+) "([^"]+)"\)', text)}
    lengths = defaultdict(float)
    for line in text.splitlines():
        if line.strip().startswith("(segment "):
            x, y, u, v, width, net = map(float, re.findall(r"[-.\d]+", line.replace(".Cu", "")))
            face = "front" if "F.Cu" in line else "back"
            lengths[nets[net], face] += math.hypot(u - x, v - y)
    for row in table("lengths", source):
        total = 0
        for face in ["front", "back"]:
            actual = lengths[row["net"], face]
            total += actual
            assert abs(float(row[face + "_mm"]) - actual) < 0.000501
        assert abs(float(row["total_mm"]) - total) < 0.000501


def keys(shop):
    source = Path("examples/keys.etch")
    draft = shop.path / "empty.etch"
    draft.write_text(source.read_text().split("route F")[0])
    verify_tree(draft)
    path = shop.path / "keys.svg"
    run(0, "svg", draft, path, "ratsnest")
    assert len(ET.parse(path).findall(".//{*}path")) == 36
    run(0, "check", source, source.with_suffix(".wires"))
    assert not table("airwires", source)
    board = shop.export(source)
    verify_lengths(board, source)
    report = shop.drc(board)
    assert report["unconnected_items"] == report["violations"] == [], report
    stats = shop.stats(board)
    assert stats["pads"]["through_hole"] == 42 and stats["components"]["total"]["total"] == 11
    print("36 airwires resolved on Keys, all six lengths verified, KiCad DRC clean")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        trees(shop)
        keys(shop)
