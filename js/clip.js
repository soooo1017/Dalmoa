// 영상 다루기: 촬영일 읽기, 3초를 낱장으로 풀기, 한 장의 영상(MP4)으로 묶기. 모두 기기 안에서 한다
(function () {
  const SECONDS = 3;
  const FPS = 20;
  const COUNT = SECONDS * FPS;
  const SHORT_SIDE = 720; // 낱장의 짧은 변. 콜라주 한 칸에 충분한 크기

  const isVideo = (file) => /^video\//.test(file.type) || /\.(mov|mp4|m4v|webm)$/i.test(file.name);
  const once = (el, name, ms) => new Promise((ok, no) => {
    const end = (fn, arg) => { clearTimeout(timer); el.removeEventListener(name, good); el.removeEventListener('error', bad); fn(arg); };
    const good = () => end(ok);
    const bad = () => end(no, new Error('video'));
    const timer = setTimeout(bad, ms);
    el.addEventListener(name, good);
    el.addEventListener('error', bad);
  });

  // MP4·MOV는 촬영 정보가 moov 상자에 들어 있다. 상자 머리만 읽어 찾아간다
  const readDate = async (file) => {
    const bytes = async (from, size) => new DataView(await file.slice(from, from + size).arrayBuffer());
    for (let at = 0, n = 0; at + 16 <= file.size && n < 100; n++) {
      const head = await bytes(at, 16);
      let size = head.getUint32(0);
      if (size === 1) size = Number(head.getBigUint64(8));
      if (size === 0) size = file.size - at;
      if (size < 8) return null;
      if (head.getUint32(4) === 0x6d6f6f76) return size > 4e7 ? null : Core.parseMovieDate(await bytes(at, size)); // 'moov'
      at += size;
    }
    return null;
  };

  const seek = async (v, t) => {
    if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return;
    const done = once(v, 'seeked', 8000);
    v.currentTime = t;
    await done;
  };
  // 영상을 열어 work에 넘기고, 끝나면 정리한다
  const using = async (file, work) => {
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
    const url = URL.createObjectURL(file);
    try {
      const loaded = once(v, 'loadeddata', 15000);
      v.src = url;
      v.load();
      await loaded;
      // 아이폰은 한 번 재생해야 화면이 그려진다
      try { await v.play(); } catch (e) { /* 자동 재생이 막혀도 계속한다 */ }
      v.pause();
      if (!v.videoWidth) throw new Error('video');
      // 길이가 적혀 있지 않은 영상은 끝까지 가 봐야 알 수 있다
      if (!Number.isFinite(v.duration)) await seek(v, 1e7);
      return await work(v, Number.isFinite(v.duration) ? v.duration : v.currentTime);
    } finally {
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    }
  };
  const copy = (v, canvas, side) => {
    const k = Math.min(1, side / Math.min(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * k);
    canvas.height = Math.round(v.videoHeight * k);
    canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
  };
  // 크롬은 JPEG 저장을 한가할 때로 미룬다. 뒤로 가기 직후에는 한 장에 1초씩 걸려서, 바로 처리되는 WebP를 쓴다
  const TYPE = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    return c.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  })();
  const grab = async (v, canvas, side, quality) => {
    copy(v, canvas, side);
    const blob = await new Promise((ok) => canvas.toBlob(ok, TYPE, quality));
    if (!blob) throw new Error('blob');
    return blob;
  };

  // start초의 한 장면
  const still = (file, start, side = 1080) => using(file, async (v, duration) => {
    await seek(v, Math.min(start, Math.max(0, duration - 0.05)));
    return { blob: await grab(v, document.createElement('canvas'), side, 0.92), duration };
  });
  // 영상 전체를 고르게 나눈 작은 장면들. 구간 고르는 띠에 깐다
  const film = (file, count, onFrame, alive) => using(file, async (v, duration) => {
    const canvas = document.createElement('canvas');
    for (let n = 0; n < count && alive(); n++) {
      await seek(v, (duration * (n + 0.5)) / count);
      onFrame(await grab(v, canvas, 120, 0.7), n);
    }
  });
  // 한 번 재생하면서 지나가는 장면을 jobs에 받아 적는다. 장면을 하나씩 찾아가는 것보다 빠르다
  const record = async (v, start, own, alive, jobs, rate) => {
    if (!v.requestVideoFrameCallback) return;
    await seek(v, start);
    v.playbackRate = rate;
    const spare = [];
    let last = performance.now();
    let open = true;
    const catchFrame = (now, info) => {
      if (!open) return;
      last = performance.now();
      const n = Math.floor((info.mediaTime - start) * FPS + 0.01);
      if (n >= 0 && n < own && !jobs[n]) {
        const canvas = spare.pop() || document.createElement('canvas');
        copy(v, canvas, SHORT_SIDE);
        jobs[n] = new Promise((ok) => canvas.toBlob((blob) => { spare.push(canvas); ok(blob); }, TYPE, 0.85));
      }
      if (n >= own - 1) open = false; else v.requestVideoFrameCallback(catchFrame);
    };
    v.requestVideoFrameCallback(catchFrame);
    try { await v.play(); } catch (e) { return; }
    while (open && alive() && !v.ended && performance.now() - last < 1000) await new Promise((ok) => setTimeout(ok, 30));
    open = false;
    v.pause();
    await Promise.all(jobs);
    spare.forEach((c) => { c.width = c.height = 0; });
  };
  let quick = true; // 두 배로 재생해도 장면을 받아 적을 수 있는 기기인지
  // start초부터 3초를 낱장으로 푼다. 3초보다 짧으면 처음으로 돌아가 채운다. alive가 거짓이면 그만둔다
  const frames = (file, start, alive) => using(file, async (v, duration) => {
    const length = Math.min(SECONDS, duration - start);
    const own = Math.max(1, Math.min(COUNT, Math.floor(length * FPS)));
    const jobs = Array(own).fill(null);
    const got = () => jobs.filter(Boolean).length / own;
    if (quick) { await record(v, start, own, alive, jobs, 2); quick = got() >= 0.5; }
    if (!quick && alive()) await record(v, start, own, alive, jobs, 1);
    v.playbackRate = 1;
    const list = await Promise.all(jobs);
    // 한두 장면만 빠졌으면 앞 장면으로 잇고, 더 많으면 빠진 장면만 찾아가서 받는다
    if (list.filter(Boolean).length < own * 0.95) {
      const canvas = document.createElement('canvas');
      for (let n = 0; n < own; n++) {
        if (!alive()) return null;
        if (list[n]) continue;
        await seek(v, Math.min(start + n / FPS, Math.max(0, duration - 0.05)));
        list[n] = await grab(v, canvas, SHORT_SIDE, 0.85);
      }
      canvas.width = canvas.height = 0;
    }
    if (!alive()) return null;
    let before = list.find(Boolean);
    list.forEach((blob, n) => { before = list[n] = blob || before; });
    return Array.from({ length: COUNT }, (_, n) => list[n % own]);
  });

  // 아이폰과 갤러리에서 바로 열리는 H.264를 먼저 쓰고, 없으면 VP9을 쓴다
  const pickCodec = async (width, height) => {
    if (!window.VideoEncoder || !window.VideoFrame) return null;
    for (const [codec, type] of [['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e028', 'avc'], ['vp09.00.40.08', 'vp9']]) {
      const config = { codec, width, height, bitrate: 9e6, framerate: FPS };
      try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, type }; } catch (e) { /* 다음 방식 */ }
    }
    return null;
  };
  // draw(n)이 canvas에 n번째 장면을 그린다. 화면을 떠나 alive가 거짓이면 null
  const encode = async (canvas, draw, alive, onProgress) => {
    await draw(0);
    const { width, height } = canvas;
    const picked = await pickCodec(width, height);
    if (!picked) throw new Error('codec');
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(), fastStart: 'in-memory',
      video: { codec: picked.type, width, height, frameRate: FPS },
    });
    let failed = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => { failed = e; },
    });
    try {
      encoder.configure(picked.config);
      for (let n = 0; n < COUNT; n++) {
        if (n) await draw(n);
        while (encoder.encodeQueueSize > 4 && !failed) await new Promise((ok) => setTimeout(ok, 5));
        if (failed) throw failed;
        if (!alive()) return null;
        const frame = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
        encoder.encode(frame, { keyFrame: n % FPS === 0 });
        frame.close();
        onProgress((n + 1) / COUNT);
        await new Promise((ok) => setTimeout(ok));
      }
      await encoder.flush();
      if (failed) throw failed;
    } finally { if (encoder.state !== 'closed') encoder.close(); }
    muxer.finalize();
    return new Blob([muxer.target.buffer], { type: 'video/mp4' });
  };

  window.Clip = { SECONDS, isVideo, readDate, still, film, frames, encode };
})();
