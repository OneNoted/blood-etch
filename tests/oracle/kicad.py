from collections import Counter
import csv
from decimal import Decimal
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
ETCH = ROOT / "build/etch"
EXAMPLES = ROOT / "examples"
LAYERS = "F.Cu,B.Cu,F.Mask,B.Mask,F.Paste,B.Paste,Edge.Cuts"
FINISHED = ["bridge", "detour", "axis", "keys", "lantern", "tally", "beacon"]


def etch(*words, status=0):
    done = subprocess.run([ETCH, *words], capture_output=True, text=True, timeout=60)
    assert done.returncode == status, f"{words}\n{done.stdout}{done.stderr}"
    return done.stdout + done.stderr


class Workshop:
    def __init__(self, path):
        self.path = Path(path)
        self.env = dict(os.environ)
        for name in ["HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "KICAD_CONFIG_HOME"]:
            (self.path / name).mkdir()
            self.env[name] = str(self.path / name)

    def kicad(self, *words):
        done = subprocess.run(["kicad-cli", *words], env=self.env, cwd=self.path, capture_output=True, text=True, timeout=60)
        assert done.returncode == 0, f"{words}\n{done.stdout}{done.stderr}"

    def layout(self, name, text):
        path = self.path / f"{name}.etch"
        path.write_text(text)
        return path

    def export(self, source, *options):
        board = self.path / f"{source.stem}.kicad_pcb"
        etch("kicad", "export", source, *options, "-o", board, "--force")
        for kind, suffix in [("project", ".kicad_pro"), ("rules", ".kicad_dru")]:
            etch("kicad", kind, source, "-o", board.with_suffix(suffix), "--force")
        return board

    def check(self, board):
        report = board.with_suffix(".drc.json")
        self.kicad("pcb", "drc", "--format", "json", "-o", report, board)
        found = json.loads(report.read_text())
        return found["violations"] + found["unconnected_items"]

    def finished(self, source):
        board = self.export(source)
        assert self.check(board) == []
        return board

    def plots(self, board, layers):
        self.kicad("pcb", "export", "gerbers", "--layers", layers, "-o", self.path, board)
        self.kicad("pcb", "export", "drill", "-o", self.path, board)
        return board.with_suffix("")


def tenths_of_mil(microns):
    return round(microns / 2.54)


def expected_probes(source):
    scene = json.loads(etch("scene", source))
    for item in scene["copper"]:
        if item["kind"] == "track":
            continue
        width, height = item["width"], item["height"] or 0
        at = tuple(map(tenths_of_mil, item["a"]))
        yield scene["nets"][item["net"]], item["pin"] or "VIA", at, tenths_of_mil(width), tenths_of_mil(height), tenths_of_mil(item["hole"])


def netlist_probes(path):
    for row in path.read_text().splitlines():
        if row[:3] not in ("317", "327"):
            continue
        ref, pin = row[20:26].strip(), row[27:31].strip()
        drill = re.search(r"D(\d{4})PA", row)
        x, y, width, height, turn = map(int, re.search(r"X([+-]\d+)Y([+-]\d+)X(\d+)Y(\d+)R(\d+)", row).groups())
        size = (height, width) if turn % 180 and height else (width, height)
        yield row[3:17].strip(), ref if ref == "VIA" else f"{ref}.{pin}", (x, -y), *size, int(drill[1]) if drill else 0


def compare_netlist(shop, source, board):
    report = board.with_suffix(".d356")
    shop.kicad("pcb", "export", "ipcd356", "-o", report, board)
    ours, theirs = Counter(expected_probes(source)), Counter(netlist_probes(report))
    assert ours == theirs, (ours - theirs, theirs - ours)
    return ours.total()


def read_gerber(text):
    attributes, tools, facts, marks = {}, {}, {}, Counter()
    for line in text.splitlines():
        if found := re.fullmatch(r"%TF\.(FileFunction|FilePolarity),(.*)\*%", line):
            facts[found[1]] = found[2]
        elif found := re.fullmatch(r"%T[OA]\.(\w+),(.*)\*%", line):
            attributes[found[1]] = found[2]
        elif line == "%TD*%":
            attributes.clear()
        elif found := re.fullmatch(r"%AD(D\d+)([COR]),([\d.X]+)\*%", line):
            tools[found[1]] = found[2], tuple(map(Decimal, found[3].split("X"))), attributes.get("AperFunction")
        elif found := re.fullmatch(r"(D\d\d+)\*", line):
            tool = tools[found[1]]
        elif found := re.fullmatch(r"X(-?\d+)Y(-?\d+)D0([123])\*", line):
            point = int(found[1]), int(found[2])
            if found[3] != "2":
                shape = tuple(sorted([start, point])) if found[3] == "1" else (point,)
                marks[tool, shape, tuple(sorted(attributes.items()))] += 1
            start = point
        else:
            assert re.match(r"%FSLAX46Y46|%MOMM|%LPD|%TF|G04|G01|M02", line), line
    return facts, marks


def read_drill(text):
    tools, hits, role = {}, Counter(), None
    for line in text.splitlines():
        if line.startswith("; #@! TA.AperFunction,"):
            role = line.split(",", 1)[1]
        elif found := re.fullmatch(r"(T\d+)C([\d.]+)", line):
            tools[found[1]] = role, Decimal(found[2])
        elif found := re.fullmatch(r"X(-?[\d.]+)Y(-?[\d.]+)", line):
            hits[tool, Decimal(found[1]), Decimal(found[2])] += 1
        elif line in tools:
            tool = tools[line]
        else:
            assert re.match(r";|M48|M30|FMAT,2|METRIC|%|G90|G05", line), line
    return hits


def compare_plots(source, stem):
    count = 0
    for row in csv.DictReader(etch("fab", "job", source).splitlines(), delimiter="\t"):
        plot = etch("fab", "plot", source, row["layer"])
        other = Path(f"{stem}{re.sub(r'^pcb-[^-.]*', '', row['file'])}").read_text()
        read = read_drill if row["layer"] == "drill" else read_gerber
        assert read(plot) == read(other), (source.stem, row["layer"])
        count += 1
    return count


def read_positions(text):
    return {
        (row["Ref"], row["Val"], row["Package"], row["Side"], *(Decimal(row[key]) for key in ("PosX", "PosY", "Rot")))
        for row in csv.DictReader(text.splitlines())
    }


def compare_positions(shop, source, board):
    for ours, theirs in [([], ["--smd-only"]), (["--all"], [])]:
        table = board.with_suffix(".csv")
        shop.kicad("pcb", "export", "pos", "--format", "csv", "--units", "mm", *theirs, "-o", table, board)
        placed = read_positions(table.read_text())
        assert read_positions(etch("fab", "positions", source, *ours)) == placed
    return len(placed)


def examine(shop, source, wires):
    has_silk = "\nlabel " in source.read_text() or "\nsilk " in source.read_text()
    board = shop.finished(source)
    probes = compare_netlist(shop, source, board)
    stem = shop.plots(board, LAYERS + ",F.SilkS,B.SilkS" * has_silk)
    files = compare_plots(source, stem)
    assert f"{files}/{files} files match" in etch("fab", "audit", source, stem, "-w", wires)
    parts = compare_positions(shop, source, board)
    for save in [False, True]:
        if save:
            shop.kicad("pcb", "upgrade", "--force", board)
        adopted = shop.path / f"{source.stem}-adopted.etch"
        etch("kicad", "adopt", source, board, "-w", wires, "-o", adopted, "--force")
        assert etch("list", "lengths", adopted) == etch("list", "lengths", source)
        assert "No changes" in etch("diff", source, adopted)
    print(f"{source.stem}: no findings, {probes} pads and vias, {files} plots and {parts} parts as in KiCad, also after saving")


def design_boards(shop):
    dice = shop.path / "dice.etch"
    etch("autoroute", EXAMPLES / "dice.etch", "--width", "0.4", "--pitch", "0.635", "-o", dice)
    examine(shop, dice, EXAMPLES / "dice.wires")
    loom = shop.path / "loom.etch"
    etch("autoroute", EXAMPLES / "loom.etch", "-o", loom)
    examine(shop, loom, EXAMPLES / "loom.wires")
    moved = shop.path / "underside.etch"
    etch("edit", EXAMPLES / "beacon.etch", EXAMPLES / "underside.edit", "-w", EXAMPLES / "beacon.wires", "-o", moved)
    examine(shop, moved, EXAMPLES / "beacon.wires")
    bare = shop.layout("bare", (EXAMPLES / "keys.etch").read_text().split("node A")[0])
    etch("autoroute", bare, "--order", "nets", "-o", shop.path / "nine.etch")
    examine(shop, shop.path / "nine.etch", EXAMPLES / "keys.wires")
    for recipe in ["relay", "compass", "pocket"]:
        board, wires = shop.path / f"{recipe}.etch", shop.path / f"{recipe}.wires"
        etch("keypad", "board", EXAMPLES / f"{recipe}.matrix", "-o", board)
        etch("keypad", "wires", EXAMPLES / f"{recipe}.matrix", "-o", wires)
        examine(shop, board, wires)


def turn_parts(shop):
    lines = ["board Matrix 80 40", "net X", "footprint Offset", "hole A -1 2 1.8 1", "land B 3 -2 1.6 0.8 oval", "body -3 -4 5 4 0.3", "end"]
    for side, face in enumerate("FB"):
        for i in range(4):
            lines.append(f"place K{4 * side + i} Offset Sample {face} {10 + 20 * i} {10 + 20 * side} {90 * i} X X")
    source = shop.layout("matrix", "\n".join(lines))
    board = shop.export(source, "--draft")
    assert compare_netlist(shop, source, board) == 16
    assert compare_positions(shop, source, board) == 8
    assert not any(finding["type"].startswith(("clear", "short", "courtyard")) for finding in shop.check(board))
    print("Eight orientations of an uneven part land on the same spots in KiCad")


def find_faults(shop):
    bridge = (EXAMPLES / "bridge.etch").read_text()
    source = shop.layout("crossing", bridge.replace("track DATA B", "track DATA F"))
    assert "[short]" in etch("kicad", "export", source, status=1)
    assert {"tracks_crossing", "shorting_items"} & {finding["type"] for finding in shop.check(shop.export(source, "--draft"))}
    source = shop.layout("open", bridge[:bridge.index("track DATA")])
    assert "[open]" in etch("check", source, status=1)
    assert "unconnected_items" in {finding["type"] for finding in shop.check(shop.export(source, "--draft"))}
    source = shop.layout("strict", bridge.replace("0.2 0.5 0.2 0.3 0.15", "3 5 0.4 1.1 0.45"))
    kinds = {finding["type"] for finding in shop.check(shop.export(source, "--draft"))}
    assert kinds >= {"track_width", "drill_out_of_range", "annular_width", "copper_edge_clearance", "clearance", "hole_to_hole"}, kinds
    overlap = "board Tight 18 10\nnet X\nfootprint T\nhole 1 0 0 1.8 1\nbody -2 -2 2 2 0.25\nend\nplace J1 T P F 4 5 0 X\nplace J2 T P F 8.4 5 90 X\ntrack X F 0.3 4 5 8.4 5"
    source = shop.layout("overlap", overlap)
    assert "[courtyard]" in etch("check", source, status=1)
    assert any("courtyard" in finding["type"] for finding in shop.check(shop.export(source, "--draft")))
    print("Crossed, open, undersized and overlapping copper is found by both")


def meet_limits(shop):
    for width, y in [(0.6, 6.5), (0.599, 6.5), (0.6, 6.499), (0.599, 6.499)]:
        source = shop.layout("rails", f"""board Pair 22 20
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
        clean = width == 0.6 and y == 6.5
        report = etch("check", source, status=0 if clean else 1)
        findings = shop.check(shop.export(source, "--draft"))
        found = Counter(kind for kind, _ in {(each["type"], frozenset(item["uuid"] for item in each["items"])) for each in findings})
        assert (report.count("[width]"), report.count("[clearance]")) == (found["track_width"], found["clearance"]), (report, found)
        assert clean == (not found), found
    print("Both draw the line at the same micron for the widths and gaps of a net class")


def adopt_edits(shop):
    source = EXAMPLES / "axis.etch"
    board = shop.finished(source)
    shop.kicad("pcb", "upgrade", "--force", board)
    before = board.read_text()
    edited, count = re.subn(r"(\(segment\b[^()]*\(start[^)]+\)\s*\(end[^)]+\)\s*\(width )0\.6\)", r"\g<1>0.625)", before)
    assert count == 2
    board.write_text(edited)
    shop.kicad("pcb", "upgrade", "--force", board)
    revised = shop.path / "revised.etch"
    etch("kicad", "adopt", source, board, "-w", source.with_suffix(".wires"), "-o", revised)
    assert revised.read_text().count(" 0.625 ") == 2
    shop.finished(revised)
    for old, new, status, reason in [
        ("(end 34 20)", "(end 34 21)", 2, "profile"), ('(net "P")', '(net "CLK")', 2, "expected P"),
        ("(at 5 10", "(at 6 10", 2, "placement changed"), ("(width 0.6)", "(width 0.1)", 1, "[width]"),
        ("(width 0.6)", "(width 0.6001)", 2, "submicron"), ("(segment", "(arc", 2, "unsupported board item arc"),
    ]:
        assert old in before
        board.write_text(before.replace(old, new))
        assert reason in etch("kicad", "adopt", source, board, status=status)
    print("Edits made in KiCad come back, and six edits that would change the design do not")


def main():
    if not ETCH.exists():
        sys.exit("build/etch is missing, run mise run build first")
    with TemporaryDirectory() as folder:
        shop = Workshop(folder)
        for name in FINISHED:
            examine(shop, EXAMPLES / f"{name}.etch", EXAMPLES / f"{name}.wires")
        design_boards(shop)
        turn_parts(shop)
        find_faults(shop)
        meet_limits(shop)
        adopt_edits(shop)


main()
