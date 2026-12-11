#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
THREE_ROOT="$(cd "$HERE/../node_modules/three" && pwd)"
ESBUILD="$HERE/../node_modules/.bin/esbuild"
TMP="$HERE/source/.viewer-bundle.js"
"$ESBUILD" "$HERE/source/viewer.js" --bundle --format=iife --minify \
  --alias:three="$THREE_ROOT/build/three.module.js" \
  --alias:three/addons="$THREE_ROOT/examples/jsm" \
  --outfile="$TMP"
python - "$HERE" "$TMP" <<'PY'
import pathlib,sys
here=pathlib.Path(sys.argv[1]);bundle=pathlib.Path(sys.argv[2]).read_text();shell=(here/'source/viewer-shell.html').read_text()
if '/*APP*/' not in shell: raise SystemExit('Viewer shell marker missing')
(here/'Character-001.html').write_text(shell.replace('/*APP*/',bundle))
print('Created standalone HTML:',(here/'Character-001.html').stat().st_size,'bytes')
PY
rm -f "$TMP"
