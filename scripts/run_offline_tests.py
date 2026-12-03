import argparse
import os
from pathlib import Path
import re
import subprocess
import sys


TIMEOUT_SECONDS = 120
EXCLUDED_DIRECTORIES = {"node_modules", ".git", ".next"}


def unittest_directories(root):
    for directory, subdirectories, files in os.walk(root):
        subdirectories[:] = sorted(set(subdirectories) - EXCLUDED_DIRECTORIES)
        if any(name.startswith("test_") and name.endswith(".py") for name in files):
            yield Path(directory)


def run_suite(name, command, root, summarize):
    try:
        result = subprocess.run(
            command,
            cwd=root,
            env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
            timeout=TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return name, "FAIL", f"timed out after {TIMEOUT_SECONDS} seconds"
    except OSError as error:
        return name, "FAIL", f"could not start: {error.strerror}"

    detail = summarize(result.stdout)
    if result.returncode or not detail:
        exit_detail = f"exit code {result.returncode}"
        detail = f"{detail}, {exit_detail}" if detail else exit_detail
    return name, "FAIL" if result.returncode else "PASS", detail


def vitest_summary(output):
    match = re.search(r"^\s*Tests[ \t]+(.+)$", output, re.MULTILINE)
    return match[1].strip() if match else ""


def typecheck_summary(output):
    errors = len(re.findall(r"\berror TS\d+:", output))
    return f"{errors} TypeScript error(s)" if errors else ""


def unittest_summary(output):
    match = re.search(r"^Ran (\d+ tests?) in ", output, re.MULTILINE)
    if not match:
        return ""
    outcome = re.search(r"^(?:OK|FAILED) \(([^\n]+)\)$", output, re.MULTILINE)
    return f"{match[1]} ({outcome[1]})" if outcome else match[1]


def main():
    parser = argparse.ArgumentParser(description="Run locally available test suites.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    root = parser.parse_args().root.resolve()
    if not root.is_dir():
        parser.error(f"root is not a directory: {root}")

    rows = []
    for name, binary, args, summarize in (
        ("vitest unit", "vitest", ["run"], vitest_summary),
        ("typecheck", "tsc", ["--noEmit", "--incremental", "false"], typecheck_summary),
    ):
        executable = root / "node_modules" / ".bin" / binary
        if executable.exists():
            rows.append(run_suite(name, [str(executable), *args], root, summarize))
        else:
            rows.append((name, "SKIPPED", "node_modules not installed"))

    rows.append(("Playwright e2e", "SKIPPED", "needs browser + local server, not offline-only"))
    for directory in unittest_directories(root):
        name = f"unittest ({directory.relative_to(root).as_posix()})"
        command = [sys.executable, "-m", "unittest", "discover", "-s", str(directory), "-t", str(directory)]
        rows.append(run_suite(name, command, root, unittest_summary))

    print("suite | status | detail")
    for row in rows:
        print(" | ".join(row))
    return int(any(status == "FAIL" for _, status, _ in rows))


if __name__ == "__main__":
    sys.exit(main())
