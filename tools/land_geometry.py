from collections import Counter
from fractions import Fraction
from itertools import combinations, product
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from oracle import actual_diagnostics, det, difference, distance_to_line, mm, random_shape, run


def chain(points):
    hull = []
    for p in points:
        while len(hull) >= 2 and det(difference(hull[-1], hull[-2]), difference(p, hull[-2])) <= 0:
            hull.pop()
        hull.append(p)
    return hull


def separation_squared(first, second):
    points = sorted({difference(a, b) for a, b in product(first, second)})
    if len(points) == 1:
        x, y = points[0]
        return x * x + y * y
    hull = chain(points)[:-1] + chain(reversed(points))[:-1]
    edges = list(zip(hull, hull[1:] + hull[:1]))
    if len(hull) > 2 and all(det(a, b) >= 0 for a, b in edges):
        return 0
    return min(distance_to_line((0, 0), a, difference(b, a)) for a, b in edges)


def campaign(path):
    rng = Random(10709)
    results = Counter()
    for trial in range(20):
        lines = ["board Oracle 20 20", "net A", "net B", "net C"]
        items = []
        for i in range(20):
            if i % 3 == 2:
                s = random_shape(rng, len(lines) + 1)
                lines.append(s.statement())
                items.append((s.line, s.layer, s.net, [s.start, s.end], s.width, s.drill))
                continue
            w, h = rng.randrange(200, 2000), rng.randrange(200, 2000)
            x, y = rng.randrange(4000, 14000), rng.randrange(4000, 14000)
            shape = "rect" if i % 3 == 0 else "oval"
            side = rng.choice("FB")
            net = rng.choice("ABC")
            angle = 90 * rng.randrange(4)
            lines.extend([f"footprint S{i}", f"land 1 0 0 {mm(w)} {mm(h)} {shape}", "end"])
            lines.append(f"place J{i} S{i} Part {side} {mm(x)} {mm(y)} {angle} {net}")
            if angle % 180:
                w, h = h, w
            diameter = 0 if shape == "rect" else min(w, h)
            u, v = Fraction(w - diameter, 2), Fraction(h - diameter, 2)
            vertices = list(product([x - u, x + u], [y - v, y + v]))
            items.append((len(lines), side, net, vertices, diameter, 0))
        errors = Counter()
        for (i, face, net, a, w, drill), (j, other, signal, b, d, bore) in combinations(items, 2):
            if {face, other} == {"F", "B"}:
                continue
            gap = 4 * separation_squared(a, b)
            if drill and bore and gap < (drill + bore + 400) ** 2:
                errors["web", i, j] += 1
            if net == signal:
                continue
            if gap <= (w + d) ** 2:
                errors["short", i, j] += 1
            elif gap < (w + d + 400) ** 2:
                errors["clearance", i, j] += 1
        path.write_text("\n".join(lines))
        actual = actual_diagnostics(run(int(bool(errors)), "rules", path))
        assert actual == errors, (trial, errors - actual, actual - errors)
        for (code, _, _), count in actual.items():
            results[code] += count
    print("3,800 mixed land pairs against convex hull distances", dict(results))


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        campaign(Path(work) / "mixed.etch")
