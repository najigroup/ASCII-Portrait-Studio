// Optional maintainer tool. Run with Node.js to refresh the prebuilt index.html.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const base = dirname(fileURLToPath(import.meta.url));
const read = file => readFileSync(join(base, file), 'utf8');
const src = file => read('src/' + file);
const dataURL = (file, type) => 'data:' + type + ';base64,' +
  readFileSync(join(base, 'src', file)).toString('base64');

const icon = dataURL('icon.svg', 'image/svg+xml');
const styles = src('studio.css').replace(/url\((fonts\/[\w-]+\.ttf)\)/g,
  (_, file) => 'url(' + dataURL(file, 'font/ttf') + ')');
const scripts = [];
const policy = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'font-src data: blob:', 'media-src data: blob:', "connect-src 'none'",
  "base-uri 'none'", "form-action 'none'", "object-src 'none'"
].join('; ');
const notices = [read('LICENSE'), src('LICENSE-ORIGINAL.txt'), src('fonts/OFL.txt'), existsSync(join(base,'src/vision-assets/LICENSE-YUNET.txt')) ? src('vision-assets/LICENSE-YUNET.txt') : ''].join('\n');
const html = src('template.html')
  .replace('<meta charset="utf-8">', m => m + '\n  <meta http-equiv="Content-Security-Policy" content="' + policy + '">')
  .replaceAll('"icon.svg"', '"' + icon + '"')
  .replace('<link rel="stylesheet" href="studio.css">', () => '<style>\n' + styles + '\n</style>')
  .replace(/^  <script defer src="([\w-]+\.js)"><\/script>\r?\n/gm, (_, name) => {
    const source = src(name).replace(/<\/script/gi, '<\\/script');
    scripts.push('<script>\n// ' + name + '\n' + source + '\n</script>');
    return '';
  })
  .replace('</body>', () => '<template id="licenses"><pre>' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</pre></template>\n' + scripts.join('\n') + '\n</body>');
if (scripts.length !== 14 || /<script[^>]+\bsrc=|<link rel="stylesheet"|url\(fonts\//.test(html)) {
  throw new Error('Review the template and its assets before distributing this build.');
}
const target = join(base, 'index.html');
if (process.argv.includes('--check')) {
  if (read('index.html') !== html) throw new Error('Rebuild with node build.mjs first.');
  console.log('The standalone HTML matches the sources.');
} else {
  writeFileSync(target, html);
  console.log('Wrote index.html. Open it directly in a browser.');
}
