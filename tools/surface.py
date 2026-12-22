from collections import Counter
import csv
from decimal import Decimal
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from interop import Workshop
from oracle import run


def positions(path):
    with path.open(newline="") as stream:
        return {
            (row["Ref"], row["Val"], row["Package"], row["Side"],
             Decimal(row["PosX"]), Decimal(row["PosY"]), Decimal(row["Rot"]))
            for row in csv.DictReader(stream)
        }


def flash_list(path):
    apertures = {}
    flashes = Counter()
    active = None
    content = path.read_text()
    assert "%FSLAX46Y46*%" in content and "%MOMM*%" in content and "M02*" in content
    for line in content.splitlines():
        add = re.fullmatch(r"%ADD(\d+)([RO]),([\d.]+)X([\d.]+)\*%", line)
        select = re.fullmatch(r"D(\d+)\*", line)
        flash = re.fullmatch(r"X(-?\d+)Y(-?\d+)D03\*", line)
        if add:
            code, form, w, h = add.groups()
            apertures[code] = (form, Decimal(w) * 1000000, Decimal(h) * 1000000)
        elif select:
            active = apertures[select[1]]
        elif flash:
            flashes[int(flash[1]), -int(flash[2]), *active] += 1
        else:
            assert not line.startswith("X"), line
    return flashes


def proof_openings(path):
    drawing = ET.parse(path)
    openings = Counter()
    for rect in drawing.findall(".//{*}rect"):
        x, y, w, h = [int(rect.get(n)) * 500 for n in ("x", "y", "width", "height")]
        if rect.get("rx") is not None:
            assert int(rect.get("rx")) * 1000 == min(w, h)
        shape = "R" if "rx" not in rect.attrib else "O"
        openings[x + w // 2, y + h // 2, shape, w, h] += 1
    return openings


def compare(shop):
    source = Path("examples/lantern.etch")
    run(0, "check", source, source.with_suffix(".wires"))
    board = shop.export(source)
    drc = shop.drc(board)
    assert drc["unconnected_items"] == drc["violations"] == [], drc
    stats = shop.stats(board)
    assert stats["pads"]["smd"] == 12 and stats["pads"]["through_hole"] == 4
    assert stats["components"]["smd"] == {"front": 4, "back": 2, "total": 6}
    assert stats["vias"]["through"] == 2
    for scope, count in (("smd", 6), ("all", 7)):
        native = shop.path / f"etch-{scope}.csv"
        external = shop.path / f"kicad-{scope}.csv"
        run(0, "positions", source, native, scope)
        args = ["--smd-only"] if scope == "smd" else []
        shop.cli("pcb", "export", "pos", "--format", "csv", "--units", "mm", *args, "-o", external, board)
        assert len(positions(external)) == count
        assert positions(native) == positions(external)
    print("Lantern DRC, counts and both position tables verified")
    shop.cli("pcb", "export", "gerbers", "--layers", "F.Paste,B.Paste", "-o", shop.path, board)
    for face, filename, count in (("front", "lantern-F_Paste.gtp", 8), ("back", "lantern-B_Paste.gbp", 4)):
        output = shop.path / f"{face}.svg"
        run(0, "paste", source, output, face)
        openings = proof_openings(output)
        assert openings.total() == count
        assert openings == flash_list(shop.path / filename)
    print("All 12 reduced SVG paste openings agree with KiCad Gerber flashes")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        compare(Workshop(work))
