// A local GIF89a writer. Reuse pixel, quantizer and dictionary storage across
// frames. The output only retains the compressed, independently colored frames.
window.GlyphGIF = (() => {
  "use strict";

  function size(width, height, fps, duration) {
    if (![width, height, fps, duration].every(n => Number.isFinite(n) && n > 0))
      throw new RangeError("Invalid GIF dimensions or timing");
    fps = Math.max(1, Math.min(20, Math.floor(fps)));
    const frames = Math.max(1, Math.round(fps * duration));
    const scale = Math.min(1, 720 / Math.max(width, height),
      Math.sqrt(165000000 / (frames * width * height)));
    const fit = n => Math.max(1, Math.floor(n * scale + 1e-8));
    return { width: fit(width), height: fit(height), fps };
  }

  function writer(length) {
    const indices = new Uint8Array(length), palette = new Uint8Array(768);
    const bins = new Uint32Array(length), used = new Uint32Array(1 << 18);
    const counts = new Uint32Array(used.length), lookup = new Uint8Array(used.length);
    const red = new Uint32Array(used.length), green = red.slice(), blue = red.slice();
    const dictionary = new Uint32Array(8192), output = new Uint8Array(length * 2 + 64);

    // Divide the group with the largest color error along its most variable
    // channel. Pixel weighting keeps detail in the shadows of ASCII artwork.
    function group(start, end) {
      let n = 0, r = 0, g = 0, b = 0, rr = 0, gg = 0, bb = 0;
      for (let j = start; j < end; j++) {
        const k = used[j], weight = counts[k], x = red[k], y = green[k], z = blue[k];
        n += weight; r += x; g += y; b += z;
        rr += x * x / weight; gg += y * y / weight; bb += z * z / weight;
      }
      const vr = (rr - r * r / n) * 0.3, vg = (gg - g * g / n) * 0.5;
      const vb = (bb - b * b / n) * 0.2, score = Math.max(vr, vg, vb);
      const axis = score === vr ? red : score === vg ? green : blue;
      const mean = (axis === red ? r : axis === green ? g : b) / n;
      return { start, end, axis, mean, score: end - start > 1 ? score : 0,
        r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    }

    function quantize(data) {
      // Preserve small palettes exactly, including neighboring shades.
      const exact = new Map();
      for (let i = 0; i < length; i++) {
        const j = i * 4, key = data[j] << 16 | data[j+1] << 8 | data[j+2];
        let index = exact.get(key);
        if (index === undefined) {
          index = exact.size;
          if (index === 256) break;
          exact.set(key, index);
          palette.set(data.subarray(j, j+3), index * 3);
        }
        indices[i] = index;
        if (i === length - 1) return Math.max(1, Math.ceil(Math.log2(exact.size)));
      }

      // Each 6-bit-per-channel bin retains its full 8-bit RGB sums.
      let occupied = 0;
      for (let i = 0; i < length; i++) {
        const p = i * 4, r = data[p], g = data[p+1], b = data[p+2];
        const k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
        bins[i] = k;
        if (!counts[k]++) used[occupied++] = k;
        red[k] += r; green[k] += g; blue[k] += b;
      }
      const groups = [group(0, occupied)];
      while (groups.length < Math.min(256, occupied)) {
        let best = 0;
        for (let i = 1; i < groups.length; i++) {
          if (groups[i].score > groups[best].score) best = i;
        }
        const { start, end, axis, mean } = groups[best];
        let mid = start;
        for (let j = start; j < end; j++) {
          const k = used[j];
          if (axis[k] < mean * counts[k]) {
            used[j] = used[mid]; used[mid++] = k;
          }
        }
        if (mid === start || mid === end) break;
        groups[best] = group(start, mid);
        groups.push(group(mid, end));
      }
      groups.forEach(({ start, end, r, g, b }, index) => {
        palette.set([r, g, b], 3 * index);
        for (let j = start; j < end; j++) {
          const k = used[j];
          lookup[k] = index;
          counts[k] = red[k] = green[k] = blue[k] = 0;
        }
      });
      for (let i = 0; i < length; i++) indices[i] = lookup[bins[i]];
      return Math.max(1, Math.ceil(Math.log2(groups.length)));
    }

    // GIF LZW uses little-endian bit packing, 12-bit maximum codes and
    // length-prefixed data sub-blocks with up to 255 bytes per block.
    function lzw(min) {
      const clear = 1 << min, end = clear + 1;
      let next = end + 1, bits = min + 1, buffer = 0, pending = 0;
      let position = 2, block = 1;
      output[0] = min;
      function byte(value) {
        output[position++] = value;
        if (position - block === 256) {
          output[block] = 255;
          block = position++;
        }
      }
      function emit(code) {
        buffer |= code << pending;
        pending += bits;
        while (pending >= 8) { byte(buffer); buffer >>>= 8; pending -= 8; }
        if (next === (1 << bits) && bits < 12) bits++;
      }
      dictionary.fill(0);
      emit(clear);
      let prefix = indices[0];
      for (let i = 1; i < length; i++) {
        const value = indices[i], key = prefix << 8 | value;
        let slot = Math.imul(key, 0x9e3779b1) >>> 19;
        while (dictionary[slot] && dictionary[slot] >>> 12 !== key) slot = (slot + 1) & 8191;
        if (dictionary[slot]) {
          prefix = dictionary[slot] & 4095;
          continue;
        }
        emit(prefix);
        if (next < 4096) dictionary[slot] = key << 12 | next++;
        else {
          emit(clear); dictionary.fill(0);
          bits = min + 1; next = end + 1;
        }
        prefix = value;
      }
      emit(prefix); emit(end);
      if (pending) byte(buffer);
      output[block] = position - block - 1;
      if (output[block]) output[position++] = 0;
      return output.subarray(0, position);
    }

    return (pixels, width, height, delay) => {
      const depth = quantize(pixels);
      const header = Uint8Array.of(
        0x21, 0xf9, 4, 4, delay, delay >> 8, 0, 0,
        0x2c, 0, 0, 0, 0, width, width >> 8, height, height >> 8, 0x80 | (depth - 1)
      );
      return new Blob([header, palette.subarray(0, 3 << depth), lzw(Math.max(2, depth))]);
    };
  }

  async function encode(canvas, renderAt, { fps, duration, loop }, job) {
    const dim = size(canvas.width, canvas.height, fps, duration);
    const { width, height } = dim, count = Math.max(1, Math.round(duration * dim.fps));
    const parts = ["GIF89a", Uint8Array.of(width, width >> 8, height, height >> 8, 0x70, 0, 0)];
    if (loop) parts.push(Uint8Array.of(0x21, 0xff, 11), "NETSCAPE2.0", Uint8Array.of(3, 1, 0, 0, 0));
    const resize = width !== canvas.width || height !== canvas.height;
    const target = resize ? Object.assign(document.createElement("canvas"), { width, height }) : canvas;
    const ctx = target.getContext("2d", { alpha: false, willReadFrequently: true });
    if (!ctx) throw new Error("GIF canvas unavailable");
    if (resize) ctx.imageSmoothingQuality = "high";
    const encodeFrame = writer(width * height);
    // Difference of rounded boundaries keeps total timing exact at rates
    // such as 12 fps which do not divide the GIF centisecond timebase.
    const centiseconds = i => Math.round(i * 100 * duration / count);
    for (let i = 0; i < count; i++) {
      job.check();
      await renderAt(i * duration / count);
      job.check();
      if (resize) ctx.drawImage(canvas, 0, 0, width, height);
      parts.push(encodeFrame(ctx.getImageData(0, 0, width, height).data, width, height,
        centiseconds(i + 1) - centiseconds(i)));
      job.progress((i + 1) / count);
      if (i + 1 < count) await new Promise(resolve => setTimeout(resolve, 0));
    }
    job.check();
    parts.push(Uint8Array.of(0x3b));
    return { blob: new Blob(parts, { type: "image/gif" }), ext: "gif" };
  }

  return { size, encode };
})();
