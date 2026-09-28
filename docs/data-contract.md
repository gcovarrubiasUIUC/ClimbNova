# Data contract (draft)

- Session ID identifies one recorded climb.
- `startedAt` is an ISO 8601 UTC timestamp for the session start.
- `timeSeconds` is elapsed seconds from that start, for video events and sensor samples.
- Heart rate values use beats per minute.
- Grip pressure units remain explicit in each sample until hardware and calibration establish whether the sensor reports force, pressure, or an uncalibrated reading.
- Record video frame rate, sensor sample rates, missing data, offsets between device clocks, and sensor calibration alongside each dataset.
- A future model result should point to a time interval and describe the observed movement. Avoid claiming an efficiency percentage without a defined target and validation method.
