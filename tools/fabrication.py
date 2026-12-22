from collections import Counter
import csv
from decimal import Decimal
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run
from routing import table


LAYERS = "F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,Edge.Cuts"


def inventory(action, path):
    lines = run(0, action, path).splitlines()
    tools = {row["code"]: row for row in csv.DictReader(lines[2:], delimiter="\t")}
    objects = list(csv.DictReader(StringIO(run(0, action, path, "objects")), delimiter="\t"))
    assert Counter(entry["tool"] for entry in objects) == Counter({k: int(v["uses"]) for k, v in tools.items()})
    return lines[0], tools, objects


def actual_pins(objects):
    return {
        (r["net"], r["ref"], r["pin"], Decimal(r["x1_mm"]), -Decimal(r["y1_mm"]))
        for r in objects if r["operation"] == "flash" and r["pin"]
    }


def copper(source, path, face):
    title, tools, objects = inventory("gerber", path)
    assert "Copper" in title and "Positive" in title
    expected = {
        (r["net"], r["ref"], r["pin"], Decimal(r["x_mm"]), Decimal(r["y_mm"]))
        for r in table("pins", source) if face in r["layers"]
    }
    assert actual_pins(objects) == expected
    assert {t["function"] for t in tools.values()} == {"ComponentPad", "SMDPad,CuDef", "ViaPad", "Conductor"}
    draws = [r for r in objects if r["operation"] == "draw"]
    assert len(draws) == (8 if face == "F" else 9)
    assert all(r["net"] and not r["pin"] for r in draws)
    return objects


def plots(shop, source, board):
    previous = {}
    for precision in ("5", "6"):
        output = shop.path / precision
        output.mkdir()
        shop.cli("pcb", "export", "gerbers", "--layers", LAYERS, "--precision", precision, "-o", output, board)
        for side, extension in [("F", "t"), ("B", "b")]:
            art = copper(source, output / f"lantern-{side}_Cu.g{extension}l", side)
            if side in previous:
                assert previous[side] == art
            previous[side] = art
        totals = {"gtp": 8, "gbp": 4, "gts": 12, "gbs": 8, "gto": 0, "gbo": 0, "gm1": 4}
        for ext, count in totals.items():
            path, = output.glob(f"*.{ext}")
            title, _, objects = inventory("gerber", path)
            assert len(objects) == count
            if ext in ("gts", "gbs"):
                assert "Negative" in title
            if ext == "gm1":
                assert "Profile,NP" in title
                assert {r["x1_mm"] for r in objects} == {"0", "27"}
                assert {r["y1_mm"] for r in objects} == {"0", "-22"}
    print("18 real Gerber files at 4.5 and 4.6 verified against pin data and layer counts")


def drills(shop, board):
    shop.cli("pcb", "export", "drill", "-o", shop.path, board)
    title, tools, objects = inventory("drill", board.with_suffix(".drl"))
    assert "MixedPlating" in title
    assert tools["T1"]["function"].endswith("ViaDrill")
    assert tools["T2"]["function"].endswith("ComponentDrill")
    points = {(r["x1_mm"], r["y1_mm"], tools[r["tool"]]["width_mm"]) for r in objects}
    expected = {(x, "-18", "1") for x in ["8.19", "10.73", "13.27", "15.81"]}
    expected.update({("6", "-4", "0.4"), ("18", "-4", "0.4")})
    assert points == expected
    shop.cli("pcb", "export", "drill", "--excellon-separate-th", "-o", shop.path, board)
    assert len(inventory("drill", shop.path / "lantern-PTH.drl")[2]) == 6
    assert len(inventory("drill", shop.path / "lantern-NPTH.drl")[2]) == 0
    shop.cli("pcb", "export", "drill", "--excellon-units", "in", "-o", shop.path, board)
    assert "metric decimal" in run(2, "drill", board.with_suffix(".drl"))
    print("Combined and separate round drills verified, incompatible inch input rejected")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        source = Path("examples/lantern.etch")
        board = shop.export(source)
        plots(shop, source, board)
        drills(shop, board)
