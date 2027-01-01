"""Run fixed, synthetic checks in disposable source copies. Python 3.10+, Node 24."""
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

OPS = Path(__file__).resolve().parent
TARGETS = json.loads((OPS / 'targets.json').read_text())
SUITES = {'integrity', 'core', 'worker', 'browser', 'daily', 'all'}
PROBES = [
    'B adaptive rank', 'R01 ', 'E EXPIRED', 'E conflicts', 'C bounded retry',
    'D proposals', 'Atomic budget', 'G5 revoke', 'Cycle combines', 'R1 CANCEL OPEN '
]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def run(path, *args):
    return subprocess.check_output(args, cwd=path, text=True, stderr=subprocess.STDOUT)


def core(path, count):
    tests = sorted(str(p.relative_to(path)) for p in (path / 'tests').glob('*.test.mjs'))
    require(tests, 'no test files')
    tap = run(path, 'node', '--test', '--test-reporter=tap', *tests)
    names = Counter(re.findall(r'^ok \d+ - (.+)$', tap, re.M))
    for key, value in dict(tests=count, pass_=count, fail=0, skipped=0, cancelled=0, todo=0).items():
        require(f'# {key.rstrip("_")} {value}' in tap.splitlines(), f'unexpected TAP {key}')
    require(names.total() == count, 'TAP identities incomplete')
    return names


def check(root, suite):
    require(suite in SUITES, 'unknown suite')
    require(run(root, 'node', '-p', 'process.versions.node.split(".")[0]').strip() == '24', 'Node 24 required')
    result = {'suite': suite, 'sources': TARGETS, 'node': run(root, 'node', '-v').strip()}
    rc2, r1, daily = root/'rc2', root/'r1', root/'daily'/'D05'
    for src, manifest in [(rc2, 'SHA256SUMS.txt'), (r1, str(OPS/'r1.sha256')), (daily, 'SHA256SUMS')]:
        run(src, 'sha256sum', '--strict', '-c', manifest)
    run(daily, 'git', 'apply', '--check', 'activation.proposal.diff')
    result['integrity'] = 'PASS'
    if suite in ('core', 'all'):
        old, new = core(rc2, 88), core(r1, 140)
        require(not old - new, 'missing legacy identity')
        result['core'] = dict(rc2=old.total(), r1=new.total(), added=(new-old).total())
        result['synthetic_proxies'] = {}
        for i, prefix in enumerate(PROBES, 1):
            hits = sum(n for name, n in new.items() if name.startswith(prefix))
            require(hits == (6 if i == 10 else 1), f'check PCB-{i:02}')
            result['synthetic_proxies'][f'PCB-{i:02}'] = hits
    if suite in ('worker', 'browser', 'daily', 'all'):
        require((OPS/'node_modules').is_dir(), 'run npm ci in ops')
        result['lock_sha256'] = hashlib.sha256((OPS/'package-lock.json').read_bytes()).hexdigest()
        for src in (r1, daily):
            dest = src/'node_modules'
            if not dest.is_symlink():
                dest.symlink_to(OPS/'node_modules', target_is_directory=True)
            require(dest.resolve() == (OPS/'node_modules').resolve(), 'unexpected dependencies')
    if suite in ('worker', 'all'):
        run(r1, 'node', 'tools/check-d1.mjs')
        run(r1, 'node', 'tools/check-worker.mjs')
        result['worker'] = 'PASS'
    if suite in ('browser', 'all'):
        exe = os.getenv('CHROMIUM') or shutil.which('google-chrome') or shutil.which('chromium')
        require(exe, 'Chrome/Chromium required')
        os.environ['CHROMIUM'] = exe
        result['browser_version'] = run(root, exe, '--version').strip()
        run(r1, 'node', 'tools/check-forms.mjs')
        run(r1, 'node', 'tools/check-ui.mjs')
        result['browser'] = 'PASS'
    if suite in ('daily', 'all'):
        run(daily, 'node', 'check-config.cjs')
        run(daily, 'node', 'verify.mjs')
        result['daily_off'] = 'PASS'
    return result


if __name__ == '__main__':
    try:
        summary = check(Path(sys.argv[1]).resolve(), sys.argv[2])
    except subprocess.CalledProcessError as error:
        print('FAILED', error.cmd[:2], 'exit', error.returncode, file=sys.stderr)
        if not os.getenv('GITHUB_ACTIONS'):
            print(error.output[-1200:], file=sys.stderr)
        sys.exit(1)
    print(json.dumps(summary, indent=2))
