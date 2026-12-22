from fractions import Fraction
from itertools import product
import json
from random import Random
import subprocess

from land_geometry import separation_squared


def feature(rng):
    x, y = rng.randrange(-1600, 1600), rng.randrange(-1600, 1600)
    width = rng.randrange(200, 2001)
    kind = rng.randrange(4)
    if kind == 0:
        dx, dy = rng.choice([(1, 0), (0, 1), (-1, 1), (1, 1)])
        n = rng.randrange(10, 2500)
        end = x + dx * n, y + dy * n
        return [x, y, *end, width, 0, 0], [(x, y), end], width
    if kind == 1:
        return [x, y, x, y, width, 0, 0], [(x, y)], width
    height = rng.randrange(200, 2001)
    rect = kind == 2
    diameter = 0 if rect else min(width, height)
    u, v = Fraction(width - diameter, 2), Fraction(height - diameter, 2)
    corners = list(product([x - u, x + u], [y - v, y + v]))
    return [x, y, x, y, width, height, int(rect)], corners, diameter


def pairs():
    rng = Random(9348)
    for _ in range(4000):
        first, a, width = feature(rng)
        second, b, diameter = feature(rng)
        gap = rng.randrange(1, 750)
        d = 4 * separation_squared(a, b)
        flag = 2 if d <= (width + diameter)**2 else int(d < (width + diameter + 2 * gap)**2)
        yield first, second, gap, flag


def place(side, angle):
    center = complex(12000, 17000)
    records = []
    for local, w, h in [(1207-2001j, 913, 511), (-2003+105j, 1500, 0), (801-347j, 0, 0)]:
        if side == 2:
            local = -local.conjugate()
        at = center + local * (1j ** (angle // 90))
        layer = side if h else (3 if w else 0)
        if h and angle % 180:
            w, h = h, w
        records.extend([int(at.real), int(at.imag), w, h, layer])
    return records


def transforms():
    poses = list(product((1, 2), (0, 90, 180, 270)))
    for old, new in product(poses, repeat=2):
        frame = [12000, 17000, *old, 12000, 17000, *new]
        yield frame, place(*old), place(*new)


if __name__ == "__main__":
    data = {"pairs": list(pairs()), "poses": list(transforms())}
    subprocess.run(["node", "tools/live.mjs"], input=json.dumps(data), text=True, check=True)
