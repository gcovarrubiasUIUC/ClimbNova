"""All tunable parameters in one place."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field


@dataclass
class Config:
    # --- pose model -------------------------------------------------------
    model: str = "heavy"            # "lite" | "full" | "heavy" | path to a .task file
    num_poses: int = 2              # people detected per frame; the climber is tracked among them
    min_detection_confidence: float = 0.4
    min_presence_confidence: float = 0.4
    min_tracking_confidence: float = 0.4
    max_side: int = 1280            # frames are downscaled to this long side for inference

    # --- video ------------------------------------------------------------
    start_s: float | None = None
    end_s: float | None = None
    stride: int = 1                 # analyse every Nth frame
    fps: float | None = None        # true capture rate (set for slow-motion clips)

    # --- climber / calibration -------------------------------------------
    height_m: float | None = None   # climber height; None = assume 1.70 m (absolute scale only)
    facing: str = "wall"            # "wall" (filmed from behind) | "camera" | "auto" (trust model)
    metres_per_pixel: float | None = None  # manual scale override
    calib_points: tuple | None = None      # (x1, y1, x2, y2, distance_m) in first-frame pixels
    select_xy: tuple | None = None         # (x, y) pixel on the climber in the first frame they appear

    # --- camera motion ----------------------------------------------------
    camera_motion: str = "auto"     # "auto" | "off" | "similarity" | "homography"

    # --- signal cleaning --------------------------------------------------
    smoother: str = "kalman"        # "kalman" (visibility-weighted RTS) | "butterworth"
    max_gap_s: float = 0.5          # bridge missing/occluded stretches up to this long
    cutoff_hz: float = 5.0          # smoothing cut-off for in-plane (X/Y) motion
    depth_cutoff_hz: float = 2.5    # smoothing cut-off for depth (Z), which is noisier
    hampel_window_s: float = 0.25
    hampel_k: float = 3.5
    min_confidence: float = 0.3     # smoothed landmark visibility below this = occluded / unreliable

    # --- climbing analysis -----------------------------------------------
    still_dispersion_hand_m: float = 0.07  # a hand staying inside this box (x-range + y-range) is on a hold
    still_dispersion_foot_m: float = 0.10  # same for feet (foot landmarks are noisier)
    min_contact_s: float = 0.30      # shortest still period counted as being on a hold
    min_move_distance_m: float = 0.10  # hand relocations shorter than this are re-grips, not moves
    min_move_distance_foot_m: float = 0.15  # same for feet
    min_move_s: float = 0.15         # relocations faster than this are treated as estimate jumps
    hold_merge_radius_m: float = 0.12  # contacts closer than this are the same hold
    dynamic_com_speed: float = 0.9   # m/s: COM peak in-plane speed above this marks a dynamic move
    immobile_com_speed: float = 0.12  # m/s: COM slower than this counts as immobile

    # --- outputs ----------------------------------------------------------
    render_video: bool = True
    report: bool = True
    video_max_side: int = 1280
    trail_s: float = 1.5

    extra: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)
