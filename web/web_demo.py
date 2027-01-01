"""Runs rextuul.py itself for the browser page.

The page hands over files and settings. This writes them to a folder, calls the
same command line and viewer that a terminal would, and hands back the output.
"""
from __future__ import annotations

import contextlib
import io
import json
import os
import shutil
import sys
import types
from argparse import Namespace
from pathlib import Path

# The browser has no terminal to put in raw mode, and only the key loop needs these.
for name in ("termios", "tty"):
    sys.modules.setdefault(name, types.ModuleType(name))

import rextuul  # noqa: E402

FOLDER = Path("/pictures")
TALL = 100_000  # Rows. The page scrolls, so the viewer never has to cut anything off.


def run(*arguments: str) -> str:
    """One run of the command line. Returns what it printed."""
    before, sys.argv = sys.argv, ["rextuul.py", *arguments]
    output = io.StringIO()
    try:
        with contextlib.redirect_stdout(output):
            rextuul.main()
    except SystemExit as stop:
        output.write(f"{stop}\n")
    finally:
        sys.argv = before
    return output.getvalue()


def view(path: Path, columns: int) -> list[str]:
    """What --watch shows for one file, without its key line."""
    os.environ["COLUMNS"], os.environ["LINES"] = str(columns), str(TALL)
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        rextuul._WatchRenderer([path], Namespace(target_cols=None))._draw()
    picture = output.getvalue().split("\033[H\033[2J", 1)[1].split(f"\033[{TALL};1H", 1)[0]
    return picture.rstrip("\r\n").split("\r\n")


class Demo:
    def __init__(self) -> None:
        self.source = Path()
        self.made = Path()

    def open(self, name: str, data) -> None:
        """data is the browser's own byte array."""
        shutil.rmtree(FOLDER, ignore_errors=True)
        FOLDER.mkdir()
        self.source = FOLDER / Path(name).name
        self.source.write_bytes(data.to_bytes())

    def convert(self, columns: int, dither: int, floyd: bool) -> str:
        """PNG to XP with the chosen settings, or XP to PNG."""
        if self.source.suffix.lower() == ".xp":
            self.made = FOLDER / f"[X2P]{self.source.stem}.png"
            arguments = [str(self.source), "-x"]
        else:
            self.made = FOLDER / f"[P2X]{self.source.stem}.xp"
            arguments = [str(self.source), "-W", str(columns), "-d", str(dither)]
            if floyd:
                arguments.append("-f")
        self.made.unlink(missing_ok=True)
        said = run(*arguments)
        if not self.made.exists():
            raise ValueError(said.strip().split("\n")[-1].strip())
        return said

    def show(self, columns: int) -> str:
        return json.dumps({
            "made": self.made.name,
            "lines": [*view(self.made, columns), "", *view(self.source, columns)],
        })

    def result(self) -> bytes:
        return self.made.read_bytes()
