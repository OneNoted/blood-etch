from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from audit import production, LAYERS
from interop import Workshop
from oracle import run
from surface import positions
from pack import drill, gerber


SUFFIXES = {
    "F.Cu": "-F_Cu.gtl", "B.Cu": "-B_Cu.gbl", "F.Mask": "-F_Mask.gts", "B.Mask": "-B_Mask.gbs",
    "F.Paste": "-F_Paste.gtp", "B.Paste": "-B_Paste.gbp", "Edge.Cuts": "-Edge_Cuts.gm1",
    "F.SilkS": "-F_Silkscreen.gto", "B.SilkS": "-B_Silkscreen.gbo", "drill": ".drl",
}


def artwork(shop, source):
    stem = production(shop, source, layers=LAYERS + ",F.SilkS,B.SilkS")
    report = shop.drc(stem.with_suffix(".kicad_pcb"))
    assert report["violations"] == report["unconnected_items"] == []
    result = {}
    for layer, suffix in SUFFIXES.items():
        text = Path(str(stem) + suffix).read_text()
        result[layer] = drill(text) if layer == "drill" else gerber(text)[1]
    return result


def redlines(shop):
    board = Path("examples/beacon.etch")
    pinout = board.with_suffix(".wires")
    changed = shop.path / "underside.etch"
    run(0, "edit", board, "examples/underside.edit", changed, pinout)
    before, after = artwork(shop, board), artwork(shop, changed)
    assert "No changes" in run(0, "changes", changed, changed, pinout)
    report = run(1, "changes", board, changed, pinout)
    assert "3 changed fields, 7 changed layers" in report
    for layer in SUFFIXES:
        left, right = before[layer], after[layer]
        same = (left & right).total()
        removed, added = (left-right).total(), (right-left).total()
        if removed or added:
            assert f"{layer}\t{same}\t{removed}\t{added}" in report
        else:
            assert f"\n{layer}\t" not in report
        view = "back" if layer.startswith("B.") else "front"
        path = shop.path / (layer + ".svg")
        run(0, "redline", board, changed, layer, path, view)
        root = ET.parse(path).getroot()
        for name, count in (("removed", removed), ("added", added)):
            marks = root.find(f".//*[@id='{name}']")
            assert len(marks) == count
            for mark in marks:
                assert mark[0].text.startswith("line ")
        pdf = check_output(["rsvg-convert", "-f", "pdf", path])
        content = check_output(["pdftotext", "-", "-"], input=pdf).decode()
        assert layer in content and f"{same} kept" in content
    run(3, "redline", board, changed, "drill", path)
    assert "revision failed checks" in run(1, "changes", board, "examples/loom.etch")
    assert "base failed checks" in run(1, "changes", board, changed, "examples/axis.wires")
    print("All ten side-by-side plots agree with independent KiCad operation counts")


def loose_anchors(shop):
    board = Path("examples/detour.etch")
    revised = shop.path / "reordered.etch"
    lines = board.read_text().splitlines()
    i = next(i for i, line in enumerate(lines) if line.startswith("pad J1.1 "))
    lines[i], lines[i + 1] = lines[i + 1], lines[i]
    revised.write_text("\n".join(lines))
    report = run(1, "changes", board, revised, board.with_suffix(".wires"))
    assert "1 changed fields, 0 changed layers" in report
    assert "part J1\tinline origin 4,5.46\tinline origin 4,8" in report, report
    origins = []
    for source in (board, revised):
        pcb = shop.export(source)
        external = pcb.with_suffix(".csv")
        shop.cli("pcb", "export", "pos", "--format", "csv", "--units", "mm", "-o", external, pcb)
        origins.append({row[0]: row[4:6] for row in positions(external)})
    assert origins[0]["J2"] == origins[1]["J2"]
    assert origins[0]["J1"] != origins[1]["J1"]
    print("Loose J1 origin changed in KiCad positions with all plots unchanged")


def discovery():
    topics = run(0, "help")
    assert topics == run(0, "--help")
    entries = run(0, "help", "all")
    names = [row.split()[0] for row in entries.splitlines() if row.startswith("  ")]
    assert len(set(names)) == len(names) >= 60
    for name in names:
        assert name in topics.split()
        assert run(0, name, "--help").startswith("mise run run -- " + name + " ")
    assert "Unknown command" in run(2, "wrong", "missing.etch")
    assert "path BOARD" in run(2, "path", "missing.etch")
    assert "check BOARD" in run(2, "check", "examples/axis.etch", "", "unexpected")
    print(f"Checked command discovery for {len(names)} actions")


with TemporaryDirectory() as work:
    shop = Workshop(work)
    loose_anchors(shop)
    redlines(shop)
discovery()
