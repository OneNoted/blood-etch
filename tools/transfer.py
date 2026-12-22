from pathlib import Path
import re
from tempfile import TemporaryDirectory

from audit import LAYERS
from interop import Workshop
from oracle import run


def roundtrip(shop, name):
    design = Path("examples") / f"{name}.etch"
    pins = design.with_suffix(".wires")
    pcb = shop.export(design)
    for variant in ["original", "saved"]:
        if variant == "saved":
            shop.cli("pcb", "upgrade", "--force", pcb)
        dest = shop.path / f"{name}-{variant}.etch"
        assert "terminal pads" in run(0, "match", design, pcb)
        traces = run(0, "traces", pcb)
        run(0, "adopt", design, pcb, dest, pins)
        assert dest.read_text().endswith(traces)
        assert run(0, "lengths", dest) == run(0, "lengths", design)
        assert run(0, "pins", dest) == run(0, "pins", design)
    drc = shop.drc(pcb)
    assert drc["unconnected_items"] == drc["violations"] == []
    layers = LAYERS + (",F.SilkS,B.SilkS" if name == "beacon" else "")
    shop.cli("pcb", "export", "gerbers", "--layers", layers, "-o", shop.path, pcb)
    shop.cli("pcb", "export", "drill", "-o", shop.path, pcb)
    count = len(layers.split(",")) + 1
    assert f"{count}/{count} files match" in run(0, "audit", dest, pcb.with_suffix(""), pins)
    print(f"{name} routes match after Etch export, KiCad save and reimport")
    return pcb


def edits(shop, pcb):
    source = Path("examples/axis.etch")
    revised = shop.path / "revised.etch"
    before = pcb.read_text()
    edited, n = re.subn(r"(\(segment\b[^()]*\(start[^)]+\)\s*\(end[^)]+\)\s*\(width )0\.6\)", r"\g<1>0.625)", before)
    assert n == 2, n
    pcb.write_text(edited)
    shop.cli("pcb", "upgrade", "--force", pcb)
    run(0, "adopt", source, pcb, revised, source.with_suffix(".wires"))
    assert revised.read_text().count(" 0.625 ") == 2
    reapplied = shop.export(revised)
    report = shop.drc(reapplied)
    assert report["unconnected_items"] == report["violations"] == []
    print("A pair of edited track widths survived KiCad save, adoption, re-export and DRC")
    target = shop.path / "bad.etch"
    for content, code, reason in [
        (before.replace("(end 34 20)", "(end 34 21)"), 2, "profile"),
        (before.replace('(net "P")', '(net "CLK")', 1), 2, "expected P"),
        (before.replace("(at 5 10", "(at 6 10"), 2, "placement changed"),
        (before.replace("(width 0.6)", "(width 0.1)"), 1, "[width]"),
        (before.replace("(width 0.6)", "(width 0.6001)"), 2, "submicron"),
        (before.replace("(segment", "(arc", 1), 2, "unsupported board item arc"),
    ]:
        assert content != before
        pcb.write_text(content)
        actual = run(code, "adopt", source, pcb, target)
        assert reason in actual, actual
        assert not target.exists()
    print("Rejected six incompatible donor edits without creating output")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        for name in ["keys", "lantern", "tally", "bridge", "beacon", "axis"]:
            pcb = roundtrip(shop, name)
        edits(shop, pcb)
