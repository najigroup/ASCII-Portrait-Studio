window.createExportPanel = editor => {
  'use strict';
  const {state, play, engine} = editor;
  const {$, t, download, toast} = GlyphUI;
  const media = GlyphMedia;
  const output = $('output');
  const record = $('record');
  const isAnimation = format => ['mp4', 'webm', 'gif'].includes(format);
  let session = null;

  function dimensions({aspect, resolution, format, fps, duration}) {
    const [across, down] = aspect.split(':').map(Number);
    const scale = resolution / Math.min(across, down);
    // Video encoders require both dimensions to be even.
    const width = 2 * Math.round((across * scale) / 2);
    const height = 2 * Math.round((down * scale) / 2);
    if (format === 'gif') return GlyphExport.gifSize(width, height, fps, duration);
    return {width, height, fps};
  }

  function refresh() {
    const {config, source} = state();
    const {format, duration} = config;
    const animated = isAnimation(format);
    const video = animated && format !== 'gif';
    const available = !animated || GlyphExport.supported(format);
    const showSize = format !== 'html' && format !== 'txt';
    const {width, height, fps} = dimensions(config);

    $('dimensions').hidden = !showSize;
    $('videoOptions').hidden = !animated;
    $('fpsRow').hidden = !video;
    $('alphaRow').hidden = format !== 'png';
    $('render').disabled = !available;
    $('formatName').textContent = format.toUpperCase();

    const info = [format.toUpperCase()];
    if (showSize) info.push(width + ' × ' + height);
    if (animated) info.push(fps + ' fps', duration + ' s');
    $('outputInfo').textContent = info.join('  ·  ');

    const hint = $('formatHint');
    if (!available) {
      hint.textContent = t('formatError');
    } else if (video) {
      const sound = !media.muted && media.hasAudio;
      hint.textContent = t(sound ? 'soundOn' : 'silent') + ' · ' + t('codecHint');
    } else if (format === 'html' && source?.photos) {
      hint.textContent = t('storyWarning');
    } else {
      hint.textContent = t(format + 'Hint');
    }
  }

  function open() {
    if (!media.source || session) return;
    refresh();
    output.showModal();
  }

  function progress(fraction) {
    record.querySelector('progress').value = fraction;
    $('progressValue').textContent = Math.round(fraction * 100) + '%';
  }

  function cancel() {
    if (!session) return;
    session.cancelled = true;
    session.job?.cancel();
  }

  function stillFrame(format, canvas, renderer) {
    if (format === 'txt') return new Blob([renderer.toText()], {type: 'text/plain;charset=utf-8'});
    if (format === 'svg') return new Blob([renderer.toSVG()], {type: 'image/svg+xml;charset=utf-8'});
    if (format === 'png') {
      return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error('PNG unavailable'));
        }, 'image/png');
      });
    }
  }

  async function recordClip(canvas, renderer, decoder, config, fps) {
    const {format, duration, loop} = config;
    const audioBuffer = media.muted || format === 'gif' ? null : media.audioBuffer;

    async function renderAt(seconds) {
      if (decoder) await decoder.seek(seconds);
      config.beat = media.beat(seconds);
      renderer.renderAt(seconds);
    }

    session.job = GlyphExport.record(canvas, renderAt, {format, fps, duration, loop, audioBuffer}, progress);
    const result = await session.job.promise;
    if (!result) session.cancelled = true;
    return result?.blob;
  }

  async function render(override) {
    if (session || !media.source) return;
    session = {cancelled: false, job: null};
    const {config, marks, font, source, sample} = state();
    const format = override || config.format;
    const animated = isAnimation(format);
    const settings = {...config, format, transparent: format === 'png' && config.transparent};
    const {width, height, fps} = dimensions(settings);
    const {playing, time} = engine;
    let decoder, renderer, blob, error;

    play(false);
    if (output.open) output.close();
    progress(0);
    record.showModal();
    try {
      // Let the progress dialog paint before the first frame.
      await new Promise(resolve => setTimeout(resolve, 30));
      if (format === 'html') {
        blob = await GlyphProject.viewer(source, settings, marks, sample, font);
      } else {
        const canvas = Object.assign(document.createElement('canvas'), {width, height});
        if (animated && ['video', 'camera'].includes(media.kind)) decoder = await media.prepareExport();
        if (session.cancelled) return;

        // A separate renderer keeps the preview at the user's playhead.
        renderer = createPortrait(canvas, settings, null, true);
        const frameSource = source.photos ? createAlbum(source.photos, settings) : decoder?.source || source;
        renderer.setImage(frameSource, marks, sample);
        if (animated) {
          blob = await recordClip(canvas, renderer, decoder, settings, fps);
        } else {
          renderer.renderAt(time);
          blob = await stillFrame(format, canvas, renderer);
        }
      }

      if (session.cancelled) return;
      if (!blob?.size) {
        error = 'failed';
        return;
      }
      let name = settings.sequence ? 'sequence' : settings.effect;
      if (source.photos) name = settings.albumMode;
      download(blob, 'Glyph-' + name + '.' + format);
    } catch (cause) {
      error = animated ? 'formatError' : 'failed';
      if (cause.code === 'AUDIO') error = 'soundError';
    } finally {
      decoder?.dispose();
      renderer?.destroy();
      const {cancelled} = session;
      session = null;
      record.close();
      play(playing);
      if (cancelled) toast(t('canceled'));
      else if (error) toast(t(error));
    }
  }

  $('export').onclick = open;
  $('render').onclick = () => render();
  $('cancel').onclick = cancel;
  record.oncancel = event => {
    event.preventDefault();
    cancel();
  };
  return {open, refresh, render};
};
