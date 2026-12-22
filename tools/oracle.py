from collections import Counter
from dataclasses import dataclass
from fractions import Fraction
from itertools import combinations
from pathlib import Path
from random import Random
import re
import subprocess
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET


def run(expected, *args):
    result = subprocess.run(["transfusion", "run", "--", *args], text=True, capture_output=True)
    assert result.returncode == expected, (args, result)
    return result.stdout + result.stderr


def difference(a, b):
    return a[0] - b[0], a[1] - b[1]


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1]


def det(a, b):
    return a[0] * b[1] - a[1] * b[0]


def distance_to_line(p, a, direction):
    v = difference(p, a)
    norm = dot(direction, direction)
    if norm == 0:
        return dot(v, v)
    t = min(1, max(0, Fraction(dot(v, direction), norm)))
    nearest = (a[0] + t * direction[0], a[1] + t * direction[1])
    offset = difference(p, nearest)
    return dot(offset, offset)


def distance_squared(a, b):
    u = difference(a.end, a.start)
    v = difference(b.end, b.start)
    w = difference(b.start, a.start)
    denominator = det(u, v)
    if denominator:
        s = Fraction(det(w, v), denominator)
        t = Fraction(det(w, u), denominator)
        if 0 <= t <= 1 and 0 <= s <= 1:
            return 0
    return min(
        distance_to_line(a.start, b.start, v),
        distance_to_line(a.end, b.start, v),
        distance_to_line(b.start, a.start, u),
        distance_to_line(b.end, a.start, u),
    )


def mm(n):
    return f"{n // 1000}.{n % 1000:03d}"


@dataclass
class Shape:
    line: int
    net: str
    layer: str
    start: tuple[int, int]
    end: tuple[int, int]
    width: int
    drill: int

    def statement(self):
        x, y = map(mm, self.start)
        if self.drill:
            return f"via {self.net} {x} {y} {mm(self.width)} {mm(self.drill)}"
        u, v = map(mm, self.end)
        return f"track {self.net} {self.layer} {mm(self.width)} {x} {y} {u} {v}"


def random_shape(rng, line):
    p = (rng.randrange(20, 70) * 200, rng.randrange(20, 70) * 200)
    net = rng.choice("ABC")
    if rng.random() < 0.3:
        return Shape(line, net, "*", p, p, rng.randrange(950, 2000), rng.randrange(300, 650))
    dx, dy = rng.choice([(1, 0), (0, 1), (1, 1), (1, -1)])
    length = rng.choice([-1, 1]) * rng.randrange(1, 15) * 200
    q = (p[0] + dx * length, p[1] + dy * length)
    return Shape(line, net, rng.choice("FB"), p, q, rng.randrange(200, 1250), 0)


def expected_diagnostics(shapes):
    errors = Counter()
    for a, b in combinations(shapes, 2):
        if {a.layer, b.layer} == {"F", "B"}:
            continue
        d = distance_squared(a, b)
        if a.drill and b.drill and d < (Fraction(a.drill + b.drill, 2) + 200) ** 2:
            errors["web", a.line, b.line] += 1
        if a.net == b.net:
            continue
        radius = Fraction(a.width + b.width, 2)
        if d <= radius**2:
            errors["short", a.line, b.line] += 1
        elif d < (radius + 200) ** 2:
            errors["clearance", a.line, b.line] += 1
    return errors


def actual_diagnostics(text):
    errors = Counter()
    for match in re.finditer(r"\[(\w+)\].*\n  line (\d+) .*\n  line (\d+) ", text):
        code, first, second = match.groups()
        errors[(code, *sorted((int(first), int(second))))] += 1
    assert errors.total() == int(re.search(r"(\d+) violations", text).group(1)), text
    return errors


def campaign(path):
    rng = Random(84902)
    totals = Counter()
    for trial in range(40):
        shapes = [random_shape(rng, i + 5) for i in range(24)]
        lines = ["board Oracle 20 20", "net A", "net B", "net C"]
        path.write_text("\n".join(lines + [s.statement() for s in shapes]))
        expected = expected_diagnostics(shapes)
        assert expected.total() <= 64
        actual = actual_diagnostics(run(int(bool(expected)), "rules", path))
        assert actual == expected, (trial, expected - actual, actual - expected)
        for (code, _, _), count in actual.items():
            totals[code] += count
    assert set(totals) == {"web", "short", "clearance"}
    print("11,040 copper pairs against rational geometry", dict(totals))


def workflow(folder):
    source = Path("examples/bridge.etch")
    assert "0 violations" in run(0, "check", source)
    assert "J1.2 J2.3" in run(0, "islands", source)
    draft = folder / "draft.etch"
    draft.write_text(source.read_text().replace("track DATA B", "track DATA F"))
    assert "[short]" in run(1, "check", draft)
    draft.write_text(source.read_text().replace("track DATA B", "track Other B"))
    assert "undeclared net" in run(2, "check", draft)
    draft.write_text("board A 2 2\nnet A\n" + "via A 1 1 1 0.4\n" * 260)
    assert "32768 nearby" in run(2, "rules", draft)
    output = folder / "top.svg"
    run(0, "svg", source, output, "front")
    assert len(ET.parse(output).findall(".//{*}path")) == 4
    before = output.read_bytes()
    run(3, "svg", source, output, "back")
    assert output.read_bytes() == before
    print("CLI diagnostics, exit codes, SVG and output preservation passed")


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        workflow(Path(temp))
        campaign(Path(temp) / "random.etch")
