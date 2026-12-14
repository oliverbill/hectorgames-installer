#!/usr/bin/env python3
"""Lista os ficheiros de cada jogo (e do shell) para o pack do telemóvel."""
from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
GAMES_SRC = Path.home() / "Games" / "HectorArcade" / "games"
CATALOG = json.loads((WWW / "games.json").read_text(encoding="utf-8"))

SKIP_DIRS = {
    ".git", ".github", ".claude", ".gstack", ".DS_Store",
    "node_modules", "tests", "test-results", "temp", "dev", "docs",
    "tools", "testes", "worktrees",
}
SKIP_FILES = {
    "package.json", "package-lock.json", "playwright.config.js",
    "output.bin", ".gitignore", "README.md",
}
SKIP_EXT = {".md", ".prd", ".pyc", ".map"}
SKIP_PREFIX = ("preview-", "ZZ_")

SHELL_SKIP = {
    "lan.json", "status.json", "pack.json", "qr.png", "games",
}


def keep_file(path: Path) -> bool:
    name = path.name
    if name in SKIP_FILES or name.startswith("."):
        return False
    if path.suffix.lower() in SKIP_EXT:
        return False
    if name.startswith(SKIP_PREFIX):
        return False
    return True


def walk_files(root: Path) -> list[dict]:
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        base = Path(dirpath)
        for name in filenames:
            p = base / name
            if not keep_file(p):
                continue
            rel = p.relative_to(root).as_posix()
            out.append({"path": rel, "bytes": p.stat().st_size})
    out.sort(key=lambda x: x["path"])
    return out


def main() -> None:
    games = []
    total = 0
    for g in CATALOG:
        src = GAMES_SRC / g["id"]
        if not src.is_dir():
            src = Path(g.get("local", ""))
        if not src.is_dir():
            raise SystemExit(f"jogo em falta: {g['id']}")
        files = walk_files(src)
        b = sum(f["bytes"] for f in files)
        total += b
        games.append({
            "id": g["id"],
            "title": g["title"],
            "pages": g["pages"].rstrip("/") + "/",
            "bytes": b,
            "files": files,
        })
        print(f"{g['id']:32s} {len(files):4d} ficheiros  {b/1e6:6.1f} MB")

    shell = []
    for p in WWW.rglob("*"):
        if not p.is_file():
            continue
        rel = p.relative_to(WWW).as_posix()
        if rel.split("/")[0] in SHELL_SKIP or p.name in SHELL_SKIP:
            continue
        if rel.startswith("icons/") or p.suffix.lower() in {
            ".html", ".css", ".js", ".png", ".gif", ".jpg", ".jpeg",
            ".mp3", ".mp4", ".webmanifest", ".json",
        }:
            if p.name == "pack.json":
                continue
            shell.append({"path": rel, "bytes": p.stat().st_size})
    shell.sort(key=lambda x: x["path"])
    shell_bytes = sum(f["bytes"] for f in shell)
    total += shell_bytes
    print(f"{'shell':32s} {len(shell):4d} ficheiros  {shell_bytes/1e6:6.1f} MB")
    print(f"{'TOTAL':32s} {total/1e6:6.1f} MB")

    pack = {
        "version": f"{total}-{sum(len(g['files']) for g in games)+len(shell)}",
        "pagesOrigin": "https://oliverbill.github.io",
        "bytes": total,
        "shell": {"bytes": shell_bytes, "files": shell},
        "games": games,
    }
    dest = WWW / "pack.json"
    dest.write_text(json.dumps(pack, ensure_ascii=False), encoding="utf-8")
    print("escreveu", dest, dest.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
