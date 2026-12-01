"""Normalize an Apple Watch export and reproduce the SE 498 heart-rate features."""
from collections import deque
from datetime import datetime, timedelta, timezone
from itertools import groupby
from math import isfinite
from statistics import fmean, stdev


class InvalidExport(ValueError):
    pass


def read_samples(report):
    if not isinstance(report, dict) or not isinstance(report.get("sections"), list):
        raise InvalidExport("Expected an export with a sections array.")

    samples = set()
    for section in report["sections"]:
        if not isinstance(section, dict):
            raise InvalidExport("Each section must be an object.")
        if section.get("dataType") != "Heart Rate":
            continue
        records = section.get("records")
        if not isinstance(records, list):
            raise InvalidExport("Expected a records array in Heart Rate.")
        for index, record in enumerate(records):
            prefix = f"Heart Rate record {index + 1}"
            if not isinstance(record, dict) or record.get("unit") != "bpm":
                raise InvalidExport(f"{prefix} must specify bpm.")
            if record.get("dataType", "Heart Rate") != "Heart Rate":
                raise InvalidExport(f"{prefix} has an inconsistent dataType.")
            bpm = record.get("value")
            # A generous input bound also keeps aggregates finite.
            if type(bpm) not in (int, float) or not 0 < bpm <= 1000 or not isfinite(bpm):
                raise InvalidExport(f"{prefix} needs a numeric value in (0, 1000].")
            try:
                stamp = datetime.fromisoformat(record["date"])
                if stamp.utcoffset() is None:
                    raise ValueError
                stamp = stamp.astimezone(timezone.utc)
            except (KeyError, TypeError, ValueError, OverflowError):
                raise InvalidExport(f"{prefix} needs a timestamp with a UTC offset.") from None
            samples.add((stamp, float(bpm)))
    if not samples:
        raise InvalidExport("The export contains no Heart Rate readings.")
    return sorted(samples)


def utc_text(stamp):
    return stamp.isoformat(timespec="microseconds").replace("+00:00", "Z")


def analyze(samples):
    first, last = samples[0][0], samples[-1][0]
    window = deque()
    window_sum = 0.0
    series = []
    for stamp, simultaneous in groupby(samples, key=lambda pair: pair[0]):
        while window and stamp - window[0][0] >= timedelta(seconds=25):
            window_sum -= window.popleft()[1]
        batch = list(simultaneous)
        window.extend(batch)
        window_sum += sum(bpm for _, bpm in batch)
        for _, bpm in batch:
            series.append({
                "date": utc_text(stamp),
                "tSec": (stamp - first).total_seconds(),
                "heartRateBpm": bpm,
                "smoothedBpm": window_sum / len(window),
            })

    minutes = []
    for minute, readings in groupby(samples, key=lambda pair: pair[0].replace(second=0, microsecond=0)):
        values = [bpm for _, bpm in readings]
        minutes.append({
            "date": utc_text(minute),
            "hr_mean_bpm": fmean(values),
            "hr_max_bpm": max(values),
            "hr_sd_bpm": stdev(values) if len(values) > 1 else None,
            "hr_sample_count": len(values),
        })

    return {
        "summary": {
            "firstSampleAt": utc_text(first),
            "lastSampleAt": utc_text(last),
            "durationSec": (last - first).total_seconds(),
            "sampleCount": len(samples),
            "meanBpm": fmean(bpm for _, bpm in samples),
            "maxBpm": max(bpm for _, bpm in samples),
        },
        "samples": series,
        "minutes": minutes,
    }
