// Offline frame-by-frame export. Slow devices take longer to render, but the
// video still has exactly six seconds of motion at a constant 24 frames/s.
window.GlyphCinema = (() => {
  "use strict";
  const fps = 24, count = 6 * fps;
  const timestamp = i => Math.round(i * 1e6 / fps);
  const supported = () => typeof window.VideoEncoder === "function" &&
    typeof window.VideoFrame === "function";

  // ISO BMFF: one video track, one contiguous chunk, AVC length-prefixed NALs.
  // Constrained Baseline has no B-frames, so decode and display times coincide.
  function mp4(width, height, config, samples, keys) {
    const u16 = (...v) => new Uint8Array(v.flatMap(n => [n >>> 8, n]));
    const u32 = (...v) => new Uint8Array(v.flatMap(n => [n >>> 24, n >>> 16, n >>> 8, n]));
    const pad = n => new Uint8Array(n);
    const box = (name, ...parts) => {
      const body = new Blob(parts);
      return new Blob([u32(body.size + 8), name, body]);
    };
    const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
    const matrix = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000);
    const clock = u32(0, 0, fps * 1000, count * 1000);
    const file = box("ftyp", "isom", u32(512), "isomiso2avc1mp41");
    const movie = full("mvhd", 0, clock, u32(65536), u16(256), pad(10), matrix, pad(24), u32(2));
    const track = full("tkhd", 7, u32(0, 0, 1, 0, count * 1000), pad(16), matrix,
      u32(width << 16, height << 16));
    const media = full("mdhd", 0, clock, u16(0x55c4, 0)); // Language: und
    const handler = full("hdlr", 0, u32(0), "vide", pad(12), "VideoHandler\0");
    const data = box("dinf", full("dref", 0, u32(1), full("url ", 1)));
    const avc = box("avc1", pad(6), u16(1), pad(16), u16(width, height),
      u32(72 << 16, 72 << 16, 0), u16(1), pad(32), u16(24, 65535), box("avcC", config));
    function header(offset) {
      const table = box("stbl",
        full("stsd", 0, u32(1), avc),
        full("stts", 0, u32(1, count, 1000)),
        full("stss", 0, u32(keys.length, ...keys)),
        full("stsc", 0, u32(1, 1, count, 1)),
        full("stsz", 0, u32(0, count, ...samples.map(s => s.byteLength))),
        full("stco", 0, u32(1, offset)));
      const info = box("minf", full("vmhd", 1, pad(8)), data, table);
      return box("moov", movie, box("trak", track, box("mdia", media, handler, info)));
    }
    // Keep metadata before media for progressive playback.
    const moov = header(file.size + header(0).size + 8);
    return new Blob([file, moov, box("mdat", ...samples)], { type: "video/mp4" });
  }

  function record(canvas, renderAt, onProgress = () => {}) {
    let cancel;
    const promise = new Promise((resolve, reject) => {
      const { width, height } = canvas;
      const samples = [], keys = [];
      let config, encoder, timeout, done = false;
      const visibility = () => { if (document.hidden) cancel(); };
      function finish(result, error) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        document.removeEventListener("visibilitychange", visibility);
        if (encoder && encoder.state !== "closed") encoder.close();
        samples.length = 0;
        if (error) reject(error);
        else resolve(result);
      }
      cancel = () => finish(null);
      const fail = err => finish(null, err || new Error("AVC encoding failed"));
      function watchdog() {
        clearTimeout(timeout);
        timeout = setTimeout(() => fail(new Error("AVC encoder timed out")), 30000);
      }
      function output(chunk, metadata) {
        if (done) return;
        try {
          const desc = metadata?.decoderConfig?.description;
          if (desc) {
            const bytes = new Uint8Array(desc);
            if (config && (bytes.length !== config.length || bytes.some((b, i) => config[i] !== b)))
              throw new Error("AVC configuration changed");
            config = bytes.slice();
          }
          if (!chunk.byteLength || Math.abs(chunk.timestamp - timestamp(samples.length)) > 1)
            throw new Error("Missing or reordered frame");
          const bytes = new Uint8Array(chunk.byteLength);
          chunk.copyTo(bytes);
          samples.push(bytes);
          if (chunk.type === "key") keys.push(samples.length);
          watchdog();
        } catch (error) { fail(error); }
      }
      async function run() {
        if (document.hidden) return cancel();
        if (!supported() || !width || !height || (width | height) & 1)
          throw new Error("AVC export unavailable");
        document.addEventListener("visibilitychange", visibility);
        watchdog();
        const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
        const options = {
          codec: blocks <= 8192 ? "avc1.42E028" : "avc1.42E032",
          width, height, framerate: fps, bitrate: 12000000,
          avc: { format: "avc" }, latencyMode: "quality"
        };
        if (!(await VideoEncoder.isConfigSupported(options)).supported)
          throw new Error("AVC codec unavailable");
        if (done) return;
        encoder = new VideoEncoder({ output, error: fail });
        encoder.configure(options);
        onProgress(0);
        const yieldUI = () => new Promise(next => setTimeout(next, 0));
        for (let i = 0; i < count; i++) {
          while (!done && encoder.encodeQueueSize >= 4) await yieldUI();
          if (done) return;
          renderAt(i / fps);
          const frame = new VideoFrame(canvas, {
            timestamp: timestamp(i), duration: timestamp(i + 1) - timestamp(i), alpha: "discard"
          });
          try { encoder.encode(frame, { keyFrame: i % (2 * fps) === 0 }); }
          finally { frame.close(); }
          onProgress((i + 1) / (count + 1));
          await yieldUI();
        }
        if (done) return;
        await encoder.flush();
        if (done) return;
        if (config?.[0] !== 1 || samples.length !== count || keys[0] !== 1)
          throw new Error("Incomplete AVC export");
        const blob = mp4(width, height, config, samples, keys);
        onProgress(1);
        finish({ blob, ext: "mp4" });
      }
      run().catch(fail);
    });
    return { promise, cancel };
  }
  return { supported, record };
})();
