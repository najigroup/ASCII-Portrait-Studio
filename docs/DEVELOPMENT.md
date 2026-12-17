# Development guide

## Build and verify

Use a recent Node.js release from the repository root. The build and tests need no external packages.

```sh
node build.mjs
node build.mjs --check
node tests/check.mjs
```

The first command regenerates [index.html](../index.html). The second builds in memory and fails if the file on disk differs. The [test script](../tests/check.mjs) checks JavaScript syntax, embedded assets, GIF output, cancellation and project loading. Open `index.html` directly to test browser behavior. Running the studio needs neither Node.js nor a server.

[build.mjs](../build.mjs) reads [src/template.html](../src/template.html), replaces local assets with inline data, adds a content security policy and appends the scripts in template order. Each JavaScript file in the top level of `src/` needs one deferred script tag in the template. The build reports duplicate or missing files.

## Source map

All paths below are relative to [src](../src/).

| File | Responsibility |
| --- | --- |
| `template.html`, `studio.css`, `icon.svg` | Controls, dialogs, responsive layout and application icon |
| `interface.js` | English and Dari strings, labels and UI helpers |
| `history.js` | Undo and redo, grouping consecutive edits from the same gesture |
| `studio.js` | Editor state, events, playback, face alignment and project operations |
| `stories.js`, `album.js` | Gallery, photo ordering and timed photo composition for preview and export |
| `drafts.js` | Opt-in local project recovery with IndexedDB |
| `portrait.js` | Canvas renderer, effects, pointer interaction, SVG and text output |
| `media.js`, `sample.js` | Local media, camera lifetime, audio analysis and bundled portrait |
| `vision.js` | Face landmarks and still-image masking |
| `exporter.js` | Export dialog, output settings, progress and downloads |
| `capture.js`, `cinematic.js`, `gif.js` | Export coordination, video encoding and GIF writing |
| `portable.js` | Project validation and serialization, standalone HTML viewer |

Keep `createPortrait(canvas, config, onGrid, offline)` self-contained. The viewer embeds this function using `toString()`, so references to editor globals will break exported files. Pass `true` for `offline` when rendering individual frames. Call `setImage(source, marks, sample)`, then `renderAt(seconds)` and finally `destroy()`.

When adding a setting, update its default, both language variants, the renderer and the allowlist in `portable.js`. Check that projects missing the new key load with its default.

## Media and vision

- `await GlyphMedia.open(file)` loads a photo or video. `demo(dataURL)` loads the sample. `webcam()` requests video only. `stopCamera()` releases the stream and retains a frame.
- `GlyphMedia.play(boolean)` and `await GlyphMedia.seek(seconds)` control playback. `await GlyphMedia.music(file)` selects a track. Pass `null` to remove it. `beat(seconds)` supplies the animation level.
- `await GlyphVision.detect(source)` returns `null` or `{marks, mouth, confidence}`. Each point is an `[x, y]` pair normalized to the source dimensions. Marks are the screen-left eye, screen-right eye and estimated chin, in that order.
- `await GlyphVision.cutout(source, marks)` returns a canvas with an alpha mask. Pass `null` if no points are available. Detection favors one upright face. Masking estimates the background from the image edges, so a busy backdrop or similar hair and background colors can leave artifacts. See the [model notes](../src/vision-assets/README.md).

## Animated exports

1. Use `GlyphExport.supported(format)` for a preliminary check. Actual codec support depends on the device, frame size and audio track.
2. Call `await GlyphMedia.prepareExport()` to get a session with `source`, `seek(seconds)` and `dispose()`. Use its source for a separate renderer. In the frame callback, await the session seek before drawing that timestamp.
3. Call `GlyphExport.record(canvas, renderAt, options, onProgress)` with `{format, fps, duration, loop, audioBuffer}`. Duration is in seconds. Progress receives a fraction and the encoding mode.
4. The returned job exposes `cancel()` and `promise`. The promise resolves to `{blob, ext}` on success or `null` on cancellation. Report rejected errors and release the session and renderer in `finally`.

Video uses WebCodecs when available and can fall back to real-time MediaRecorder capture. Keep the tab visible because hiding it cancels recording. For a silent GIF, use `GlyphExport.gifSize(width, height, fps, duration)` to plan the canvas. It caps the long edge at 720 pixels and the rate at 20 fps, reducing dimensions further for long clips.

## Project privacy

`await GlyphProject.save(state)` returns a project Blob. `await GlyphProject.open(file, defaults)` validates the version, settings, points and embedded files before returning editor data. The sample uses a reference to the bundled image. Other projects may contain the original photo or video, soundtrack, custom font or a camera snapshot.

`await GlyphProject.viewer(source, config, marks, sample, font)` returns an HTML Blob with a recoverable source frame or copies of all album photos and the selected custom font. The viewer animates that still without playing the source video or audio. Treat both file types as private and check font embedding rights before sharing.

## Manual checks

1. Copy only `index.html` to an empty folder, disconnect the network and open it. Check the sample, English and Dari controls, narrow layouts and keyboard focus. Inspect the console for errors.
2. Load a test portrait. Compare automatic points with manual alignment, toggle the mask, rotate, zoom, undo and redo. Compare the preview against the original.
3. Try a custom string containing `<`, `&` and Dari letters. Change effects and fonts. Save a project, reload the page and reopen it. Verify the source, characters, face points and settings. Try a truncated copy and check that the editor reports an error.
4. Seek through a short video. Add and remove a soundtrack. Deny camera access and verify that file import still works. If a camera is available, grant access, stop it and check that the browser releases it.
5. Inspect a transparent PNG over a colored background. Open SVG and text exports and check the characters. Open the HTML viewer offline and test Space, R and F for pause, replay and full screen.
6. Export a five-second 720p clip at 24 fps. Play each supported video format and check duration and sound. Check GIF playback, cancel an export and confirm a second export can finish.
7. Create a Love story with two photos. Inspect the heart in the last scene. Reorder a three-photo slideshow, save it and check the order after reopening the project. Verify the silent HTML export cycles through the photos.
8. Enable autosave in a clean browser profile. Wait for a timestamp, reload, recover and then remove the test draft. Check that the opt-in is off after reloading.

## Licenses

The project uses the [MIT license](../LICENSE). The build embeds the [original MIT notice](../src/LICENSE-ORIGINAL.txt), the [font license](../src/fonts/OFL.txt) and the [YuNet MIT notice](../src/vision-assets/LICENSE-YUNET.txt). Preserve the `licenses` template so standalone HTML viewers carry these notices too.

## Versioned releases

Update [VERSION](../VERSION) and the matching [changelog](../CHANGELOG.md) section together. The [release script](../scripts/release.mjs) validates the checked-out project and prepares the standalone HTML, optional [Windows setup](../windows/README.md) and SHA256SUMS.txt. It uses GitHub CLI and a clean checkout. Use `node scripts/release.mjs` for a dry run. Add the option `--windows` to also test the installer build. That build and actual publication require Go 1.21 or newer. To publish from the current revision of main, use `node scripts/release.mjs --publish` with release permissions. Existing releases are never overwritten.
