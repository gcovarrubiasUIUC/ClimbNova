"""Turn observed relocations into replay cues for the next attempt."""
import math


def placement_suggestions(moves, height, pose_coverage):
    if pose_coverage < 0.5 or not math.isfinite(height) or height <= 0:
        return []
    candidates = []
    last_placement = {}
    for move in moves:
        dx, dy = move["dX"] / height, move["dY"] / height
        travel = math.hypot(dx, dy)
        if not (move["confidence"] >= 0.65 and move["occluded_frac"] <= 0.15
                and 0.06 <= travel <= 1.5 and move["duration_s"] > 0
                and travel / move["duration_s"] <= 3):
            continue
        directions = []
        if abs(dy) >= 0.45 * travel:
            directions.append("above" if dy > 0 else "below")
        if abs(dx) >= 0.45 * travel:
            directions.append("to the right of" if dx > 0 else "to the left of")
        placement = " and ".join(directions)
        limb = move["limb"].replace("_", " ")
        previous = "foothold" if limb.endswith("foot") else "handhold"
        # The engine sums 3-D limb travel. Include depth in the end-to-end distance as well.
        direct = math.hypot(move["dX"], move["dY"], move["dZ"])
        extra = move["path_length_m"] / direct
        if not math.isfinite(extra):
            extra = 1.0
        observation = f"Your {limb} settled {placement} its previous position in the camera view."
        if limb.endswith("foot"):
            advice = f"Before moving your {limb}, look for the {previous} {placement} the previous one. Aim your toe at one spot and watch it land."
        else:
            advice = f"Identify the handhold {placement} the previous one before releasing your {limb}. Look for the part you want your fingers to meet."
        if extra >= 1.6:
            observation += " The estimated limb path was longer than the direct distance between placements."
            advice += " On replay, check whether a more direct approach would clear the wall."
        previous_move = last_placement.get(limb)
        quick_adjustment = (previous_move is not None and
                            0 <= move["start_s"] - previous_move["end_s"] <= 2 and travel <= 0.20)
        if quick_adjustment:
            gap = move["start_s"] - previous_move["end_s"]
            observation += f" The same {limb.split()[1]} moved again {gap:.1f} s after its last placement."
            advice = (f"Compare the two placements on replay. If the route allows it, aim your {limb} "
                      f"at the second position, {placement} the first, on your next attempt.")
        last_placement[limb] = move
        candidates.append((quick_adjustment, extra, travel, {
            "limb": move["limb"], "startSec": move["start_s"], "endSec": move["end_s"],
            "observation": observation, "suggestion": advice,
            "reason": "readjustment" if quick_adjustment else "indirect" if extra >= 1.6 else "placement",
        }))
    # Choose one example per limb, then present them in replay order.
    chosen = {}
    for _, _, _, cue in sorted(candidates, key=lambda c: c[:3], reverse=True):
        chosen.setdefault(cue["limb"], cue)
    return sorted(chosen.values(), key=lambda cue: cue["startSec"])
