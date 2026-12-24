#!/usr/bin/env python3
"""Copia a árvore publicada de cada jogo (GitHub Pages = branch main).

Corre no máximo 1× por dia, salvo --force ou --agora (este salta os jogos que já
estão em dia). Sem rede, usa a pasta local
do vscode-projects se existir.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(os.environ.get("HECTOR_ARCADE_ROOT", Path.home() / "Games" / "HectorArcade"))
WWW = ROOT / "www"
GAMES = WWW / "games"
STATE = ROOT / "state"
CATALOG = WWW / "games.json"
DAY = 24 * 60 * 60

SKIP_DIRS = {
    ".git", ".github", ".claude", ".gstack", ".DS_Store",
    "node_modules", "tests", "test-results", "temp", "dev", "docs",
    "tools", "testes",
}
SKIP_FILES = {
    "package.json", "package-lock.json", "playwright.config.js",
    "output.bin", ".gitignore",
}

UA = "HectorArcade/1.0 (local updater; +https://github.com/oliverbill)"


def log(msg: str) -> None:
    print(msg, flush=True)
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "update.log").open("a", encoding="utf-8") as fh:
        fh.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")


def load_catalog() -> list:
    src = CATALOG
    if not src.exists():
        here = Path(__file__).resolve().parent.parent / "www" / "games.json"
        src = here
    return json.loads(src.read_text(encoding="utf-8"))


def get(url: str, dest: Path | None = None) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = r.read()
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        log(f"falhou GET {url}: {e}")
        return None
    if dest is not None:
        dest.write_bytes(data)
    return data


def head_sha(repo: str) -> str | None:
    raw = get(f"https://api.github.com/repos/{repo}/commits/main")
    if not raw:
        return None
    try:
        return json.loads(raw.decode("utf-8")).get("sha")
    except json.JSONDecodeError:
        return None


def copy_tree(src: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for item in src.iterdir():
        name = item.name
        if name in SKIP_DIRS or name in SKIP_FILES:
            continue
        if name.startswith(".") and name not in {"htaccess"}:
            continue
        if item.is_dir():
            copy_tree(item, dest / name)
        else:
            shutil.copy2(item, dest / name)


def install_from_zip(zip_path: Path, dest: Path) -> bool:
    with tempfile.TemporaryDirectory() as td:
        with zipfile.ZipFile(zip_path) as zf:
            zf.extractall(td)
        roots = [p for p in Path(td).iterdir() if p.is_dir()]
        if not roots:
            return False
        staging = dest.parent / (dest.name + ".new")
        if staging.exists():
            shutil.rmtree(staging)
        copy_tree(roots[0], staging)
        if dest.exists():
            shutil.rmtree(dest)
        staging.rename(dest)
    return True


def install_from_local(local: str, dest: Path) -> bool:
    src = Path(local)
    if not src.is_dir() or not (src / "index.html").exists():
        return False
    staging = dest.parent / (dest.name + ".new")
    if staging.exists():
        shutil.rmtree(staging)
    copy_tree(src, staging)
    if dest.exists():
        shutil.rmtree(dest)
    staging.rename(dest)
    return True


def unpublished(local: str) -> bool:
    """A pasta local tem trabalho que ainda não está no GitHub? Então é ela a mais nova."""
    if not local or not (Path(local) / ".git").exists():
        return False
    def git(*args: str) -> str:
        r = subprocess.run(["git", "-C", local, *args], capture_output=True, text=True, timeout=20)
        return r.stdout.strip() if r.returncode == 0 else ""
    try:
        return bool(git("status", "--porcelain", "--untracked-files=no") or git("log", "--oneline", "@{upstream}..HEAD"))
    except (OSError, subprocess.SubprocessError):
        return False


def update_one(game: dict, force: bool, bootstrap: bool) -> str:
    gid = game["id"]
    dest = GAMES / gid
    sha_file = STATE / f"sha-{gid}"
    old = sha_file.read_text(encoding="utf-8").strip() if sha_file.exists() else ""
    local = game.get("local") or ""
    GAMES.mkdir(parents=True, exist_ok=True)
    STATE.mkdir(parents=True, exist_ok=True)

    # instalação: prefere a pasta local (rápido, offline); o dia-a-dia vem do GitHub
    if bootstrap and install_from_local(local, dest):
        sha_file.write_text("local", encoding="utf-8")
        return "local"

    if unpublished(local) and install_from_local(local, dest):
        sha_file.write_text("local", encoding="utf-8")
        return "local"

    sha = head_sha(game["repo"])
    if sha and sha == old and dest.exists() and not force:
        return "igual"
    if sha:
        zip_url = f"https://github.com/{game['repo']}/archive/refs/heads/main.zip"
        with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            if get(zip_url, tmp_path) and install_from_zip(tmp_path, dest):
                sha_file.write_text(sha, encoding="utf-8")
                return "github"
        finally:
            tmp_path.unlink(missing_ok=True)
    if dest.exists():
        return "manteve"
    if install_from_local(local, dest):
        sha_file.write_text(sha or "local", encoding="utf-8")
        return "local"
    return "falhou"


def stale(force: bool) -> bool:
    if force:
        return True
    stamp = STATE / "last-check"
    if not stamp.exists():
        return True
    try:
        last = float(stamp.read_text().strip())
    except ValueError:
        return True
    return (time.time() - last) >= DAY


def write_status(ok: bool, results: dict) -> None:
    STATE.mkdir(parents=True, exist_ok=True)
    payload = {
        "checkedAt": int(time.time()),
        "ok": ok,
        "games": results,
    }
    (STATE / "last-check").write_text(str(time.time()), encoding="utf-8")
    (WWW / "status.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> int:
    bootstrap = "--bootstrap" in sys.argv
    force = "--force" in sys.argv or bootstrap
    if not stale(force or "--agora" in sys.argv):
        log("atualização pulada (menos de 24h)")
        return 0
    WWW.mkdir(parents=True, exist_ok=True)
    GAMES.mkdir(parents=True, exist_ok=True)
    games = load_catalog()
    results = {}
    ok = True
    for i, g in enumerate(games):
        (STATE / "progress.json").write_text(
            json.dumps({"done": i, "total": len(games), "title": g["title"]}), encoding="utf-8")
        kind = update_one(g, force=force, bootstrap=bootstrap)
        results[g["id"]] = kind
        log(f"{g['id']}: {kind}")
        if kind == "falhou":
            ok = False
    write_status(ok, results)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
