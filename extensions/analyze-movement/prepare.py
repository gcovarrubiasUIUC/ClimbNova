"""Create an independent ClimbNova movement-analysis preview from the repository."""

import argparse
import io
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


BASE_REVISION = "10080d4e337c3040d6387a23c2d549c9c30d63de"
EXTENSION = Path(__file__).resolve().parent


def prepare(repository, revision, output, pose_model):
    if output.exists():
        raise ValueError(f"Choose a new output directory: {output}")
    if not pose_model.is_file():
        raise ValueError(f"Could not find the MediaPipe pose model: {pose_model}")
    archive = subprocess.run(
        ["git", "archive", "--format=zip", revision], cwd=repository,
        check=True, capture_output=True,
    ).stdout

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="climbnova-preview-", dir=output.parent) as temporary:
        staged = Path(temporary) / "preview"
        with zipfile.ZipFile(io.BytesIO(archive)) as base:
            base.extractall(staged)
        shutil.copytree(EXTENSION / "app-overlay", staged, dirs_exist_ok=True)
        backend = staged / "climbing"
        shutil.copytree(EXTENSION / "backend", backend)
        model_directory = backend / ".local"
        model_directory.mkdir()
        shutil.copy2(pose_model, model_directory / "pose_landmarker_full.task")
        staged.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--pose-model", type=Path, required=True)
    parser.add_argument("--repository", type=Path, default=EXTENSION.parents[1])
    parser.add_argument("--base", default=BASE_REVISION)
    args = parser.parse_args()
    try:
        prepare(args.repository.resolve(), args.base, args.output.resolve(), args.pose_model.resolve())
    except subprocess.CalledProcessError as error:
        parser.exit(1, "Could not export the ClimbNova base commit. Use a Git clone that contains it.\n" + error.stderr.decode(errors="replace"))
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Preview created in {args.output.resolve()}")


if __name__ == "__main__":
    main()
