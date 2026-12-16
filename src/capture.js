// Capture the artwork only, with a fixed frame size even if the screen rotates.
window.GlyphCapture = (() => {
  "use strict";
  const duration = 6000, fps = 30;
  const formats = ["video/mp4;codecs=avc1.42E028", "video/mp4",
    "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const available = type => MediaRecorder.isTypeSupported(type);
  const supported = () => typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    typeof window.MediaRecorder?.isTypeSupported === "function" && formats.some(available);

  function record(canvas, onProgress = () => {}) {
    let cancel = () => {};
    const promise = new Promise((resolve, reject) => {
      const output = document.createElement("canvas"), chunks = [];
      let stream, recorder, raf, timer, start, lastFrame = -1;
      let done = false, stopping = false;
      const visibility = () => { if (document.hidden) cancel(); };
      function finish(result, error) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        cancelAnimationFrame(raf);
        document.removeEventListener("visibilitychange", visibility);
        if (recorder) {
          recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
          if (recorder.state !== "inactive") try { recorder.stop(); } catch {}
        }
        stream?.getTracks().forEach(track => track.stop());
        output.width = output.height = 0;
        chunks.length = 0;
        if (error) reject(error);
        else resolve(result);
      }
      cancel = () => finish(null);
      const fail = error => finish(null, error || new Error("Recording failed"));

      function stop() {
        if (stopping || done) return;
        stopping = true;
        clearTimeout(timer);
        cancelAnimationFrame(raf);
        try {
          recorder.stop();
          timer = setTimeout(() => fail(new Error("Encoder timed out")), 10000);
          onProgress(1);
        } catch (error) { fail(error); }
      }
      try {
        if (document.hidden) return cancel();
        if (!supported() || !canvas.width || !canvas.height) throw new Error("Recording unavailable");
        const scale = Math.min(1, 1920 / Math.max(canvas.width, canvas.height));
        const even = n => Math.max(2, 2 * Math.round(n * scale / 2));
        const w = output.width = even(canvas.width), h = output.height = even(canvas.height);
        const ctx = output.getContext("2d", { alpha: false });
        ctx.imageSmoothingQuality = "high";
        stream = output.captureStream(fps);
        let lastError;
        for (const mimeType of formats.filter(available)) {
          try {
            recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10000000 });
            recorder.start();
            break;
          } catch (error) { lastError = error; recorder = null; }
        }
        if (!recorder) return fail(lastError);
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
        recorder.onerror = event => fail(event.error);
        recorder.onstop = () => {
          if (!stopping || !chunks.length) return fail(new Error("Incomplete video"));
          const type = (chunks[0].type || recorder.mimeType).split(";")[0];
          finish({ blob: new Blob(chunks, { type }), ext: type === "video/mp4" ? "mp4" : "webm" });
        };
        document.addEventListener("visibilitychange", visibility);
        function draw() {
          if (done || stopping) return;
          const elapsed = performance.now() - start;
          if (elapsed >= duration) return stop();
          const frame = Math.floor(elapsed * fps / 1000);
          try {
            if (frame !== lastFrame) {
              lastFrame = frame;
              const s = Math.min(w / canvas.width, h / canvas.height);
              const dw = canvas.width * s, dh = canvas.height * s;
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(canvas, (w - dw) / 2, (h - dh) / 2, dw, dh);
              onProgress(elapsed / duration);
            }
            if (!done) raf = requestAnimationFrame(draw);
          } catch (error) { fail(error); }
        }
        start = performance.now();
        timer = setTimeout(stop, duration);
        draw();
      } catch (error) { fail(error); }
    });
    return { promise, cancel };
  }
  return { supported, record };
})();
