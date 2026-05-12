#!/usr/bin/env python3

from __future__ import annotations

import os
import subprocess
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPT_PATH = REPO_ROOT / "scripts" / "pre-push-graphify.sh"


HOOK_CONTENT = f"""#!/bin/zsh
set -euo pipefail
"{SCRIPT_PATH}" "$@"
"""


def main() -> None:
    hook_path = Path(
        subprocess.check_output(
            ["git", "rev-parse", "--git-path", "hooks/pre-push"],
            cwd=REPO_ROOT,
            text=True,
        ).strip()
    )
    if not hook_path.is_absolute():
        hook_path = REPO_ROOT / hook_path

    hook_path.write_text(HOOK_CONTENT)
    os.chmod(hook_path, 0o755)
    os.chmod(SCRIPT_PATH, 0o755)
    print(f"Installed Graphify pre-push hook at {hook_path}")


if __name__ == "__main__":
    main()
