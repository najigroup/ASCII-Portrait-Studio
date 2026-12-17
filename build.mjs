import {readFileSync, readdirSync, writeFileSync} from 'node:fs';

const root = new URL('./', import.meta.url);
const source = new URL('src/', root);
const read = file => readFileSync(new URL(file, root), 'utf8');
const readSource = file => readFileSync(new URL(file, source), 'utf8');

function dataURL(file, type) {
  const bytes = readFileSync(new URL(file, source));
  return 'data:' + type + ';base64,' + bytes.toString('base64');
}

const version = read('VERSION').trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid VERSION');

const policy = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'font-src data: blob:', 'media-src data: blob:', "connect-src 'none'",
  "base-uri 'none'", "form-action 'none'", "object-src 'none'"
].join('; ');
const styles = readSource('studio.css').replace(/url\((fonts\/[\w-]+\.ttf)\)/g,
  (_, file) => 'url(' + dataURL(file, 'font/ttf') + ')');
const notices = [
  read('LICENSE'),
  readSource('LICENSE-ORIGINAL.txt'),
  readSource('fonts/OFL.txt'),
  readSource('vision-assets/LICENSE-YUNET.txt')
].join('\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;');

// Inline scripts lose defer, so run them in template order after the controls.
const remaining = new Set(readdirSync(source).filter(name => name.endsWith('.js')));
const scripts = [];
const template = readSource('template.html').replace(
  /^  <script defer src="([\w-]+\.js)"><\/script>\r?\n/gm,
  (_, name) => {
    if (!remaining.delete(name)) throw new Error('Missing or duplicate script ' + name);
    const code = readSource(name).replace(/<\/script/gi, '<\\/script');
    scripts.push('<script>\n// ' + name + '\n' + code + '\n</script>');
    return '';
  }
);
if (remaining.size) throw new Error('Unlisted scripts in src/ ' + [...remaining].join(', '));

const html = template
  .replace('<title>Glyph ', '<title>Glyph ' + version + ' ')
  .replace('<meta charset="utf-8">', tag => tag + '\n  <meta http-equiv="Content-Security-Policy" content="' + policy + '">')
  .replaceAll('"icon.svg"', '"' + dataURL('icon.svg', 'image/svg+xml') + '"')
  .replace('<link rel="stylesheet" href="studio.css">', () => '<style>\n' + styles + '\n</style>')
  .replace('</body>', () => '<template id="licenses"><pre>' + notices + '</pre></template>\n' +
    scripts.join('\n') + '\n</body>');

if (!scripts.length || /<script[^>]+\bsrc=|<link rel="stylesheet"|url\(fonts\//.test(html)) {
  throw new Error('Review the template and its assets before distributing this build.');
}

if (process.argv.includes('--check')) {
  if (read('index.html') !== html) throw new Error('Rebuild with node build.mjs first.');
  console.log('The standalone HTML matches the sources.');
} else {
  writeFileSync(new URL('index.html', root), html);
  console.log('Wrote index.html. Open it directly in a browser.');
}
