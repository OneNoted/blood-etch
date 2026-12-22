import csv
from decimal import Decimal
from itertools import combinations, product
from pathlib import Path
from random import Random
import re
from subprocess import check_output
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from audit import production
from interop import Workshop
from oracle import run


def um(x):
    return int(Decimal(x) * 1000)


def distance(a, b):
    return sum((x - y)**2 for x, y in zip(a, b))


def masks(path):
    sizes = {}
    content = path.read_text()
    assert "%FSLAX46Y46*%" in content and "%TF.FilePolarity,Negative*%" in content
    for line in content.splitlines():
        if m := re.fullmatch(r"%ADD(\d+)([CRO]),([\d.]+)(?:X([\d.]+))?\*%", line):
            sizes[m[1]] = m[2], um(m[3]), um(m[4] or m[3])
        elif m := re.fullmatch(r"D(\d+)\*", line):
            tool = sizes[m[1]]
        elif m := re.fullmatch(r"%TO.C,([^*]+)\*%", line):
            owner = m[1]
        elif m := re.fullmatch(r"X(-?\d+)Y(-?\d+)D03\*", line):
            yield owner, int(m[1])//1000, -int(m[2])//1000, tool
        else:
            assert not line.startswith("X"), line


def bores(path):
    tools = {}
    for line in path.read_text().splitlines():
        if m := re.fullmatch(r"T(\d+)C([\d.]+)", line):
            tools[m[1]] = um(m[2])
        elif m := re.fullmatch(r"T(\d+)", line):
            tool = tools[m[1]]
        elif m := re.fullmatch(r"X(-?[\d.]+)Y(-?[\d.]+)", line):
            yield um(m[1]), -um(m[2]), tool
        else:
            assert not line.startswith("X"), line


def contains(shape, x, y, tip):
    ref, cx, cy, (kind, width, height) = shape
    dx, dy = abs(2*(x - cx)), abs(2*(y - cy))
    if kind == "R":
        return dx + tip <= width and dy + tip <= height
    diameter = min(width, height)
    if diameter < tip:
        return False
    return max(0, dx - width + diameter)**2 + max(0, dy - height + diameter)**2 <= (diameter - tip)**2


def plate(svg, expected):
    root = ET.parse(svg).getroot()
    coords = {}
    for target in root.find(".//*[@id='plate']"):
        marker = target.get("id", "")
        if marker.startswith("probe-"):
            p = re.fullmatch(r"translate\((\d+) (\d+)\)", target.get("transform"))
            coords[marker[6:]] = int(p[1]), int(p[2])
    assert coords == expected
    labels = root.findall(".//*[@id='key']//{*}text")
    assert set(node.text for node in labels) == set(coords)
    pdf = svg.with_suffix(".pdf")
    check_output(["rsvg-convert", "-f", "pdf", "-o", pdf, svg])
    page = re.search(r"Page size:\s+([\d.]+) x ([\d.]+) pts", check_output(["pdfinfo", pdf], text=True))
    for k, attr in enumerate(["width","height"]):
        assert abs(float(page[k+1])*25.4/72 - float(root.get(attr)[:-2])) < 0.02
    assert "Check 20 mm" in check_output(["pdftotext", pdf, "-"], text=True)


def validate(shop, name):
    board = Path("examples") / (name + ".etch")
    wires, jig = board.with_suffix(".wires"), board.with_suffix(".jig")
    stem = production(shop, board)
    settings = jig.read_text().splitlines()[0].split()
    tool, error, pitch = map(um, settings[3:])
    disk = tool + 2*error
    width = um(board.read_text().split()[2])
    contacts = list(csv.DictReader(run(0, "fixture", board, jig, wires).splitlines(), delimiter="\t"))
    pins = [pin for line in wires.read_text().splitlines() for pin in line.split()[1:]]
    assert sorted(row["pin"] for row in contacts) == sorted(pins)
    drills = list(bores(stem.with_suffix(".drl")))
    for face, suffix in (("F","gts"), ("B","gbs")):
        selected = [row for row in contacts if row["face"] == face]
        if not selected:
            continue
        art = list(masks(shop.path / f"{name}-{face}_Mask.{suffix}"))
        viewed = {}
        for row in selected:
            x,y = um(row["x_mm"]), um(row["y_mm"])
            vx = x if face == "F" else width-x
            assert um(row["view_x_mm"]) == vx
            viewed[row["probe"]] = vx, y
            assert any(row["pin"].split(".")[0] == item[0] and contains(item,x,y,disk) for item in art)
            assert all(4*distance((x,y),(a,b)) >= (size+disk)**2 for a,b,size in drills)
        for a,b in combinations(viewed.values(), 2):
            assert distance(a,b) >= pitch**2
        svg = shop.path / f"{name}-{face}.svg"
        run(0, "jigmap", board, jig, face, svg, wires)
        plate(svg, viewed)
    print(name, len(contacts), "registered tips fit KiCad masks, clear drill hits and agree with printed maps")


def search(shop):
    rng = Random(213)
    board = shop.path / "cluster.etch"
    board.write_text("""board Cluster 12 12
net N
pad J.1 N 5 5 1.8 1
pad J.2 N 5 7.5 1.8 1
pad J.3 N 7.5 5 1.8 1
pad J.4 N 7.5 7.5 1.8 1
track N F 0.25 5 5 5 7.5 7.5 7.5 7.5 5
""")
    jig = shop.path / "sweep.jig"
    accepted = 0
    centers = list(product((5000,7500), repeat=2))
    directions = dict(N=(0,-700),E=(700,0),S=(0,700),W=(-700,0))
    for _ in range(32):
        pitch = rng.randrange(2000,3800)
        fixed = {i:rng.choice("NESW") for i in range(4) if rng.random()<0.4}
        options = []
        text = f"fixture Cluster F 0.2 0.05 {pitch/1000}\n"
        for i,(x,y) in enumerate(centers):
            if i in fixed:
                text += f"contact J.{i+1} F {fixed[i]}\n"
            options.append([(x+dx,y+dy) for k,(dx,dy) in directions.items() if k in fixed.get(i,"NESW")])
        jig.write_text(text)
        legal = {choice for choice in product(*options) if all(distance(a,b)>=pitch**2 for a,b in combinations(choice,2))}
        result = run(0 if legal else 1, "fixture", board, jig)
        if legal:
            accepted += 1
            rows = csv.DictReader(result.splitlines(), delimiter="\t")
            assert tuple((um(r["x_mm"]),um(r["y_mm"])) for r in rows) in legal
        else:
            assert "pitch" in result
    assert 0 < accepted < 32
    print("32 pitch and lock settings agreed with exhaustive search")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        bench = Workshop(work)
        validate(bench, "beacon")
        validate(bench, "lantern")
        search(bench)
