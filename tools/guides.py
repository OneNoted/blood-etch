from pathlib import Path
import re
import shlex
import shutil
import subprocess
from tempfile import TemporaryDirectory

from interop import Workshop
from oracle import run


GUIDES = ["README.md", "docs/matrix.md", "docs/decoder.md", "docs/probing.md",
          "docs/production.md", "docs/routing.md", "docs/layout.md", "docs/studio.md"]
FINDINGS = {"grade", "inject", "diagnose", "filter", "changes"}


def project(work):
    for folder in ["src", "examples", "bench", "lab", "viewer", "studio", "decoder"]:
        shutil.copytree(folder, work / folder)
    shutil.copy("package.blood", work)
    (work / "build").mkdir()
    shutil.copy("build/placement.wasm", work / "build/placement.wasm")
    shutil.copy("examples/underside.edit", work / "Beacon.edit")


def local_args(args):
    for arg in args:
        assert not Path(arg).is_absolute() and ".." not in Path(arg).parts, arg


def verify(guide, shop, actions):
    project(shop.path)
    count = 0
    fenced = False
    for line in Path(guide).read_text().splitlines():
        if line.startswith("```"):
            fenced = line == "```sh"
            continue
        if not fenced:
            continue
        if line == "mkdir lantern-job":
            (shop.path / "lantern-job").mkdir()
        if line.startswith("kicad-cli pcb export "):
            args = shlex.split(line)[1:]
            local_args(args)
            shop.cli(*args)
            continue
        if not re.match("mise run (run|lab|studio|decoder) -- ", line):
            continue
        words = shlex.split(line)
        args = words[4:]
        if words[2] != "run":
            args.insert(0, words[2])
        local_args(args)
        if args[0] != "--help":
            actions.add(args[0])
        result = subprocess.run(["transfusion", "run", "--", *args], cwd=shop.path, env=shop.env,
                                capture_output=True, text=True, timeout=30)
        finding = args[0] in FINDINGS or (args[0] == "decode" and args[3] == "111/111")
        assert result.returncode == int(finding), (guide, line, result)
        count += 1
    print(guide, count, "commands verified")


def check_links():
    for path in [Path("README.md"), *Path("docs").rglob("*.md")]:
        text = path.read_text()
        assert text.count("```") % 2 == 0, path
        for line in text.splitlines():
            if "```" not in line:
                assert line.count("`") % 2 == 0, (path, line)
        for link in re.findall(r"\]\(([^)]+)\)", text):
            if "://" not in link:
                assert (path.parent / link.split("#")[0]).exists(), (path, link)


check_links()
commands = set()
for guide in GUIDES:
    with TemporaryDirectory() as work:
        verify(guide, Workshop(work), commands)
catalog = {line.split()[0] for line in run(0, "help", "all").splitlines() if line.startswith("  ")}
assert catalog == commands, (catalog-commands, commands-catalog)
print(f"Verified examples for all {len(commands)} commands")
