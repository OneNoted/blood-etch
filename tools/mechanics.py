from pathlib import Path
import re
from subprocess import check_output
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from audit import production
from interop import Workshop
from oracle import run


SOURCE = Path("examples/tally.etch")
HARDWARE = {"H1": (3, 3), "H2": (53, 3), "H3": (3, 27), "H4": (53, 27)}


def fabrication(shop):
    stem = production(shop, SOURCE)
    board = stem.with_suffix(".kicad_pcb")
    report = shop.drc(board)
    assert report["violations"] == report["unconnected_items"] == []
    result = run(0, "audit", SOURCE, stem, SOURCE.with_suffix(".wires"))
    assert "8/8 files match, 99 matched objects" in result
    drill = stem.with_suffix(".drl").read_text()
    marks = re.search(r"NonPlated,NPTH,ComponentDrill\n(T\d+)C2\.200\n", drill)
    assert marks, drill
    hits = drill.split("\n" + marks[1] + "\n")[1].splitlines()
    coords = [(float(row[1:].split("Y")[0]), -float(row.split("Y")[1])) for row in hits if row.startswith("X")]
    assert sorted(coords) == sorted(HARDWARE.values())
    positions = shop.path / "assembly.csv"
    shop.cli("pcb", "export", "pos", "--format", "csv", "--units", "mm", "--use-drill-file-origin",
             "-o", positions, board)
    placements = [row.split(",")[0].strip('"') for row in positions.read_text().splitlines()[1:]]
    assert sorted(placements) == ["J1", "SW1", "SW2", "SW3", "SW4"], placements
    print("KiCad found four unplated drill hits and five component placements. Tally passed DRC and audit.")


def printable(shop):
    for side in ["front", "back"]:
        plate = shop.path / f"{side}.svg"
        run(0, "template", SOURCE, plate, side)
        tree = ET.parse(plate)
        assert tree.getroot().get("viewBox") == "0 0 140000 110800"
        for name, (x, y) in HARDWARE.items():
            hole = tree.find(f".//*[@id='hole-{name}']")
            if side == "back":
                x = 56 - x
            assert hole.get("transform") == f"translate({x*1000} {y*1000})"
            assert sorted(node.get("r") for node in hole.findall(".//{*}circle")) == ["2200", "5000"]
        pdf = plate.with_suffix(".pdf")
        check_output(["rsvg-convert", "-f", "pdf", "-o", pdf, plate])
        details = check_output(["pdfinfo", pdf], text=True)
        page = re.search(r"Page size:\s+([\d.]+) x ([\d.]+) pts", details)
        for actual, expected in zip(page.groups(), [140, 110.8]):
            assert abs(float(actual) * 25.4 / 72 - expected) < .02, details
        content = check_output(["pdftotext", "-layout", pdf, "-"], text=True)
        assert "Check 20 mm" in content
        for name, (x, y) in HARDWARE.items():
            if side == "back":
                x = 56 - x
            assert re.search(rf"{name}\s+{x}\s+{y}\s+2\.2\s+5\b", content), content
    print("Verified front and back template coordinates and rendered sheet size with librsvg and Poppler.")


def negative(shop):
    source = shop.path / "collision.etch"
    source.write_text(SOURCE.read_text().replace("mount H1 3 3", "mount H1 10 9"))
    assert "[mount]" in run(1, "check", source)
    output = shop.path / "unusable.svg"
    run(1, "template", source, output, "front")
    assert not output.exists()
    board = shop.export(source, "draft")
    kinds = {v["type"] for v in shop.drc(board)["violations"]}
    assert kinds & {"hole_near_hole", "hole_clearance", "drilled_holes_co_located"}, kinds
    print("Both checkers rejected an unplated hole through a switch terminal.")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        fabrication(shop)
        printable(shop)
        negative(shop)
