from pathlib import Path
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run
from surface import positions


def beacon(shop):
    board = Path("examples/beacon.etch")
    plan = Path("examples/underside.edit")
    wires = board.with_suffix(".wires")
    target = shop.path / "underside.etch"
    original = board.read_bytes()
    preview = run(0, "edit", board, plan, "-", wires)
    assert "Clear routing: IN4 LED4" in preview and "41 scheduled pins" in preview
    result = run(0, "edit", board, plan, target, wires)
    assert preview.splitlines()[1:] == result.splitlines()[:-1]
    run(0, "check", target, wires)
    assert board.read_bytes() == original
    revised = target.read_bytes()
    expected = []
    for line in board.read_text().splitlines():
        if line.startswith("place R4 "):
            expected.append("place R4 Chip 1k B 43.5 10 270 LED4 IN4")
        elif "R4." not in line:
            expected.append(line)
    lines = target.read_text().splitlines()
    assert lines[:len(expected)] == expected
    for line in lines[len(expected):]:
        assert line.split()[0] in {"via", "track"} and line.split()[1] in {"IN4", "LED4"}
    assert "Exists" in run(3, "edit", board, plan, target, wires)
    assert target.read_bytes() == revised
    pcb = shop.export(target)
    report = shop.drc(pcb)
    assert report["violations"] == report["unconnected_items"] == [], report
    actual = shop.path / "kicad.csv"
    wanted = shop.path / "etch.csv"
    shop.cli("pcb", "export", "pos", "--format", "csv", "--units", "mm", "--smd-only", "-o", actual, pcb)
    run(0, "positions", target, wanted)
    assert positions(actual) == positions(wanted)
    assert ("R4", "1k", "Chip", "bottom", 43.5, -10, 90) in positions(actual)
    assert "stale" in run(2, "edit", target, plan)
    failed = shop.path / "failed.etch"
    silk = shop.path / "silk.edit"
    silk.write_text(plan.read_text().replace("43.5 10", "43.5 16"))
    assert "[silk-mask]" in run(1, "edit", board, silk, failed, wires)
    assert not failed.exists()
    assert "[missing]" in run(1, "edit", board, plan, failed, "examples/tally.wires")
    assert not failed.exists()


def tally(shop):
    board = Path("examples/tally.etch")
    wires = board.with_suffix(".wires")
    plan = Path("examples/stagger.edit")
    draft = shop.path / "draft.etch"
    routed = shop.path / "routed.etch"
    assert "airwires 8" in run(0, "edit", board, plan, draft, wires)
    assert len(run(0, "airwires", draft).splitlines()) == 9
    run(0, "rules", draft)
    run(1, "check", draft, wires)
    run(0, "weave", draft, "0.4", "1", routed, "best")
    run(0, "check", routed, wires)
    combined = shop.path / "connected.edit"
    combined.write_text(plan.read_text() + "connect 0.4 1 best\n")
    checked = shop.path / "connected.etch"
    run(0, "edit", board, combined, checked, wires)
    assert checked.read_bytes() == routed.read_bytes()
    report = shop.drc(shop.export(checked))
    assert report["violations"] == report["unconnected_items"] == [], report


def remove_rows(shop):
    board = Path("examples/keys.etch")
    target = shop.path / "stripped.etch"
    run(0, "rip", board, target, "R1", "R3")
    wires = run(0, "airwires", target).splitlines()[1:]
    assert sorted(row.split()[0] for row in wires) == ["R1"] * 6 + ["R3"] * 6
    pcb = shop.export(target, "draft")
    open_pairs = shop.drc(pcb)["unconnected_items"]
    assert len(open_pairs) == 12, open_pairs
    for pair in open_pairs:
        assert all("[R1]" in item["description"] or "[R3]" in item["description"] for item in pair["items"])


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        bench = Workshop(work)
        beacon(bench)
        tally(bench)
        remove_rows(bench)
        print("Verified edits, partial rip, staged and direct repairs, KiCad pin connectivity, DRC and assembly positions")
