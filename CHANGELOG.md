# Changelog

## 2.3.1

- Clarified the Dari and English hints for albums, exports and draft recovery.
- Reworked the offline setup guide and the examples for custom lettering and titles.
- Separated undo and redo from the controls, simplified template selection and made the build check every editor script.

## 2.3.0

- Start from eight templates. Love story shows two portraits separately, then brings them together in a heart.
- Import or drop 2 to 12 photos to make a slideshow. Reorder photos, add a title, choose a transition and set 5 to 60 seconds for the whole clip. Keep the current sound, mute it, use Music box or select a local track.
- Reopen photo stories as editable projects. Silent HTML viewers include a copy of every photo in the story.
- Set the title font, size and color independently of the portrait letters. Try Rise and Pulse for animated text.
- Try Digital globe, Iris scan and Fingerprint in the Green network template. These decorative animations bring the effect count to 27.
- Opt in to one local recovery draft per editor path and browser profile. Autosave starts off each session and excludes live webcam feeds.
- Open **index.html** directly or use the optional unsigned **Glyph-Setup-x64.exe** to add shortcuts for your Windows account.

## 2.2.0

- Choose from 24 effects, including Wireframe, Vortex, Heart Glow, Rose Petals and Starlight.
- Arrange three scenes with an effect and palette for each. Choose Fade, Wipe or Cut between scenes, or try Shuffle effects.
- Select Romance to build a three-scene clip. It keeps your title or adds a love note and leaves audio settings unchanged.
- Add an on-screen title of up to 60 characters, choose its style and position or edit one of six love notes. SVG now includes the title. TXT keeps the portrait letters only.
- Drag, pinch or scroll to reframe the preview. Fit the frame to marked eyes and chin, then choose Still, Drift or Dolly for camera motion.
- Add optional Terminal, Radar, Synth or Music box sounds to the preview and supported MP4 and WebM exports. Sound FX starts off and has its own volume control in Media.
- Keep frame-by-frame MP4 rendering with Opus on supported browsers without an AAC encoder.
- Save and load styles as `.preset.json` files without sharing media or text.

## 2.1.0

- Start in a neon green editor with Cipher Rain, Face Scan and Ghost Signal. Classic retains the original amber look.
- Adjust code density, toggle CRT scanlines and the terminal overlay, and type a custom message in English or Dari.
- Export the complete effect as an image, video, GIF or interactive HTML file. SVG and TXT continue to contain the letters only.
- Open earlier version 2 projects with their previous effects and colors. New project settings include the terminal message.
- Test animation timing, loop endpoints, project compatibility and new controls with the offline test suite.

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
