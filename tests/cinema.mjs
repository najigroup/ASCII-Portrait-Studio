import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// Record drawing commands on a synthetic gradient. This avoids depending on
// the fonts or rasterizer installed on the developer's machine.
function canvas(commands) {
  const gradient = () => ({ addColorStop() {} });
  const stack = [];
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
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
    'beginPath closePath moveTo lineTo bezierCurveTo arc ellipse rect clip stroke fill setLineDash drawImage fillText';
  for (const name of methods.split(' ')) {
    ctx[name] = (...args) => {
      if (!commands) return;
      for (const n of args) if (typeof n === 'number') assert.ok(Number.isFinite(n), name);
      if (name === 'save') stack.push([ctx.globalAlpha, ctx.globalCompositeOperation, ctx.textBaseline, ctx.direction]);
      if (name === 'restore') [ctx.globalAlpha, ctx.globalCompositeOperation, ctx.textBaseline, ctx.direction] = stack.pop();
      // Capture the blend state when placing a full scene over the previous one.
      if (name === 'drawImage' && args.length === 5) args.push(ctx.globalAlpha, ctx.globalCompositeOperation);
      if (name === 'fillText' && ctx.textBaseline === 'alphabetic') args.push(ctx.globalAlpha, ctx.direction, ctx.font);
      commands.push([name, ...args]);
    };
  }
  return { width: 640, height: 360, getContext: () => ctx };
}

const source = { naturalWidth: 320, naturalHeight: 400 };
const marks = [[.34, .38], [.58, .38], [.46, .66]];

function stage(createPortrait, config, dimensions = {}) {
  const commands = [];
  const engine = createPortrait(Object.assign(canvas(commands), dimensions), config, null, true);
  engine.setImage(source, marks);
  function frame(seconds) {
    commands.length = 0;
    engine.renderAt(seconds);
    assert.ok(commands.some(([name]) => name === 'drawImage' ||
      (config.palette === 'photo' && name === 'fillText')), config.effect);
    return createHash('sha256').update(JSON.stringify(commands)).digest('hex');
  }
  return { engine, commands, frame };
}

function checkTitle(createPortrait) {
  const config = { effect: 'classic', palette: 'photo', loop: true, duration: 6, detail: 50,
    sequence: true, effect2: 'wire', palette2: 'sky', particles: false, transition: 'fade' };
  const { engine, commands, frame } = stage(createPortrait, config);
  const label = 'مِهر <&> 💚';
  const text = engine.toText(), plain = frame(1.8);
  config.title = '';
  assert.equal(plain, frame(1.8));
  config.title = label;
  config.titleStyle = 'fixed';
  config.titlePosition = 'top';
  const titled = frame(1.8);
  assert.notEqual(plain, titled);
  const hits = commands.filter(cmd => cmd[0] === 'fillText' && cmd[1] === label);
  assert.equal(hits.length, 1, 'a crossfade should carry only one title');
  const top = hits[0];
  assert.ok(top[3] < 180 && top[6] === 'rtl' && top[7].includes('Arabic'));
  assert.ok(commands.indexOf(top) > commands.findLastIndex(cmd => cmd[0] === 'drawImage'));
  assert.match(engine.toSVG(), /direction="rtl"[^>]*>مِهر &lt;&amp;&gt; 💚<\/text>/);
  assert.equal(engine.toText(), text, 'title should leave the raw letter grid intact');

  config.titlePosition = 'bottom';
  config.titleStyle = 'type';
  const start = frame(0);
  frame(.04);
  const first = typeof Intl.Segmenter === 'function' ? 'مِ' : 'م';
  assert.ok(commands.some(cmd => cmd[1] === first && cmd[3] > 180), 'type whole graphemes');
  assert.equal(start, frame(6));
  config.titleStyle = 'fade';
  frame(.3);
  const fade = commands.find(cmd => cmd[1] === label);
  assert.ok(fade[5] > 0 && fade[5] < 1);
  config.titleStyle = 'love';
  config.titlePosition = 'center';
  config.title = 'A';
  const heart = frame(0);
  assert.equal(commands.filter(cmd => cmd[1] === '♥').length, 2);
  assert.equal(heart, frame(6));
  assert.ok(commands.some(cmd => cmd[1] === 'A' && Math.abs(cmd[3] - 180) < 12));
  engine.destroy();

  const tall = stage(createPortrait, { ...config, title: '💚'.repeat(60) }, { width: 360, height: 640 });
  tall.frame(1);
  const lines = tall.commands.filter(cmd => cmd[0] === 'fillText' && cmd[1].startsWith('💚'));
  assert.ok(lines.length > 1 && lines.length <= 3);
  assert.equal(lines.map(cmd => cmd[1]).join(''), '💚'.repeat(60));
  assert.ok(lines.every(([, , x, y, limit]) => x === 180 && y > 0 && y < 640 && limit < 360));
  tall.engine.destroy();
}

function checkSequence(createPortrait, settings) {
  const config = { ...settings };
  const { engine, commands, frame } = stage(createPortrait, config);
  // A scene outside a transition should match its standalone version, including
  // colors in vector exports. Seek backwards too, to exercise cached palettes.
  for (const [time, slot] of [[4, '3'], [2, '2'], [0, '']]) {
    const solo = stage(createPortrait, { ...config, sequence: false,
      effect: config['effect' + slot], palette: config['palette' + slot] });
    assert.equal(frame(time), solo.frame(time), 'scene at ' + time);
    const svg = engine.toSVG();
    assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    assert.ok(svg.includes('<text ') && svg === solo.engine.toSVG(), 'scene colors at ' + time);
    solo.engine.destroy();
  }

  const composite = () => commands.find(cmd => cmd[0] === 'drawImage' && cmd.length === 8);
  for (const transition of ['fade', 'wipe', 'cut']) {
    config.transition = transition;
    const start = frame(0), blend = frame(1.8);
    const layer = composite();
    if (transition === 'cut') {
      assert.equal(layer, undefined);
      assert.equal(commands.filter(([name]) => name === 'scale').length, 1);
    } else if (transition === 'wipe') {
      const clip = commands.find(cmd => cmd[0] === 'rect');
      assert.ok(clip && clip[3] > 0 && clip[3] < 640 && clip[4] === 360);
      assert.ok(layer && commands.some(([name]) => name === 'clip'));
    } else {
      assert.ok(layer[6] > 0 && layer[6] < 1);
      assert.equal(layer[7], 'lighter');
      config.transparent = false;
      frame(1.8);
      assert.equal(composite()[7], 'source-over');
      config.transparent = true;
    }
    frame(5.8);
    assert.equal(Boolean(composite()), transition !== 'cut', 'last scene back to first');
    assert.equal(start, frame(config.duration), transition + ' loop seam');
    assert.equal(blend, frame(1.8), transition + ' repeatability');
  }
  config.transition = 'fade';
  config.loop = false;
  frame(5.8);
  assert.equal(composite(), undefined, 'non-looping playback must hold the last scene');
  engine.destroy();

  const fallback = { effect: 'wire', palette: 'sky', loop: true, duration: 6, detail: 50 };
  const single = stage(createPortrait, fallback);
  const sequence = stage(createPortrait, { ...fallback, sequence: true });
  for (const time of [2.4, 4.4]) {
    assert.equal(sequence.frame(time), single.frame(time), 'missing scene falls back to first');
    assert.ok(sequence.engine.toSVG() === single.engine.toSVG());
  }
  const cameras = new Set();
  for (const move of ['still', 'dolly', 'drift']) {
    fallback.cameraMove = move;
    const start = single.frame(0);
    single.frame(1.5);
    const scale = single.commands.find(([name]) => name === 'scale');
    assert.ok(scale && scale[1] === scale[2] && scale[1] > 0);
    cameras.add(scale[1]);
    assert.equal(start, single.frame(fallback.duration), move + ' loop seam');
  }
  assert.equal(cameras.size, 3, 'camera moves should change the view');
  single.engine.destroy();
  sequence.engine.destroy();
}

function checkFraming(createPortrait) {
  for (const rotate of [0, 90, 180, 270]) {
    const config = { rotate, detail: 50, zoom: 1.2, panX: -.08, panY: .06 };
    const commands = [], view = canvas(commands);
    const engine = createPortrait(view, config, null, true);
    assert.equal(engine.framing(), null);
    engine.setImage(source, null, rotate === 90 || rotate === 180);
    assert.equal(engine.framing().face(), null);
    // Measure a source point in the actual preview rectangle, before animation.
    function point(u, v) {
      commands.length = 0;
      engine.drawOriginal(view.getContext('2d'), view.width, view.height);
      const [, , left, top, width, height] = commands.find(cmd => cmd[0] === 'drawImage');
      const x = left + u * width, y = top + v * height;
      switch (rotate) {
        case 90: return [1 - y / view.width, x / view.height];
        case 180: return [1 - x / view.width, 1 - y / view.height];
        case 270: return [y / view.width, 1 - x / view.height];
        default: return [x / view.width, y / view.height];
      }
    }
    const crop = engine.framing();
    const [x, y] = point(.54, .46);
    const target = [x + .06, y - .025];
    Object.assign(config, crop.move(x, y, ...target, 1.4));
    engine.layout();
    assert.equal(config.zoom, 1.68);
    // Allow half a pan increment for the editor's hundredth-step sliders.
    assert.ok(point(.54, .46).every((p, i) => Math.abs(p - target[i]) < .006), 'drag at ' + rotate);
    assert.equal(crop.move(x, y, x, y, .1).zoom, 1);
    const far = crop.move(x, y, 10, -10, 10);
    assert.deepEqual({ ...far }, { zoom: 3, panX: 1, panY: -1 });
    engine.setMarks(marks);
    Object.assign(config, engine.framing().face());
    engine.layout();
    assert.ok(config.zoom > 1 && config.zoom <= 3);
    assert.ok(point(.46, .47).every(p => Math.abs(p - .5) < .01), 'center face at ' + rotate);
    engine.destroy();
  }
}

export async function checkCinema(script, project) {
  const defaults = { hud: true, crt: true, density: .72, caption: 'ACCESS GRANTED',
    sequence: false, transition: 'fade', cameraMove: 'still', score: 'off' };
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
  const signatures = new Set();
  for (const effect of ['classic', 'cipher', 'trace', 'signal', 'globe', 'irisScan', 'printScan', 'wire', 'vortex', 'hearts', 'petals', 'starlight']) {
    const config = { ...defaults, effect, palette: 'phosphor', caption: 'کُد 01', detail: 50,
      loop: true, duration: 7, glow: .4 };
    const saved = await project.save({ config, sample: true });
    const { config: restored } = await project.open(saved, defaults);
    for (const [key, value] of Object.entries(config)) assert.equal(restored[key], value, key);

    const { engine, frame, commands } = stage(context.createPortrait, restored);
    const start = frame(0), middle = frame(2.5);
    assert.notEqual(start, middle, effect + ' must animate');
    assert.equal(start, frame(config.duration), effect + ' loop seam');
    assert.equal(middle, frame(2.5), effect + ' repeatability');
    assert.ok(!signatures.has(middle), effect + ' duplicated another effect');
    signatures.add(middle);
    if (effect === 'vortex' || effect === 'wire') {
      assert.ok(commands.some(([name]) => name === 'lineTo'), effect + ' missing linework');
    }
    if (effect === 'cipher') {
      for (const [key, value] of Object.entries({ hud: false, crt: false, density: 0 })) {
        restored[key] = value;
        assert.notEqual(middle, frame(2.5), key + ' toggle had no effect');
        restored[key] = config[key];
      }
    }
    engine.destroy();
  }
  const sequence = { sequence: true, transition: 'wipe', cameraMove: 'drift', loop: true,
    duration: 6, transparent: true, particles: false, detail: 50, score: 'radar', scoreLevel: .6,
    effect: 'classic', palette: 'photo', effect2: 'wire', palette2: 'sky',
    effect3: 'vortex', palette3: 'phosphor' };
  const saved = await project.save({ config: sequence, sample: true });
  const { config: restored } = await project.open(saved);
  for (const [key, value] of Object.entries(sequence)) assert.equal(restored[key], value, key);
  checkSequence(context.createPortrait, restored);
  checkFraming(context.createPortrait);
  checkTitle(context.createPortrait);
  for (const config of [{ density: 1.1 }, { caption: 'x'.repeat(41) }, { hud: 'on' }, { crt: 1 },
    { effect2: 'missing' }, { palette3: 'unknown' }, { sequence: 1 }, { transition: 'slide' },
    { cameraMove: 'fast' }, { score: 'invalid' }, { scoreLevel: 1.1 }, { zoom: 3.1 }, { panY: -1.1 }]) {
    await assert.rejects(project.save({ config, sample: true }), { code: 'PROJECT_INVALID' });
  }
}
