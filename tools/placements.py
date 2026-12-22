from pathlib import Path
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from interop import Workshop, ipc_check
from oracle import run


def face_proof(shop):
    source = Path("examples/axis.etch")
    run(0, "check", source, source.with_suffix(".wires"))
    board = shop.export(source)
    drc = shop.drc(board)
    assert drc["unconnected_items"] == drc["violations"] == []
    stats = shop.stats(board)
    assert stats["components"]["tht"] == {"front": 1, "back": 1, "total": 2}
    assert "2\tRow4\tHeader\t1\t1\tJ1 J2" in run(0, "bom", source)
    for view, expected in (("front", "J1"), ("back", "J2")):
        path = shop.path / f"{view}.svg"
        run(0, "assembly", source, path, view)
        drawing = ET.parse(path)
        assert [node.text for node in drawing.findall(".//{*}text")] == [expected]
        assert len(drawing.findall(".//{*}circle")) == 17
    print("Axis passed KiCad DRC and assembly side checks")


def sweep_rotations(shop):
    source = shop.path / "matrix.etch"
    lines = [
        "board Matrix 80 40",
        "net X",
        "footprint Offset",
        "hole A -1 2 1.8 1",
        "hole B 3 -2 1.6 0.8",
        "body -3 -4 5 4 0.3",
        "end",
    ]
    expected = []
    for side, face in enumerate(("F", "B")):
        for i in range(4):
            ref = f"K{4 * side + i + 1}"
            origin = complex(10 + 20 * i, 10 + 20 * side)
            lines.append(f"place {ref} Offset Sample {face} {origin.real:g} {origin.imag:g} {90 * i} X X")
            for number, p, size, drill in [("A", -1 + 2j, 1.8, 1), ("B", 3 - 2j, 1.6, 0.8)]:
                if side:
                    p = -p.conjugate()
                at = origin + p * (1j**i)
                expected.append(["pad", f"{ref}.{number}", "X", at.real, at.imag, size, drill])
    source.write_text("\n".join(lines))
    run(0, "rules", source)
    board = shop.export(source, "draft")
    ipc_check(shop, board, expected)
    assert not shop.drc(board)["violations"]
    print("KiCad IPC-D-356 verified signed offsets across eight mounting orientations")


def collision(shop):
    source = shop.path / "overlap.etch"
    source.write_text(
        "board Tight 18 10\nnet X\nfootprint Test\nhole 1 0 0 1.8 1\nbody -2 -2 2 2 0.25\nend\n"
        "place J1 Test Part F 4 5 0 X\nplace J2 Test Part F 8.4 5 90 X\ntrack X F 0.3 4 5 8.4 5"
    )
    assert "[courtyard]" in run(1, "rules", source)
    drc = shop.drc(shop.export(source, "draft"))
    assert any("courtyard" in v["type"] for v in drc["violations"]), drc
    print("Both engines detected overlapping courtyards with clear copper")


if __name__ == "__main__":
    with TemporaryDirectory() as work:
        shop = Workshop(work)
        face_proof(shop)
        sweep_rotations(shop)
        collision(shop)
