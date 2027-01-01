#!/usr/bin/env python3
"""Build the browser demo into a new folder: python3 build_web.py site

Copies the page and rextuul.py, and adds Python for the browser (Pyodide,
downloaded once and checked against the hash below).
"""
from __future__ import annotations

import base64
import hashlib
import io
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PYODIDE_VERSION = "314.0.8"
PYODIDE_SHA512 = (
    "74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ=="
)
PYODIDE_FILES = (
    "pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json",
)


def add_pyodide(target: Path) -> None:
    url = f"https://registry.npmjs.org/pyodide/-/pyodide-{PYODIDE_VERSION}.tgz"
    with urllib.request.urlopen(url, timeout=120) as response:
        package = response.read()
    digest = base64.b64encode(hashlib.sha512(package).digest()).decode()
    if digest != PYODIDE_SHA512:
        raise SystemExit(f"Pyodide {PYODIDE_VERSION} does not match its recorded hash")
    target.mkdir()
    with tarfile.open(fileobj=io.BytesIO(package), mode="r:gz") as archive:
        for name in PYODIDE_FILES:
            member = archive.extractfile(f"package/{name}")
            assert member is not None, name
            (target / name).write_bytes(member.read())
    (target / "NOTICE.txt").write_text(
        f"Pyodide {PYODIDE_VERSION}, unmodified, https://pyodide.org\n"
        "Mozilla Public License 2.0, https://www.mozilla.org/MPL/2.0/\n"
        "Source: https://github.com/pyodide/pyodide\n"
        "It contains CPython, https://docs.python.org/3/license.html\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    site = Path(sys.argv[1])
    if site.exists():
        raise SystemExit(f"{site} already exists")
    shutil.copytree(ROOT / "web", site, ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copyfile(ROOT / "rextuul.py", site / "rextuul.py")
    add_pyodide(site / "pyodide")
    print(f"Built {site}")
