"""Create an independent ClimbNova movement-analysis preview from the repository."""

import argparse
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


EXTENSION = Path(__file__).resolve().parent


def prepare(repository, revision, output, pose_model):
    if output.exists():
        raise ValueError(f"Choose a new output directory: {output}")
    if pose_model is not None and not pose_model.is_file():
        raise ValueError(f"Could not find the MediaPipe pose model: {pose_model}")
    archive = subprocess.run(
        ["git", "archive", "--format=zip", revision, "--", ".", ":(exclude)extensions"], cwd=repository,
        check=True, capture_output=True,
    ).stdout

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="climbnova-preview-", dir=output.parent) as temporary:
        staged = Path(temporary) / "preview"
        with zipfile.ZipFile(io.BytesIO(archive)) as base:
            base.extractall(staged)
        # Older base revisions predate the movement UI in src/.
        for name in (EXTENSION / "shared-ui.txt").read_text(encoding="utf-8").splitlines():
            destination = staged / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            current = EXTENSION.parents[1] / name
            if current.is_file():
                shutil.copy2(current, destination)
            else:
                # A retired screen or service can still exist in an older base.
                destination.unlink(missing_ok=True)
        shutil.copytree(EXTENSION / "app-overlay", staged, dirs_exist_ok=True)
        backend = staged / "climbing"
        shutil.copytree(EXTENSION / "backend", backend, ignore=shutil.ignore_patterns(".local", ".venv", "__pycache__"))
        package = staged / "package.json"
        manifest = json.loads(package.read_text(encoding="utf-8"))
        manifest["scripts"].update({
            "movement:setup": "node climbing/desktop-preview/setup.cjs",
            "movement:phone": "node climbing/desktop-preview/serve.cjs --phone",
        })
        package.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        model_directory = backend / ".local"
        model_directory.mkdir()
        if pose_model is not None:
            shutil.copy2(pose_model, model_directory / "pose_landmarker_full.task")
        staged.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--pose-model", type=Path, help="Local .task file for running inference; optional for UI testing.")
    parser.add_argument("--repository", type=Path, default=EXTENSION.parents[1])
    parser.add_argument("--base", default="HEAD")
    args = parser.parse_args()
    try:
        prepare(args.repository.resolve(), args.base, args.output.resolve(), args.pose_model.resolve() if args.pose_model else None)
    except subprocess.CalledProcessError as error:
        parser.exit(1, "Could not export the ClimbNova base commit. Use a Git clone that contains it.\n" + error.stderr.decode(errors="replace"))
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Preview created in {args.output.resolve()}")


if __name__ == "__main__":
    main()
