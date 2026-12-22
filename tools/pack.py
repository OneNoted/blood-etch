from collections import Counter
import csv
from decimal import Decimal
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from zipfile import ZIP_STORED, ZipFile

from audit import LAYERS, production
from interop import Workshop
from oracle import run


def gerber(text):
    rows = text.splitlines()
    assert {"%FSLAX46Y46*%", "%MOMM*%", "%LPD*%", "G01*"} <= set(rows)
    assert rows[-1] == "M02*"
    attrs = {}
    tools = {}
    meta = {}
    marks = Counter()
    for line in rows[:-1]:
        if line.startswith(("%FSL", "%MOMM", "%LPD", "G04 ", "G01")):
            continue
        if line.startswith("%TF."):
            key, value = line[4:-2].split(",", 1)
            if key in {"FileFunction", "FilePolarity", "SameCoordinates"}:
                meta[key] = value
        elif line.startswith(("%TO.", "%TA.")):
            key, value = line[4:-2].split(",", 1)
            attrs[key] = value
        elif line == "%TD*%":
            attrs.clear()
        elif found := re.fullmatch(r"%AD(D\d+)([COR]),([0-9.X]+)\*%", line):
            code, form, size = found.groups()
            tools[code] = form, tuple(map(Decimal, size.split("X"))), attrs.get("AperFunction")
        elif re.fullmatch(r"D\d+\*", line):
            tool = tools[line[:-1]]
        elif found := re.fullmatch(r"X(-?\d+)Y(-?\d+)D0([123])\*", line):
            point = tuple(map(int, found.groups()[:2]))
            op = found[3]
            if op != "2":
                geometry = (point,) if op == "3" else tuple(sorted([origin, point]))
                marks[tool, geometry, tuple(sorted(attrs.items()))] += 1
            origin = point
        else:
            raise ValueError(line)
    return meta, marks


def drill(text):
    rows = text.splitlines()
    assert rows[0] == "M48" and rows[-1] == "M30"
    assert {"METRIC", "G90", "G05", "; #@! TF.FileFunction,MixedPlating,1,2"} <= set(rows)
    tools = {}
    hits = Counter()
    for row in rows:
        if row.startswith("; #@! TA.AperFunction,"):
            role = row.split(",", 1)[1]
        elif row.startswith("T") and "C" in row:
            name, size = row.split("C")
            tools[name] = role, Decimal(size)
        elif row.startswith("T"):
            tool = tools[row]
        elif row.startswith("X"):
            point = tuple(map(Decimal, row[1:].split("Y")))
            hits[tool, point] += 1
        else:
            assert row.startswith(";") or row in {"M48", "M30", "FMAT,2", "METRIC", "%", "G90", "G05"}
    return hits


def verify(shop, name):
    source = Path("examples") / (name + ".etch")
    pinout = source.with_suffix(".wires")
    legend = name == "beacon"
    layers = LAYERS + (",F.SilkS,B.SilkS" if legend else "")
    stem = production(shop, source, layers=layers)
    archive = stem.with_suffix(".zip")
    preview = run(0, "job", source, pinout)
    result = run(0, "pack", source, archive, pinout)
    assert result.split("\n", 1)[1] == preview
    expected = list(csv.DictReader(preview.splitlines(), delimiter="\t"))
    assert len(expected) == (10 if legend else 8)
    board = source.read_text().split()[1]
    with ZipFile(archive) as job:
        assert job.testzip() is None
        assert job.namelist() == [entry["file"] for entry in expected]
        for entry in expected:
            file = entry["file"]
            suffix = file.removeprefix("pcb-" + board)
            assert suffix.startswith(("-", ".")) and "/" not in suffix
            info = job.getinfo(file)
            assert info.date_time == (1980, 1, 1, 0, 0, 0)
            assert info.compress_type == ZIP_STORED and info.file_size == int(entry["bytes"])
            assert f"{info.CRC:08X}" == entry["crc32"]
            raw = job.read(file)
            reference = Path(str(stem) + suffix).read_text()
            if file.endswith(".drl"):
                marks = drill(raw.decode("ascii"))
                assert marks == drill(reference)
            else:
                meta, marks = gerber(raw.decode("ascii"))
                assert (meta, marks) == gerber(reference), file
            assert marks.total() == int(entry["objects"])
    assert "matches the checked job" in run(0, "recheck", source, archive)
    again = archive.with_suffix(".again.zip")
    run(0, "pack", source, again)
    blob = archive.read_bytes()
    assert blob == again.read_bytes()
    if name == "lantern":
        mutation = shop.path / "changed.zip"
        for data, reason in [
            (blob[:-1], "truncated"),
            (blob + b"\x00", "trailing"),
            (blob.replace(b"X8190000", b"X8190001", 1), "pcb-Lantern-F_Cu.gtl byte"),
        ]:
            mutation.write_bytes(data)
            assert reason in run(1, "recheck", source, mutation)
    run(3, "pack", source, again)
    assert again.read_bytes() == blob
    print(f"{board}: all {len(expected)} stored members agree with independent KiCad plots")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        for design in ["lantern", "keys", "tally", "beacon"]:
            verify(shop, design)
        target = shop.path / "unchecked.zip"
        run(1, "pack", "examples/loom.etch", target)
        run(1, "pack", "examples/tally.etch", target, "examples/bridge.wires")
        assert not target.exists()
