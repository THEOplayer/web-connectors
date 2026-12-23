---
'@theoplayer/conviva-connector-web': patch
---

Fixed an issue where the encoding type was not reported to Conviva for HLS sources whose MIME type used capital letters, such as `application/x-mpegURL`.
