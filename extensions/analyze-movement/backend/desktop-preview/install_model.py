"""Install the MediaPipe model used by the movement analyzer."""
import hashlib
from pathlib import Path
import shutil
import tempfile
from urllib.request import urlopen

model = Path(__file__).resolve().parents[1] / ".local" / "pose_landmarker_full.task"
url = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task"
expected = "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1"

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

if not model.is_file() or digest(model) != expected:
    model.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=model.parent) as tmp:
        download = Path(tmp) / model.name
        with urlopen(url, timeout=90) as source, download.open("wb") as dest:
            shutil.copyfileobj(source, dest)
        if digest(download) != expected:
            raise SystemExit("The model download did not match the expected checksum. Run setup again.")
        download.replace(model)
