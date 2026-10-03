#!/usr/bin/env python3

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = REPO_ROOT / "graphify-out"
VENV_DIR = REPO_ROOT / ".graphify-venv"
CORPUS_DIR = REPO_ROOT / ".graphify-corpus"
MIN_PYTHON = (3, 10)
ENV_FILES = [".env.local", ".env"]
PROVIDER_KEYS = [
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "MOONSHOT_API_KEY",
    "GOOGLE_API_KEY",
    "GEMINI_API_KEY",
]
CODE_ONLY_ENV = "GRAPHIFY_CODE_ONLY"

COMMON_CORPUS_ITEMS = [
    "src",
    "scripts",
    "package.json",
    "tsconfig.json",
    "next.config.ts",
    "electrobun.config.ts",
]

DOC_CORPUS_ITEMS = [
    "lib",
    "resources",
    "README.md",
    ".env.example",
    "campaign_compliance_ai_project_brief.md",
    "EVALUATION_IMPROVEMENT_SUMMARY.md",
    "failure-analysis.md",
]

CODE_ONLY_CORPUS_ITEMS = ["lib/ai"]


def run_command(command: list[str], *, cwd: Path | None = None, env: dict[str, str] | None = None) -> None:
    completed = subprocess.run(command, cwd=cwd or REPO_ROOT, env=env)
    if completed.returncode != 0:
        raise SystemExit(completed.returncode)


def ensure_output_dir() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


def python_version(python_bin: Path) -> tuple[int, int] | None:
    result = subprocess.run(
        [str(python_bin), "-c", "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}')"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        return None
    try:
        major, minor = result.stdout.strip().split(".")
        return int(major), int(minor)
    except ValueError:
        return None


def resolve_bootstrap_python() -> Path:
    candidates = [
        os.environ.get("GRAPHIFY_PYTHON"),
        "/opt/homebrew/bin/python3",
        "/usr/local/bin/python3",
        "/usr/bin/python3",
        shutil.which("python3"),
    ]

    seen: set[str] = set()
    for candidate in candidates:
        if not candidate:
            continue
        if candidate in seen:
            continue
        seen.add(candidate)

        python_bin = Path(candidate)
        if not python_bin.exists():
            continue

        version = python_version(python_bin)
        if version and version >= MIN_PYTHON:
            return python_bin

    raise SystemExit("Graphify requires Python 3.10+. Set GRAPHIFY_PYTHON to a compatible interpreter if needed.")


def ensure_venv() -> Path:
    bootstrap_python = resolve_bootstrap_python()
    venv_python = VENV_DIR / "bin" / "python3"
    if venv_python.exists():
        version = python_version(venv_python)
        if not version or version < MIN_PYTHON:
            shutil.rmtree(VENV_DIR)
    if not venv_python.exists():
        run_command([str(bootstrap_python), "-m", "venv", str(VENV_DIR)])
    return venv_python


def has_graphify(python_bin: Path) -> bool:
    result = subprocess.run(
        [str(python_bin), "-c", "import graphify"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return result.returncode == 0


def install_graphify() -> Path:
    ensure_output_dir()
    python_bin = ensure_venv()
    if has_graphify(python_bin):
        return python_bin

    pip_install = [
        str(python_bin),
        "-m",
        "pip",
        "install",
        "--upgrade",
        "pip",
        "graphifyy",
        "openai",
    ]

    try:
        run_command(pip_install)
        return python_bin
    except SystemExit:
        bootstrap_python = resolve_bootstrap_python()
        fallback_install = [
            str(bootstrap_python),
            "-m",
            "pip",
            "install",
            "--break-system-packages",
            "--user",
            "graphifyy",
            "openai",
        ]
        run_command(fallback_install)
        return bootstrap_python


def graphify_command(python_bin: Path) -> list[str]:
    if python_bin == resolve_bootstrap_python():
        return [str(python_bin), "-m", "graphify"]
    return [str(VENV_DIR / "bin" / "graphify")]


def rebuild_corpus(include_docs: bool) -> None:
    CORPUS_DIR.mkdir(parents=True, exist_ok=True)
    corpus_output_dir = CORPUS_DIR / "graphify-out"
    corpus_output_dir.mkdir(parents=True, exist_ok=True)

    for child in CORPUS_DIR.iterdir():
        if child.name == "graphify-out":
            continue
        if child.is_symlink():
            child.unlink(missing_ok=True)
        elif child.is_dir():
            shutil.rmtree(child)
        else:
            child.unlink(missing_ok=True)

    corpus_items = COMMON_CORPUS_ITEMS + (DOC_CORPUS_ITEMS if include_docs else CODE_ONLY_CORPUS_ITEMS)
    if not include_docs:
        # Graphify treats JSON configuration as a document. Leave it out of the
        # AST-only corpus so `graphify update` remains entirely local.
        corpus_items = [item for item in corpus_items if not item.endswith(".json")]

    for item in corpus_items:
        source = REPO_ROOT / item
        if not source.exists():
            continue
        target = CORPUS_DIR / item
        target.parent.mkdir(parents=True, exist_ok=True)
        # Graphify does not follow directory symlinks while discovering source
        # files. Stage real copies so both full extracts and incremental updates
        # see the selected project corpus.
        if source.is_dir():
            shutil.copytree(source, target, dirs_exist_ok=True)
        else:
            shutil.copy2(source, target)


def reset_corpus_outputs() -> None:
    corpus_output_dir = CORPUS_DIR / "graphify-out"
    if corpus_output_dir.exists():
        shutil.rmtree(corpus_output_dir)
    corpus_output_dir.mkdir(parents=True, exist_ok=True)


def load_project_env() -> dict[str, str]:
    env = dict(os.environ)
    for filename in ENV_FILES:
        path = REPO_ROOT / filename
        if not path.exists():
            continue
        for raw_line in path.read_text().splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip("'").strip('"')
            if value:
                env[key] = value
    return env


def has_provider_key(env: dict[str, str]) -> bool:
    return any(env.get(key) for key in PROVIDER_KEYS)


def wants_code_only(env: dict[str, str]) -> bool:
    value = env.get(CODE_ONLY_ENV, "").strip().lower()
    return value in {"1", "true", "yes", "on"}


def sync_outputs() -> None:
    ensure_output_dir()
    corpus_output_dir = CORPUS_DIR / "graphify-out"
    if not corpus_output_dir.exists():
        return

    for name in ["graph.json", "graph.html", "GRAPH_REPORT.md", "GRAPH_TREE.html", "wiki", "memory"]:
        target = OUTPUT_DIR / name
        if target.is_dir():
            shutil.rmtree(target)
        elif target.exists():
            target.unlink()

    for child in corpus_output_dir.iterdir():
        if child.name.startswith("."):
            continue
        target = OUTPUT_DIR / child.name
        if child.is_dir():
            shutil.copytree(child, target, dirs_exist_ok=True)
        else:
            shutil.copy2(child, target)


def build_wiki(python_bin: Path) -> None:
    corpus_graph = CORPUS_DIR / "graphify-out" / "graph.json"
    if not corpus_graph.exists():
        raise SystemExit("Graphify graph.json not found. Run the base graph build before requesting wiki output.")

    wiki_output = CORPUS_DIR / "graphify-out" / "wiki"
    snippet = """
import json
from pathlib import Path
from graphify.build import build_from_json
from graphify.cluster import cluster
from graphify.wiki import to_wiki

graph_path = Path(r'{graph_path}')
output_dir = Path(r'{output_dir}')
data = json.loads(graph_path.read_text())
G = build_from_json(data)
communities = cluster(G)
count = to_wiki(G, communities, output_dir)
print(count)
""".format(graph_path=str(corpus_graph), output_dir=str(wiki_output))

    run_command([str(python_bin), "-c", snippet], cwd=REPO_ROOT)


def run_graphify(mode: str, extra_args: list[str]) -> None:
    python_bin = install_graphify()
    env = load_project_env()
    include_docs = has_provider_key(env) and not wants_code_only(env)
    rebuild_corpus(include_docs=include_docs)
    if include_docs and mode != "update":
        reset_corpus_outputs()

    has_existing_graph = (CORPUS_DIR / "graphify-out" / "graph.json").exists()
    if mode == "update" and has_existing_graph:
        command = graphify_command(python_bin) + ["update", str(CORPUS_DIR)]
    else:
        command = graphify_command(python_bin) + ["extract", str(CORPUS_DIR)]

    if not include_docs and command[1] == "extract":
        command.append("--code-only")
    command.extend(extra_args)
    if not include_docs:
        print(
            "Running Graphify in code-only mode. "
            "Set GRAPHIFY_CODE_ONLY=0 and provide an LLM provider key to include markdown and compliance-corpus relationships.",
            file=sys.stderr,
        )
    run_command(command, cwd=REPO_ROOT, env=env)
    # `extract --code-only` writes the raw graph but does not produce the
    # report or HTML visualization. Generate them locally without attempting
    # LLM community labels when this is the first graph build.
    if mode == "update" and not has_existing_graph and not include_docs:
        run_command(
            graphify_command(python_bin) + ["cluster-only", str(CORPUS_DIR), "--no-label"],
            cwd=REPO_ROOT,
            env=env,
        )
    if mode == "wiki":
        build_wiki(python_bin)
    sync_outputs()
    if mode == "no-viz":
        for html_path in [CORPUS_DIR / "graphify-out" / "graph.html", OUTPUT_DIR / "graph.html"]:
            if html_path.exists():
                html_path.unlink()


def main(argv: list[str]) -> None:
    if len(argv) < 2:
        raise SystemExit("Usage: python3 scripts/graphify_workflow.py <install|run|update|wiki|no-viz> [graphify args]")

    mode = argv[1]
    extra_args = argv[2:]

    if mode == "install":
        install_graphify()
        return
    if mode in {"run", "update", "wiki", "no-viz"}:
        run_graphify(mode, extra_args)
        return

    raise SystemExit(f"Unknown mode: {mode}")


if __name__ == "__main__":
    main(sys.argv)
