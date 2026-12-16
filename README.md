# ASCII Portrait Studio

Glyph turns a photo into a moving ASCII portrait on your computer. Open one HTML file, move the cursor to guide the eyes and click to send ripples through the letters.

**[Download ZIP](https://github.com/najigroup/ASCII-Portrait-Studio/archive/refs/heads/main.zip)** · **[راهنمای دری](#dari)** · English and Dari · Runs offline

![A fictional portrait rendered with amber ASCII characters](docs/portrait.jpg)

## Run offline

1. On GitHub, choose **Code → Download ZIP** and extract the archive.
2. Double-click **index.html** in the top-level folder. Use a recent desktop browser such as Chrome or Edge. This file includes the code, fonts and a fictional sample portrait. You can move it to another folder or computer by itself.
3. Choose **EN** for English, then **Choose photo**. You can also drag a JPG, PNG or WebP onto the canvas.
4. Choose **Set face points** and click the centers of the eyes in screen order, left then right. Select the bottom of the chin and press **Apply**.

The program runs locally after download. It needs no web hosting, API keys, package installation or internet connection. If your browser shows the code on GitHub, download it and open the saved file on your computer.

## Make a portrait

- Use the color dots to select a palette. The multicolor dot restores the photo's own colors.
- In **Adjustments**, choose characters, detail, contrast, speed, motion and glow. If white parts of the photo disappear, turn off **Remove white backdrop**.
- Press **Space** to play or pause, **R** to replay, **C** to set face points, **D** to see the original, **F** for full screen and **S** to save a PNG. Playback begins paused when reduced motion is enabled.

## Export and privacy

| Format | What you get |
| --- | --- |
| PNG | A still frame without the controls |
| Video | A six-second clip. MP4 at 24 fps with a compatible encoder, otherwise real-time MP4 or WebM recording when supported. Keep the tab visible until the download starts. |
| HTML | A standalone, interactive viewer with your chosen settings and an embedded copy of the photo |

The studio keeps the chosen photo in memory. Refreshing the page brings back the sample. The interface language may be saved by the browser. **Anyone receiving an exported HTML portrait can recover the embedded photo.** Keep personal exports outside this repository. For sharing the rendered artwork alone, choose PNG or video.

<a id="dari"></a>

## راهنمای دری

۱. [فایل ZIP پروژه](https://github.com/najigroup/ASCII-Portrait-Studio/archive/refs/heads/main.zip) را دانلود کن و از حالت فشرده بیرون بکش.

۲. فایل **index.html** را با دوبار کلیک در مرورگر باز کن. پس از دانلود، به اینترنت، نصب برنامه یا سرور نیاز نداری. این فایل به‌تنهایی هم کار می‌کند.

۳. «انتخاب عکس» را بزن و یک عکس واضح از نزدیک انتخاب کن. سپس در «تنظیم چهره» وسط چشم سمت چپ صفحه، وسط چشم سمت راست و پایین چانه را به‌ترتیب مشخص کن و «تأیید» را بزن.

۴. ماوس را حرکت بده تا چشم‌ها دنبالش کنند. برای ایجاد موج روی چهره کلیک کن. رنگ و سرعت را از نوار پایین تنظیم کن.

۵. در بخش «ذخیره» می‌توانی عکس PNG، ویدیوی شش‌ثانیه‌ای یا پرترهٔ تعاملی HTML بگیری. تا پایان ساخت ویدیو صفحه را باز نگه دار. قابلیت ذخیرهٔ ویدیو به مرورگر بستگی دارد.

عکس تو به سرور فرستاده نمی‌شود. فایل HTML خروجی یک نسخه از خود عکس را هم دارد. پیش از شریک ساختن آن، این موضوع را در نظر بگیر. عکس‌ها و خروجی‌های شخصی را بیرون از پوشهٔ پروژه ذخیره کن.

## For contributors

Edit the files in [src](src/). Running the app requires only the prebuilt [index.html](index.html). To regenerate it after a source change, use Node.js 18 or later. The build uses only built-in modules.

```sh
node build.mjs
node build.mjs --check
```

The renderer lives in [portrait.js](src/portrait.js). [studio.js](src/studio.js) contains the interface strings, default settings and face calibration. [cinematic.js](src/cinematic.js) and [capture.js](src/capture.js) handle video. [portable.js](src/portable.js) creates interactive HTML exports. Keep the sample in [sample.js](src/sample.js) free of personal photos.

## Credits

Adapted from [Animated ASCII Portrait](https://github.com/aiwithaarzoo/animated-ASCII-portrait). This repository uses the [MIT License](LICENSE). The [upstream MIT notice](src/LICENSE-ORIGINAL.txt) is included in the standalone file. Noto Sans Arabic is bundled under the [SIL Open Font License](src/fonts/OFL.txt). The included sample and preview show a generated fictional character.
