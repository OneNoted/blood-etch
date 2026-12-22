from collections import Counter
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run


def expect_classes(shop):
    board = shop.export(Path("examples/beacon.etch"))
    settings = json.loads(board.with_suffix(".kicad_pro").read_text())["net_settings"]
    classes = {item["name"]: item for item in settings["classes"]}
    assert set(classes) == {"Default", "Return", "Channel"}
    assert classes["Return"]["via_diameter"] == 0.9
    assert classes["Channel"]["via_diameter"] == 0.8
    patterns = {row["pattern"]: row["netclass"] for row in settings["netclass_patterns"]}
    assert patterns == {"GND": "Return"} | {f"LED{i}": "Channel" for i in range(1, 9)}
    report = shop.drc(board)
    assert report["violations"] == report["unconnected_items"] == [], report


def probes(shop):
    for test, (width, y) in enumerate([(0.6, 6.5), (0.59, 6.5), (0.6, 6.49), (0.59, 6.49)]):
        source = shop.path / f"rails{test}.etch"
        source.write_text(f"""board Pair 22 20
net V+
net V+2
class Rail 0.5 0.6 V+
pad J1.1 V+ 2 5 1 0.4
pad J1.2 V+2 2 {y} 1 0.4
pad J2.1 V+ 18 5 1 0.4
pad J2.2 V+2 18 {y} 1 0.4
route F {width} J1.1 J2.1
route F 0.3 J1.2 J2.2
""")
        expected = Counter(track_width=int(width < 0.6), clearance=2 * int(y < 6.5))
        table = run(0, "classes", source).splitlines()
        assert table[1].split()[:4] == ["V+", "Rail", "0.5", "0.6"]
        assert table[2].split()[:4] == ["V+2", "Default", "0.2", "0.2"]
        result = run(int(test > 0), "check", source)
        assert result.count("[width]") == expected["track_width"]
        assert result.count("[clearance]") == expected["clearance"]
        pcb = shop.export(source, "draft")
        report = shop.drc(pcb)
        findings = {(row["type"], frozenset(i["uuid"] for i in row["items"])) for row in report["violations"]}
        assert Counter(kind for kind, _ in findings) == expected, report
        assert report["unconnected_items"] == []


def guided(shop):
    loom = Path("examples/loom.etch").read_text()
    classes = "class Supply 0.32 0.55 A D\nrouter Supply 1.1 0.5 12\n"
    source = shop.path / "ports.etch"
    source.write_text(loom.replace("footprint Strip", classes + "footprint Strip"))
    routed = shop.path / "guided.etch"
    run(0, "weave", source, "0.3", "0.5", routed, "nets")
    run(0, "check", routed, "examples/loom.wires")
    counts = Counter()
    for line in routed.read_text().splitlines():
        if line.startswith(("track ", "via ")):
            kind, net, *data = line.split()
            counts[kind, net] += 1
            if kind == "via":
                assert data[-2:] == (["1.1", "0.5"] if net in ("A", "D") else ["0.85", "0.4"])
            else:
                assert data[1] == ("0.55" if net in ("A", "D") else "0.3")
    for net in "ABCDEFGH":
        assert counts["via", net] >= 1 and counts["track", net] >= 2
    report = shop.drc(shop.export(routed))
    assert report["violations"] == report["unconnected_items"] == [], report


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        bench = Workshop(work)
        expect_classes(bench)
        probes(bench)
        guided(bench)
        print("KiCad matched class assignments, width and clearance findings, plus a two-layer route with two via sizes")
