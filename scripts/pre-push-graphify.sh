#!/bin/zsh

set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

echo "[graphify pre-push] refreshing code-only graph..."
GRAPHIFY_CODE_ONLY=1 python3 scripts/graphify_workflow.py run >/dev/null

# Reset commit-hash stamps in generated files to HEAD's values.
# This avoids infinite loops: each regenerated graph stamps the current HEAD hash,
# so committing it changes HEAD, and the next run always sees a diff.
python3 -c "
import json, re, subprocess

def head_file(path):
    try:
        return subprocess.check_output(['git','show','HEAD:'+path], stderr=subprocess.DEVNULL).decode()
    except Exception:
        return None

# graph.json: reset built_at_commit
head_json = head_file('graphify-out/graph.json')
if head_json:
    head_data = json.loads(head_json)
    prev = head_data.get('built_at_commit', '')
    if prev:
        current = json.load(open('graphify-out/graph.json'))
        current['built_at_commit'] = prev
        with open('graphify-out/graph.json', 'w') as f:
            json.dump(current, f, indent=2)

# GRAPH_REPORT.md: reset the commit hash line
head_report = head_file('graphify-out/GRAPH_REPORT.md')
if head_report:
    m = re.search(r'Built from commit: \x60([^\x60]+)\x60', head_report)
    if m:
        prev_hash = m.group(1)
        path = 'graphify-out/GRAPH_REPORT.md'
        content = open(path).read()
        content = re.sub(r'Built from commit: \x60[^\x60]+\x60', 'Built from commit: \x60' + prev_hash + '\x60', content)
        with open(path, 'w') as f:
            f.write(content)
" 2>/dev/null || true

git add graphify-out/graph.json graphify-out/graph.html graphify-out/GRAPH_REPORT.md graphify-out/manifest.json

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
