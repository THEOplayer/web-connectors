---
'@theoplayer/conviva-connector-web': minor
---

Added reporting of the `LIVE_LATENCY` and `IS_AT_LIVE_EDGE` playback metrics for live streams. This requires Conviva JS core SDK 4.9.0 or newer. Use the new `liveEdgeThreshold` option to change how far behind the live point a viewer is still at the live edge (default 10 seconds).
