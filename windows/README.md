# Glyph for Windows x64

The optional [Windows installer](https://github.com/najigroup/ASCII-Portrait-Studio/releases/latest/download/Glyph-Setup-x64.exe) copies the offline editor to your Windows account. You still use your default browser to edit portraits. Keep the setup file for updates or removal.

## Install and open

1. Download **Glyph-Setup-x64.exe** and run it. The installer is unsigned. If your device blocks it, use the [standalone index.html](https://github.com/najigroup/ASCII-Portrait-Studio/releases/latest/download/index.html) directly in a browser.
2. Check the destination and select **OK**. Setup uses your local Windows profile and requires no administrator privileges or network downloads.
3. Open **Glyph ASCII Portrait Studio** from the desktop or Start menu. If the shortcut opens another app, open the installed HTML file with Chrome or Edge.

Setup installs `index.html` and an integrity check file named `glyph.sha256` under `%LOCALAPPDATA%\Programs\Glyph ASCII Portrait Studio`. The two `.url` shortcuts point to that local page. If a folder is unavailable or managed by a network policy, use the standalone page.

## Update or uninstall

Run setup again. Choose **Yes** to install the version shown in the dialog or restore a missing shortcut. To remove the editor, choose **No** in the maintenance dialog and then **OK** in the separate removal confirmation. Both dialogs default to **Cancel**.

Removal keeps exported files, saved projects, browser storage and modified shortcuts. Setup stops if the installed page does not match the saved checksum. Back up any changes before moving that edited page and its checksum out of the installation folder.

<div dir="rtl">

## نصب در ویندوز

فایل **Glyph-Setup-x64.exe** را اجرا کن و بعد از بررسی مسیر، **OK** را بزن. از میان‌بر روی دسکتاپ یا منوی شروع، برنامه را در مرورگر باز کن. اگر ویندوز فایل نصب را مسدود کرد، می‌توانی **index.html** را مستقیم در مرورگر باز کنی.

برای به‌روزرسانی، فایل نصب نسخهٔ تازه را اجرا کن و **Yes** را بزن. برای حذف برنامه، فایل نصب را دوباره اجرا کن، **No** را بزن و در پنجرهٔ جداگانه با **OK** تأیید کن. پروژه‌های ذخیره‌شده و فایل‌های خروجی باقی می‌مانند.

</div>

## Build from source

Use Node.js and Go 1.21 or newer. From the repository root, choose a new output filename in an existing directory. The example uses a Linux build host.

```sh
node build.mjs --check
node windows/build.mjs /tmp/Glyph-Setup-x64.exe
```

The build uses only the Go standard library. It runs filesystem and confirmation tests in temporary folders, runs Go vet for Windows, compiles the x64 GUI executable and checks the PE header and the embedded HTML bytes. It refuses to overwrite an existing output file.

For a Windows smoke test, use a test account. Check that Cancel leaves the editor uninstalled. Install it, open both shortcuts offline, save a test project, and delete one shortcut. Run setup again, select Yes and verify the shortcut is back. Try No followed by Cancel and confirm that the page still opens. Then remove the editor and verify the saved project is still present.
