#!/bin/zsh

set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

echo "[graphify pre-push] refreshing code-only graph..."
GRAPHIFY_CODE_ONLY=1 python3 scripts/graphify_workflow.py run >/dev/null

git add graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json

# Check if the only change is the built_at_commit field (which always changes).
# If so, skip the commit to avoid an infinite loop.
if ! git diff --cached --quiet -- graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json; then
  # Count non-built_at_commit diff lines on staged graph.json
  non_meta_lines=$(git diff --cached -- graphify-out/graph.json | grep -E '^[+-]' | grep -v '^[+-]{3}' | grep -c -v 'built_at_commit' 2>/dev/null || true)
  other_changed=$(git diff --cached --name-only -- graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json 2>/dev/null | grep -c . || true)

  if [ "$non_meta_lines" -eq 0 ] && [ "$other_changed" -eq 0 ]; then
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
