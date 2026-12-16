import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// Record drawing commands on a synthetic gradient. This avoids depending on
// the fonts or rasterizer installed on the developer's machine.
function canvas(commands) {
  const gradient = () => ({ addColorStop() {} });
  const ctx = {
    createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: text => ({ width: text.length * 7 }),
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const v = Math.round(255 * (i % w) / w);
        data.set([v, v, v, 255], i * 4);
      }
      return { data };
    }
  };
  const methods = 'save restore setTransform translate rotate scale clearRect fillRect strokeRect ' +
    'beginPath closePath moveTo lineTo arc ellipse rect clip stroke fill setLineDash drawImage fillText';
  for (const name of methods.split(' ')) {
    ctx[name] = (...args) => {
      if (!commands) return;
      for (const n of args) if (typeof n === 'number') assert.ok(Number.isFinite(n), name);
      commands.push([name, ...args]);
    };
  }
  return { width: 640, height: 360, getContext: () => ctx };
}

export async function checkCinema(script, project) {
  const defaults = { hud: true, crt: true, density: .72, caption: 'ACCESS GRANTED' };
  const previous = await project.save({ config: { effect: 'classic', palette: 'ember' }, sample: true });
  const old = await project.open(previous, defaults);
  assert.equal(old.config.effect, 'classic');
  assert.equal(old.config.palette, 'ember');
  for (const [key, value] of Object.entries(defaults)) assert.equal(old.config[key], value);
  const disabled = { hud: false, crt: false, density: 0, caption: '' };
  const savedOff = await project.save({ config: disabled, sample: true });
  const off = await project.open(savedOff, defaults);
  for (const [key, value] of Object.entries(disabled)) assert.equal(off.config[key], value);

  const context = { document: { createElement: () => canvas() }, clearTimeout };
  script.runInNewContext(context);
  const commands = [], signatures = new Set();
  for (const effect of ['classic', 'cipher', 'trace', 'signal']) {
    const config = { ...defaults, effect, palette: 'phosphor', caption: 'کُد 01', detail: 50,
      loop: true, duration: 7, glow: .4 };
    const saved = await project.save({ config, sample: true });
    const { config: restored } = await project.open(saved, defaults);
    for (const [key, value] of Object.entries(config)) assert.equal(restored[key], value, key);

    const engine = context.createPortrait(canvas(commands), restored, null, true);
    engine.setImage({ naturalWidth: 320, naturalHeight: 400 }, [[.3, .4], [.7, .4], [.5, .8]]);
    function frame(seconds) {
      commands.length = 0;
      engine.renderAt(seconds);
      assert.ok(commands.some(([name]) => name === 'drawImage'), effect);
      return createHash('sha256').update(JSON.stringify(commands)).digest('hex');
    }
    const start = frame(0), middle = frame(2.5);
    assert.notEqual(start, middle, effect + ' must animate');
    assert.equal(start, frame(config.duration), effect + ' loop seam');
    assert.equal(middle, frame(2.5), effect + ' repeatability');
    assert.ok(!signatures.has(middle), effect + ' duplicated another effect');
    signatures.add(middle);
    if (effect === 'cipher') {
      for (const [key, value] of Object.entries({ hud: false, crt: false, density: 0 })) {
        restored[key] = value;
        assert.notEqual(middle, frame(2.5), key + ' toggle had no effect');
        restored[key] = config[key];
      }
    }
    engine.destroy();
  }
  for (const config of [{ density: 1.1 }, { caption: 'x'.repeat(41) }, { hud: 'on' }, { crt: 1 }]) {
    await assert.rejects(project.save({ config, sample: true }), { code: 'PROJECT_INVALID' });
  }
}
