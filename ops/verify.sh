#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
suite=${1:-core}
case "$suite" in
  integrity|core|worker|browser|daily|all) ;;
  *) echo "Unknown suite" >&2; exit 2 ;;
esac
candidate=$(python3 -c 'import json;print(json.load(open("ops/targets.json"))["r1"])')
[[ -z ${2:-} || $2 == "$candidate" ]] || { echo "Candidate SHA mismatch" >&2; exit 2; }
lab=$(mktemp -d)
trap 'rm -rf -- "$lab"' EXIT
for key in rc2 r1 daily; do
  sha=$(python3 -c 'import json,sys;print(json.load(open("ops/targets.json"))[sys.argv[1]])' "$key")
  [[ $sha =~ ^[a-f0-9]{40}$ && $(git rev-parse --verify "$sha^{commit}") == "$sha" ]]
  mkdir "$lab/$key"
  git archive "$sha" | tar -x -C "$lab/$key"
done
python3 ops/check.py "$lab" "$suite"
