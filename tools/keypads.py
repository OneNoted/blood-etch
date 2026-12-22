from csv import DictReader
from decimal import Decimal
from pathlib import Path
from random import Random
from subprocess import check_output
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from audit import production, LAYERS
from interop import Workshop
from oracle import run


def build(path, recipe):
    board = path / recipe.with_suffix(".etch").name
    schedule = board.with_suffix(".wires")
    run(0, "matrix", recipe, board)
    run(0, "matrix-wires", recipe, schedule)
    header, *rows = [line.split()[1:] for line in recipe.read_text().splitlines()]
    name, mode, dx, dy = header
    expected = {}
    centers = {}
    for i, row in enumerate(rows, 1):
        for j, key in enumerate(row, 1):
            if key == "-":
                continue
            tag = f"{i}{j}"
            centers[key] = (f"SW{tag}", f"J1.{i}", f"J2.{j}",
                            20+(j-1)*Decimal(dx), 20+(i-1)*Decimal(dy))
            expected[f"J1.{i}"] = f"R{i}"
            expected[f"J2.{j}"] = f"C{j}"
            left = f"R{i}"
            if mode == "isolated":
                left = f"K{tag}"
                expected[f"D{tag}.K"] = f"R{i}"
                expected[f"D{tag}.A"] = left
            for number in range(1, 5):
                expected[f"SW{tag}.{number}"] = left if number % 2 else f"C{j}"
    actual = {}
    for line in schedule.read_text().splitlines():
        net, *pins = line.split()
        actual.update(dict.fromkeys(pins, net))
    assert actual == expected
    run(0, "check", board, schedule)
    keys = DictReader(run(0, "keymap", board, recipe).splitlines(), delimiter="\t")
    result = {k["key"]: (k["ref"], k["row_pin"], k["column_pin"], Decimal(k["x_mm"]), Decimal(k["y_mm"])) for k in keys}
    assert result == centers
    return board, schedule, centers


def full_demo(shop, name):
    recipe = Path("examples", name + ".matrix")
    board, schedule, centers = build(shop.path, recipe)
    overlay = board.with_suffix(".svg")
    run(0, "overlay", board, recipe, overlay)
    image = ET.parse(overlay).getroot()
    for ref, _, _, x, y in centers.values():
        group = image.find(f".//*[@id='{ref}']")
        assert group.attrib["transform"] == f"translate({int(x*1000)} {int(y*1000)})"
    pdf = check_output(["rsvg-convert", "-f", "pdf", overlay])
    content = check_output(["pdftotext", "-", "-"], input=pdf).decode()
    for label in centers:
        assert label in content
    stem = production(shop, board, layers=LAYERS + ",F.SilkS,B.SilkS")
    pcb = stem.with_suffix(".kicad_pcb")
    report = shop.drc(pcb)
    assert report["violations"] == report["unconnected_items"] == [], report
    run(0, "match", board, pcb)
    print(run(0, "audit", board, stem, schedule).splitlines()[0])
    if name == "relay":
        run(0, "fixture", board, recipe.with_suffix(".jig"), schedule)
        run(0, "pack", board, board.with_suffix(".zip"), schedule)


def sweep(path):
    random = Random(4860)
    for i in range(2, 7):
        for j in range(2, 7):
            recipe = path / f"grid{i}{j}.matrix"
            mode = "plain" if (i+j)%2 else "isolated"
            pitch = [random.choice(["16", "16.001", "18.5", "19.05", "25"]) for _ in range(2)]
            lines = [f"matrix Deck {mode} {' '.join(pitch)}"]
            for row in range(i):
                labels = [f"K{row}{col}" if row == 0 or col == 0 or random.random() > 0.4 else "-" for col in range(j)]
                lines.append("row " + " ".join(labels))
            recipe.write_text("\n".join(lines))
            build(path, recipe)


with TemporaryDirectory() as work:
    shop = Workshop(work)
    full_demo(shop, "relay")
    full_demo(shop, "compass")
    sweep(shop.path)
    print("Checked 25 additional header sizes and fractional pitch combinations")
