# ASCII Portrait Studio

Glyph draws a moving portrait with letters. Give it a photo, a video or your webcam feed. The editor, fonts and face detector all fit in one HTML file that runs offline.

**[Download index.html](https://github.com/najigroup/ASCII-Portrait-Studio/releases/latest/download/index.html)** · [Windows setup](https://github.com/najigroup/ASCII-Portrait-Studio/releases/latest) · [Source ZIP](https://github.com/najigroup/ASCII-Portrait-Studio/archive/refs/heads/main.zip) · [Changes in 2.3.1](CHANGELOG.md)

<p align="center"><img src="docs/preview.gif" width="640" alt="An ASCII portrait in green with falling code and a moving scan line"></p>

## Run it offline

Double-click `index.html` to open it in your browser. If you downloaded the ZIP, extract it first. You can try the sample right away. The editor starts in Dari. Click **EN** for English.

On Windows x64, the optional [installer](windows/README.md) adds desktop and Start menu shortcuts to the same local page. The installer is unsigned.

[English guide](docs/GUIDE.md#english) · [راهنمای دری](docs/GUIDE.md#dari) · [Руководство на русском](docs/GUIDE.md#russian)

<div dir="rtl">

## شروع کار به دری

فایل **index.html** را دانلود کن و روی آن دو بار کلیک کن. پس از دانلود، بدون انترنت هم کار می‌کند. اگر فایل ZIP را گرفتی، اول آن را از حالت فشرده بیرون بکش.

برای شروع، روی عکس نمونه کلیک کن تا موج حروف را ببینی. بعد با «انتخاب فایل» عکس خودت را باز کن. در بخش «حروف»، یک کلمه در «متن دلخواه» بنویس تا چهره‌ات با حروف همان کلمه ساخته شود. برای نوشتن یک جمله روی عکس، از «متن روی تصویر» استفاده کن.

برای ساختن کلیپ، از «قالب‌ها» گزینهٔ «داستان دو نفره» را انتخاب کن. دو عکس اضافه کن، پیامت را بنویس، آهنگ را انتخاب کن و «ساخت کلیپ» را بزن. در صحنهٔ آخر، هر دو عکس در یک قلب کنار هم می‌آیند.

برای گرفتن عکس یا ویدیوی نهایی، «ذخیره» را بزن. اگر بعداً می‌خواهی چیزی را تغییر بدهی، از منوی «پروژه» یک نسخه هم با «ذخیرهٔ پروژه» نگه دار. فایل پروژه عکس‌ها و آهنگت را هم در خود دارد.

</div>

## Try the sample

Click the playing portrait to send a ripple through the letters. Press **Space** to pause. Drag your own photo onto the preview, then open **Type**.

- **Custom text** supplies the letters that draw the face. Try a short word with a mix of wide and narrow letters, such as `WILLOW`.
- **On-screen text** adds a readable title. Give it a separate font, size, color and animation.

Open **Templates → Green network** to cycle through a spinning globe and simulated iris and fingerprint scans. Change the terminal message in **Adjust → Hacker mode**.

| Cipher Rain | Face Scan | Ghost Signal |
| :---: | :---: | :---: |
| [![Falling neon characters](docs/gallery/cipher.jpg)](docs/gallery/cipher.jpg) | [![Circular face scan](docs/gallery/trace.jpg)](docs/gallery/trace.jpg) | [![Green video ghosting](docs/gallery/signal.jpg)](docs/gallery/signal.jpg) |

<details>
<summary>Compare 16 more effects on the same portrait</summary>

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

</details>

## Make a clip

For two portraits, choose **Templates → Love story**. Each photo gets a scene, then both appear inside a heart. For a slideshow, drop 2 to 12 photos onto the editor at once.

Use the arrows to reorder photos. Set the total length to 5 to 60 seconds, choose a transition and add a local track or **Music box**. Click **Create story** to preview. To change the order later, go back to **Media → Photo story**.

## Save or share

| What you want | What to save |
| --- | --- |
| A still image | Pause on the frame and export PNG. SVG keeps the letters and title. TXT keeps only the letter grid. |
| A clip | Export MP4 or WebM for sound, or GIF for a silent animation. |
| An interactive portrait | Export HTML. It plays silently and includes every album photo or one frame from a video or webcam. |
| An editable copy | Choose **Project → Save project**. Reopen the `.glyph.json` file with **Open project**. |
| Just the look | Choose **Project → Save preset without media or text** to share a `.preset.json` file. |

Keep the tab visible until the video finishes exporting. Browser support for video and audio codecs varies. If an export fails, try 720p at 24 fps or switch between MP4 and WebM.

**Before sharing**, review the result. Glyph processes media on your device, but project files can include the original footage, music and fonts. Photos can be extracted from the HTML viewer. The **Human to ASCII** effect shows the original image as it fades into letters.

You can turn on [autosave](docs/GUIDE.md#save-and-recover) for the current session. Each save replaces the previous draft. To recover it, open the same editor file in the same browser profile. Keep a separate project file for long-term storage.

## Build from source

Edit the files in [src/](src/). From the repository root, use a recent Node.js release to rebuild the standalone page and run the checks. No package installation is required.

```sh
node build.mjs
node build.mjs --check
node tests/check.mjs
```

[Developer guide](docs/DEVELOPMENT.md) · [Contributing](CONTRIBUTING.md) · [Version](VERSION)

## Credits and licenses

Glyph adapts [Animated ASCII Portrait](https://github.com/aiwithaarzoo/animated-ASCII-portrait). The sample portrait and gallery depict a generated fictional character. The bundled [YuNet model](src/vision-assets/README.md) locates facial landmarks on the device.

[MIT license](LICENSE) · [Original MIT notice](src/LICENSE-ORIGINAL.txt) · [Noto Sans Arabic font license](src/fonts/OFL.txt) · [YuNet MIT notice](src/vision-assets/LICENSE-YUNET.txt)
