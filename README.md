<p align="center"><img src="src/icon.svg" width="56" alt="Glyph"></p>

# ASCII Portrait Studio

Turn a photo, video or webcam feed into an animated portrait drawn with letters. Type a phrase, choose an effect and let the letters move to a music track. The entire editor runs locally in **one HTML file**.

**[Download ZIP](https://github.com/najigroup/ASCII-Portrait-Studio/archive/refs/heads/main.zip)** · [English](docs/GUIDE.md#english) · [دری](docs/GUIDE.md#dari) · [Русский](docs/GUIDE.md#russian) · [Changes in 2.1.0](CHANGELOG.md)

<p align="center"><img src="docs/preview.gif" width="640" alt="An animated green ASCII portrait with falling code, a scanning line and signal distortion"></p>

## Neon green cinema

The studio opens in **Cipher Rain**. Select one of the first three effects, then use **Adjust → Hacker mode** to control the density of the code, turn off the CRT lines or hide the terminal overlay. Replace **ACCESS GRANTED** with your own message. The console is a visual effect rendered locally.

| Cipher Rain | Face Scan | Ghost Signal |
| :---: | :---: | :---: |
| [![Falling neon characters](docs/gallery/cipher.jpg)](docs/gallery/cipher.jpg) | [![Circular face scan](docs/gallery/trace.jpg)](docs/gallery/trace.jpg) | [![Green video ghosting](docs/gallery/signal.jpg)](docs/gallery/signal.jpg) |

Choose **Classic** to return to the original amber look. All 19 effects work with local photos, videos and the webcam.

## Start offline

1. Download the ZIP, extract it and double-click **index.html** in the top folder. You can also move that file alone to another computer.
2. Choose **EN** to switch from Dari to English. Drag a portrait onto the canvas or click **Import**. The built-in sample is ready to try.
3. Pick an effect. Use **Type** to draw the face with your own words. Use **Frame** to crop, rotate or remove a simple background. Drag the divider under **Compare** to check your changes.
4. Save an editable file with **Project → Save project** or choose **Export** for a finished portrait.

No server, installation, account, API key or connection is needed after download. A recent desktop browser such as Chrome or Edge is recommended. Webcam capture requires browser permission. If the browser restricts camera access for local files, import a photo or recorded clip.

<div dir="rtl">

## اجرای محلی

فایل ZIP را دانلود کن و از حالت فشرده بیرون بکش. در پوشهٔ اصلی روی **index.html** دو بار کلیک کن. پس از دانلود به انترنت، نصب برنامه یا سرور نیاز نداری.

از «انتخاب فایل» یک عکس یا ویدیو باز کن. در بخش «حروف» متن دلخواهت را بنویس و یک افکت انتخاب کن. برای ادامهٔ کار در آینده، از منوی «پروژه» گزینهٔ «ذخیرهٔ پروژه» را بزن. برای گرفتن عکس یا ویدیوی نهایی از «ذخیره» استفاده کن.

در «تنظیمات» بخش «حالت هکری» را باز کن. در سه افکت نخست می‌توانی تراکم کُدها، خطوط مانیتور و متن ترمینال را تغییر بدهی. برای برگشت به رنگ نارنجی، «کلاسیک» را انتخاب کن.

</div>

## More effects

The same sample portrait appears in every tile. Click a thumbnail to inspect the letters.

| Classic | Matrix Rain | Glitch | Human to ASCII |
| :---: | :---: | :---: | :---: |
| [![Classic](docs/gallery/classic.jpg)](docs/gallery/classic.jpg) | [![Matrix Rain](docs/gallery/matrix.jpg)](docs/gallery/matrix.jpg) | [![Glitch](docs/gallery/glitch.jpg)](docs/gallery/glitch.jpg) | [![Human to ASCII](docs/gallery/reveal.jpg)](docs/gallery/reveal.jpg) |

| Particle Burst | Hologram | 3D Parallax | DNA Helix |
| :---: | :---: | :---: | :---: |
| [![Particle Burst](docs/gallery/burst.jpg)](docs/gallery/burst.jpg) | [![Hologram](docs/gallery/hologram.jpg)](docs/gallery/hologram.jpg) | [![3D Parallax](docs/gallery/parallax.jpg)](docs/gallery/parallax.jpg) | [![DNA Helix](docs/gallery/dna.jpg)](docs/gallery/dna.jpg) |

| Terminal | Typewriter | Wave | Orbit |
| :---: | :---: | :---: | :---: |
| [![Terminal](docs/gallery/terminal.jpg)](docs/gallery/terminal.jpg) | [![Typewriter](docs/gallery/typewriter.jpg)](docs/gallery/typewriter.jpg) | [![Wave](docs/gallery/wave.jpg)](docs/gallery/wave.jpg) | [![Orbit](docs/gallery/orbit.jpg)](docs/gallery/orbit.jpg) |

| Prism | Embers | Scan Lines | Echo |
| :---: | :---: | :---: | :---: |
| [![Prism](docs/gallery/prism.jpg)](docs/gallery/prism.jpg) | [![Embers](docs/gallery/embers.jpg)](docs/gallery/embers.jpg) | [![Scan Lines](docs/gallery/scan.jpg)](docs/gallery/scan.jpg) | [![Echo](docs/gallery/echo.jpg)](docs/gallery/echo.jpg) |

## Editing

- **Media** detects eyes and lips on a single frame with a bundled [YuNet model](src/vision-assets/README.md). Chin placement is estimated. You can correct the three alignment points or run detection again after moving the video playhead.
- **Adjust** changes detail, brightness, contrast, sharpness, glow, colors and motion. Add local music to drive the animation. A separate track replaces video audio.
- **Type** includes English, Russian, Dari, Persian, Pashto, binary and symbol sets. Load your own TTF, OTF, WOFF or WOFF2 font. Each letter occupies a separate cell.
- **Frame** offers 16:9, 9:16, 1:1 and 4:5. Automatic background removal works on stills and favors simple backgrounds. Freeze a webcam frame first.
- **Shortcuts** include Space for playback, R for replay, F for full view, D for comparison, C for face points, Ctrl or Cmd with Z for undo and Shift with the same shortcut for redo.

## Output

| Format | Result |
| --- | --- |
| MP4, WebM | 5 to 60 seconds at 24, 30 or 60 fps. Short-edge presets of 720, 1080, 1440 or 2160 pixels reach 3840 × 2160 at 16:9. Audio depends on browser codecs. |
| GIF | Silent animation at up to 20 fps and 720 pixels on the longest side. Longer clips may use smaller dimensions. |
| PNG | A still frame with optional transparency. |
| SVG, TXT | Positioned vector characters or a plain text grid. Use a monospaced font for text. |
| HTML | A standalone interactive portrait using one source frame. Includes that frame and any selected custom font. |
| .glyph.json | Reopen with **Project → Open project**. Includes original media, music, font and settings. A webcam project stores a snapshot. |

Keep the tab visible during recording. Video encoding depends on hardware and browser support. The real-time fallback may drop frames on slower devices. The loop setting synchronizes the generated movements. Imported audio and video can still have a visible or audible cut at their endpoints.

**Privacy** · Media stays in the browser. The studio saves only the language preference in browser storage. Keep personal projects and interactive HTML files private. The Human to ASCII effect displays the original image during the transition. Review your output before sharing.

## Development

Edit the [sources](src/) and run the following commands with a recent Node.js version. No package installation is required.

```sh
node build.mjs
node build.mjs --check
node tests/check.mjs
```

[Developer guide](docs/DEVELOPMENT.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Version](VERSION)

## Credits and licenses

Adapted from [Animated ASCII Portrait](https://github.com/aiwithaarzoo/animated-ASCII-portrait). The repository includes the [MIT license](LICENSE), [original MIT notice](src/LICENSE-ORIGINAL.txt), [Noto Sans Arabic font license](src/fonts/OFL.txt) and [YuNet MIT notice](src/vision-assets/LICENSE-YUNET.txt). The included sample and gallery show a generated fictional character.
