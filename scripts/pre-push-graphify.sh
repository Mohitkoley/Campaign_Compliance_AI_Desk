#!/bin/zsh

set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

echo "[graphify pre-push] refreshing code-only graph..."
GRAPHIFY_CODE_ONLY=1 python3 scripts/graphify_workflow.py run >/dev/null

git add graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json

# Skip commit if only built_at_commit changed (which always changes on each run).
# Compare graph content as parsed JSON, ignoring the built_at_commit field.
only_meta_changed() {
  python3 -c "
import json, sys
try:
    staged = json.load(open('graphify-out/graph.json'))
    committed = json.loads(__import__('subprocess').check_output(['git','show','HEAD:graphify-out/graph.json']).decode())
    for k in staged:
        if k == 'built_at_commit':
            continue
        if staged[k] != committed.get(k):
            sys.exit(1)
    sys.exit(0)
except Exception:
    sys.exit(1)
" 2>/dev/null || return 1
  return 0
}

if ! git diff --cached --quiet -- graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json; then
  # Check if only graph.json changed with just built_at_commit, and other files unchanged
  json_only_meta=true
  if git diff --cached --name-only -- graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json 2>/dev/null | grep -q .; then
    json_only_meta=false
  fi
  if $json_only_meta && only_meta_changed; then
    echo "[graphify pre-push] only built_at_commit changed (no-op). Unstaging."
    git reset -- graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json 2>/dev/null || true
    exit 0
  fi
fi

if git diff --cached --quiet -- graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json; then
  echo "[graphify pre-push] graph artifacts unchanged."
  exit 0
fi

if [ "${GRAPHIFY_HOOK_DRY_RUN:-0}" = "1" ]; then
  echo "[graphify pre-push] dry run: graph artifacts changed and would be committed."
  exit 0
fi

echo "[graphify pre-push] graph artifacts changed. Creating an update commit and stopping this push."
git commit -m "chore: update graphify knowledge" -- graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json >/dev/null

cat <<'EOF'
[graphify pre-push] Created commit: chore: update graphify knowledge
[graphify pre-push] Push stopped so the new commit can be included.
[graphify pre-push] Run git push again.
EOF

exit 1
