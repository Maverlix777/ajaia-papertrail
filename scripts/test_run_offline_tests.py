from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


RUNNER = Path(__file__).resolve().with_name("run_offline_tests.py")


class OfflineRunnerTest(unittest.TestCase):
    def run_fixture(self, assertion=None):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            if assertion is not None:
                suite = root / "tests"
                suite.mkdir()
                (suite / "test_fixture.py").write_text(
                    "import unittest\n\n"
                    "class FixtureTest(unittest.TestCase):\n"
                    "    def test_result(self):\n"
                    f"        {assertion}\n",
                    encoding="utf-8",
                )
            return subprocess.run(
                [sys.executable, str(RUNNER), "--root", str(root)],
                cwd=root,
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
            )

    def test_failing_suite(self):
        result = self.run_fixture("self.fail('deliberate failure')")
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("unittest (tests) | FAIL | 1 test (failures=1), exit code 1", result.stdout.splitlines())

    def test_passing_suite(self):
        result = self.run_fixture("self.assertTrue(True)")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("unittest (tests) | PASS | 1 test", result.stdout.splitlines())

    def test_empty_fixture_skips_vitest(self):
        result = self.run_fixture()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("vitest unit | SKIPPED | node_modules not installed", result.stdout.splitlines())


if __name__ == "__main__":
    unittest.main()
