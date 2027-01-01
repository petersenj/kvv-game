"""Validate the packaged survey with no downloads or writes to the game data."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
# build-db-platforms.py --check fetches the original web pages. Keep that
# importer outside the offline checks, like the city / imagery downloads.
CHECKS = (
    "sidetracks", "speeds", "line-tunnels", "nordstadt-cutting", "neureut-underpass", "loops", "platforms", "rail-furniture",
    "rail-signals", "river-bridges", "overpasses", "depot-buildings", "catenary", "region",
    "street-rails",
)
CHECKS += ("track-walls",)


def main():
    if not __debug__:
        raise RuntimeError("The import checks need Python assertions enabled")
    with TemporaryDirectory() as empty:
        for name in CHECKS:
            args = ["--check"]
            # Ignore any machine-specific imagery or CityJSON caches. Validate
            # the shipped buildings against the current railway geometry.
            if name == "region":
                args = [empty, "--check-geometry"]
            if name == "catenary":
                args.extend(["--surfaces", empty])
            print(f"Checking {name}", flush=True)
            command = [sys.executable, f"scripts/build-{name}.py", *args]
            subprocess.run(command, cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
