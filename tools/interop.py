from collections import Counter
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from oracle import run


class Workshop:
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.env = os.environ.copy()
        for key in ["HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "KICAD_CONFIG_HOME"]:
            location = self.path / key
            location.mkdir()
            self.env[key] = str(location)

    def cli(self, *args):
        result = subprocess.run(
            ["kicad-cli", *args], env=self.env, cwd=self.path, capture_output=True, text=True, timeout=30
        )
        assert result.returncode == 0, (args, result.stderr, result.stdout)
        return result.stdout.strip()

    def export(self, source, mode="checked"):
        pcb = self.path / source.with_suffix(".kicad_pcb").name
        project = pcb.with_suffix(".kicad_pro")
        run(0, "kicad", source, pcb, mode)
        run(0, "project", source, project)
        settings = json.loads(project.read_text())
        rules = settings["board"]["design_settings"]["rules"]
        profile = settings["net_settings"]["classes"][0]
        assert profile["clearance"] == rules["min_clearance"]
        assert profile["via_drill"] >= rules["min_through_hole_diameter"]
        assert profile["via_diameter"] >= rules["min_via_diameter"]
        if len(settings["net_settings"]["classes"]) > 1:
            run(0, "ruledeck", source, pcb.with_suffix(".kicad_dru"))
        return pcb

    def drc(self, board):
        report = board.with_suffix(".drc.json")
        self.cli("pcb", "drc", "--format", "json", "-o", report, board)
        return json.loads(report.read_text())

    def stats(self, board):
        report = board.with_suffix(".stats.json")
        self.cli("pcb", "export", "stats", "--format", "json", "-o", report, board)
        return json.loads(report.read_text())


def physical_probe(net, ref, drill, x, y, diameter):
    return (net, ref, *(round(float(value) / 0.00254) for value in (drill, x, y, diameter)))


def ipc_check(shop, board, lines):
    report = board.with_suffix(".d356")
    shop.cli("pcb", "export", "ipcd356", "-o", report, board)
    records = report.read_text().splitlines()
    assert records[-1].strip() == "999"
    actual = Counter()
    for row in records:
        if not row.startswith("317"):
            continue
        net = row[3:17].strip()
        ref = row[20:26].strip()
        if ref != "VIA":
            ref += "." + row[27:31].strip()
        match = re.search(r"D(\d+)PA00X([+-]\d+)Y([+-]\d+)X(\d+)", row)
        assert match, row
        drill, x, y, diameter = map(int, match.groups())
        actual[net, ref, drill, x, -y, diameter] += 1
    expected = Counter()
    for entry in lines:
        if entry[0] == "pad":
            _, ref, net, x, y, size, drill = entry
        elif entry[0] == "via":
            _, net, x, y, size, drill = entry
            ref = "VIA"
        else:
            continue
        expected[physical_probe(net, ref, drill, x, y, size)] += 1
    assert actual == expected, (actual - expected, expected - actual)


def example(shop, name):
    source = Path("examples") / f"{name}.etch"
    run(0, "check", source, source.with_suffix(".wires"))
    board = shop.export(source)
    drc = shop.drc(board)
    assert not drc["violations"] and not drc["unconnected_items"], drc
    stats = shop.stats(board)
    lines = [line.split() for line in source.read_text().splitlines() if line.strip()]
    counts = Counter(entry[0] for entry in lines)
    assert stats["board"]["has_outline"]
    assert float(stats["board"]["width"].split()[0]) == float(lines[0][2])
    assert float(stats["board"]["height"].split()[0]) == float(lines[0][3])
    assert stats["pads"]["through_hole"] == counts["pad"]
    assert stats["vias"]["through"] == counts["via"]
    assert stats["components"]["total"]["total"] == 2
    ipc_check(shop, board, lines)
    print(f"{name} passed DRC, board statistics and IPC-D-356 probe comparison")


def negative(shop):
    text = Path("examples/bridge.etch").read_text()
    source = shop.path / "crossing.etch"
    source.write_text(text.replace("track DATA B", "track DATA F"))
    refused = shop.path / "refused.kicad_pcb"
    assert "[short]" in run(1, "kicad", source, refused, "checked")
    assert not refused.exists()
    board = shop.export(source, "draft")
    types = {item["type"] for item in shop.drc(board)["violations"]}
    assert types & {"tracks_crossing", "shorting_items", "clearance"}, types
    source = shop.path / "open.etch"
    source.write_text(text[:text.index("track DATA")])
    assert shop.drc(shop.export(source, "draft"))["unconnected_items"]
    source = shop.path / "strict.etch"
    source.write_text(text.replace("0.2 0.5 0.2 0.3 0.15", "3 5 0.4 1.1 0.45"))
    types = {v["type"] for v in shop.drc(shop.export(source, "draft"))["violations"]}
    expected = {"track_width", "drill_out_of_range", "annular_width", "copper_edge_clearance", "clearance", "hole_to_hole"}
    assert expected <= types, types
    print("Crossed and open traces and all six custom geometry rule failures detected")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        print("KiCad CLI", shop.cli("version"))
        for name in ("bridge", "detour"):
            example(shop, name)
        negative(shop)
