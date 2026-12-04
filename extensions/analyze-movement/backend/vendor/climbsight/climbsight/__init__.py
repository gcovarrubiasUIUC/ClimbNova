"""ClimbSight - rock-climbing movement analysis from video.

    from climbsight import analyze_video, Config
    res = analyze_video("climb.mp4", "climb_out", Config(height_m=1.75))
    tables = res.tables()          # pandas DataFrames: limbs, landmarks, angles, moves, holds
    res.summary                    # clip-level metrics
"""
__version__ = "0.1.0"

from .config import Config  # noqa: E402

__all__ = ["Config", "analyze_video", "analyze_raw", "__version__"]


def analyze_video(*args, **kwargs):
    from .analysis import analyze_video as _f
    return _f(*args, **kwargs)


def analyze_raw(*args, **kwargs):
    from .analysis import analyze_raw as _f
    return _f(*args, **kwargs)
