from pathlib import Path
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run


LAYERS = "F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,Edge.Cuts"


def production(shop, source, precision="6", layers=LAYERS):
    board = shop.export(source)
    shop.cli("pcb", "export", "gerbers", "--layers", layers, "--precision", precision, "-o", shop.path, board)
    shop.cli("pcb", "export", "drill", "-o", shop.path, board)
    return board.with_suffix("")


def check_set(shop, name, precision="6"):
    source = Path("examples") / f"{name}.etch"
    wiring = source.with_suffix(".wires")
    if name == "loom":
        source = shop.path / "loom.etch"
        run(0, "weave", "examples/loom.etch", "0.3", "0.5", source)
    stem = production(shop, source, precision)
    result = run(0, "audit", source, stem, wiring)
    assert "8/8 files match" in result
    print(result.splitlines()[0])


def discrepancies(shop):
    stem = shop.path / "lantern"
    front = shop.path / "lantern-F_Cu.gtl"
    text = front.read_text()
    actual = text.replace("%TO.N,CH1*%", "%TO.N,OTHER*%", 1)
    actual = actual.replace("X6000000Y-12000000D03*", "X6000001Y-12000000D03*")
    assert actual != text
    front.write_text(actual)
    paste = shop.path / "lantern-B_Paste.gbp"
    paste.write_text(paste.read_text().replace("1.300000", "1.200000"))
    mask = shop.path / "lantern-B_Mask.gbs"
    mask.write_text(mask.read_text().replace("Negative", "Positive"))
    outline = shop.path / "lantern-Edge_Cuts.gm1"
    outline.write_text(outline.read_text().replace("M02*", ""))
    (shop.path / "lantern-F_Mask.gts").unlink()
    drill = stem.with_suffix(".drl")
    drill.write_text(drill.read_text().replace("T1C0.400", "T1C0.600"))
    report = run(1, "audit", "examples/lantern.etch", stem)
    for expected in [
        "2/8 files match", "missing layout line", "extra file line", "net OTHER", "6.000001,-12",
        "B.Paste   2 matched, 2 missing, 2 extra", "polarity expected 'Negative'",
        "cannot compare -Edge_Cuts.gm1", "cannot compare -F_Mask.gts", "drill   4 matched, 2 missing, 2 extra",
    ]:
        assert expected in report, (expected, report)
    wrong = run(1, "audit", "examples/lantern.etch", stem, "examples/bridge.wires")
    assert "wiring line" in wrong and "files match" not in wrong
    print("Detected six faulty files in one pass plus a wrong connector schedule")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        check_set(shop, "lantern")
        check_set(shop, "keys", "5")
        check_set(shop, "loom")
        discrepancies(shop)
