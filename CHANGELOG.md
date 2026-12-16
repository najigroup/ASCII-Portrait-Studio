# Changelog

## 2.0.0

- Open local videos, use a webcam or freeze a camera frame. Add a soundtrack and let the animation respond to the beat.
- Detect face points offline, correct them manually and remove a still image’s background. Pan, zoom, rotate and compare the result with the original.
- Choose from 16 effects, create two-color gradients and adjust brightness, sharpness and glyph size. Use Latin, Cyrillic, Dari, Pashto or custom characters and load a local font.
- Undo and redo edits, scrub through the animation and change the loop, duration and aspect ratio.
- Save and reopen `.glyph.json` projects with settings, face points and local assets. Camera projects keep a still frame.
- Export animated GIF, SVG and plain text alongside PNG, MP4, WebM and interactive HTML. Video options include 5 to 60 seconds, 24, 30 or 60 fps and resolutions up to 2160p where supported.
- Export a standalone HTML viewer that animates a single frame from a video or camera.
- Read the [user guide](docs/GUIDE.md) in English, Dari or Russian. Contributors can run [offline checks](tests/check.mjs) with Node.js.

## Initial offline edition

- Delivered a single HTML file with English and Dari controls, a sample portrait, local photo import and manual face alignment.
- Added interactive eyes and ripples, palette and character controls, PNG export, six-second video recording and a standalone HTML viewer.
