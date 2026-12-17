// Build in a private temporary directory. The checked-in editor stays untouched.
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

if (!process.argv[2]?.toLowerCase().endsWith('.exe')) {
  throw new Error('Provide an output file, e.g. node windows/build.mjs /tmp/Glyph-Setup-x64.exe');
}
const destination = resolve(process.argv[2]);
const here = fileURLToPath(new URL('.', import.meta.url));
const version = readFileSync(join(here, '..', 'VERSION'), 'utf8').trim();
assert.match(version, /^\d+\.\d+\.\d+$/);
const env = { ...process.env, GOTOOLCHAIN: 'local', GOPROXY: 'off', GOWORK: 'off', CGO_ENABLED: '0' };
assert.match(execFileSync('go', ['version'], {env, encoding: 'utf8'}), /^go version go/);
const dir = mkdtempSync(join(tmpdir(), 'glyph-build-'));
try {
  for (const file of ['install.go', 'setup_windows.go', 'install_test.go']) {
    copyFileSync(join(here, file), join(dir, file));
  }
  const page = readFileSync(join(here, '..', 'index.html'));
  writeFileSync(join(dir, 'index.html'), page);
  writeFileSync(join(dir, 'go.mod'), 'module glyph/setup\n\ngo 1.21\n');
  const native = {cwd: dir, env, stdio: 'inherit'};
  const windows = { ...native, env: { ...env, GOOS: 'windows', GOARCH: 'amd64' } };
  execFileSync('go', ['test', '-count=1', '.'], native);
  execFileSync('go', ['vet', '.'], windows);
  execFileSync('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags',
    '-H=windowsgui -X main.version=' + version, '-o', 'Glyph.exe', '.'], windows);
  const bytes = readFileSync(join(dir, 'Glyph.exe'));
  const pe = bytes.readUInt32LE(60);
  assert.equal(bytes.readUInt32LE(pe), 0x4550, 'Invalid PE signature');
  assert.equal(bytes.readUInt16LE(pe + 4), 0x8664, 'Expected x64');
  assert.equal(bytes.readUInt16LE(pe + 24 + 68), 2, 'Expected a Windows GUI application');
  assert.ok(bytes.includes(page), 'Missing or altered standalone editor');
  writeFileSync(destination, bytes, {flag: 'wx'});
  console.log('Verified Windows x64 setup', version, destination);
} finally {
  rmSync(dir, {recursive: true, force: true});
}
