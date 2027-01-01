// 영상에서 쓸 3초 고르기. 정산과 예산이 같이 쓴다
// 영상을 넣은 것(owner)은 { url, img, clip }을 갖는다. url·img는 시작 장면이고, 움직이는 3초는 clip에 둔다
(function () {
  const FILM = 8;
  const isLong = (clip) => clip.duration > Clip.SECONDS + 0.1;
  const loadImage = (url) => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error('image'));
    img.src = url;
  });
  const read = async (file) => {
    const { blob, duration } = await Clip.still(file, 0);
    const url = URL.createObjectURL(blob);
    return { url, blob, img: await loadImage(url), clip: { file, url: URL.createObjectURL(file), start: 0, duration, frames: null, film: [] } };
  };
  // 보관해 둔 영상을 되살린다
  const revive = (file, start, duration) => ({ file, url: URL.createObjectURL(file), start, duration, frames: null, film: [] });
  // 영상은 하나씩 차례로 푼다. 그동안 다른 칸을 계속 고를 수 있다
  // 구간 고르는 띠(films)는 보고 있는 영상만 만들고, 3초를 푸는 일(cuts)보다 먼저 한다
  const films = [], cuts = [];
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    await new Promise((ok) => setTimeout(ok, 30)); // 구간 고르기가 열리면 띠를 먼저 만들 수 있게 잠깐 기다린다
    while (films.length || cuts.length) await (films.shift() || cuts.shift())();
    running = false;
  };
  const unpack = (clip) => {
    const turn = {};
    clip.turn = turn;
    clip.frames = null;
    clip.ready = new Promise((ok, no) => {
      cuts.push(async () => {
        const alive = () => clip.turn === turn;
        try {
          const list = alive() ? await Clip.frames(clip.file, clip.start, alive) : null;
          if (list && alive()) clip.frames = list;
          ok();
        } catch (e) { no(e); }
      });
    });
    clip.ready.catch(() => {});
    run();
  };
  let onFilm = () => {};
  const needFilm = (clip) => {
    if (clip.filming || !isLong(clip)) return;
    clip.filming = true;
    films.push(() => Clip.film(clip.file, FILM, (blob, n) => {
      clip.film[n] = URL.createObjectURL(blob);
      onFilm(clip);
    }, () => clip.turn).catch(() => {}));
    run();
  };
  const start = unpack;
  const release = (clip) => { clip.turn = null; [clip.url, ...clip.film].forEach((u) => URL.revokeObjectURL(u)); };

  // 풀어 둔 3초를 한 장면씩 그려 영상으로 묶는다. clips: [[열쇠, clip]]. paint(canvas, { 열쇠: 그림 })
  const make = async (clips, paint, alive, say) => {
    for (let n = 0; n < clips.length; n++) {
      const clip = clips[n][1];
      say(`영상을 준비하고 있어요. ${n + 1} / ${clips.length}`);
      if (!clip.frames) await clip.ready.catch(() => {});
      if (!clip.frames && alive()) { unpack(clip); await clip.ready; }
      if (!alive()) return null;
      if (!clip.frames) throw new Error('frames');
    }
    const c = document.createElement('canvas');
    const draw = async (n) => {
      const moving = {};
      await Promise.all(clips.map(async ([key, clip]) => { moving[key] = await createImageBitmap(clip.frames[n]); }));
      paint(c, moving);
      Object.values(moving).forEach((img) => img.close());
    };
    return Clip.encode(c, draw, alive, (k) => say(`영상을 만들고 있어요. ${Math.round(k * 100)}%`));
  };

  const clock = (t) => {
    const tenths = Math.round(t * 10);
    return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
  };
  // onStart(owner): 구간을 바꾼 순간. onImage(owner, 옛 url): 시작 장면을 바꾼 뒤
  const trimmer = (onStart, onImage) => {
    const box = Object.assign(document.createElement('div'), { id: 'trimmer', hidden: true });
    box.innerHTML = `<video id="pickedVid" muted playsinline></video>
      <div id="trim"><label for="trimAt">쓸 3초 <span id="trimText"></span></label>
        <div id="strip"><div id="film" aria-hidden="true"></div><input id="trimAt" type="range" min="0" step="0.1"><i id="playhead" aria-hidden="true"></i></div>
        <p class="fine">틀을 좌우로 밀어 쓸 부분을 고르세요.</p></div>
      <p id="trimAll" class="fine">3초보다 짧은 영상은 처음부터 되풀이해요.</p>`;
    const $ = (id) => box.querySelector(`#${id}`);
    const [vid, strip, film, at] = ['pickedVid', 'strip', 'film', 'trimAt'].map($);
    vid.muted = true;
    let owner = null;
    let startAt = 0; // 막대를 미는 동안에도 바로 바뀌는 시작점
    let grip = 0; // 3초 틀의 너비(px)
    const drawFilm = () => film.replaceChildren(...Array.from({ length: FILM }, (_, n) => {
      const url = owner.clip.film[n];
      return url ? Object.assign(document.createElement('img'), { src: url, alt: '' }) : document.createElement('span');
    }));
    onFilm = (clip) => { if (owner && owner.clip === clip) drawFilm(); };
    const drawRange = () => {
      const end = startAt + Clip.SECONDS;
      $('trimText').textContent = `${clock(startAt)} ~ ${clock(end)}`;
      at.setAttribute('aria-valuetext', `${clock(startAt)}부터 ${clock(end)}까지`);
    };
    const sizeGrip = () => {
      if (!owner) return;
      // 긴 영상에서도 손가락으로 잡을 수 있는 크기는 지킨다
      grip = Math.max(44, (strip.clientWidth * Clip.SECONDS) / owner.clip.duration);
      strip.style.setProperty('--grip', `${grip}px`);
    };
    addEventListener('resize', sizeGrip);
    const playRange = () => {
      if (!owner) return;
      vid.currentTime = startAt;
      vid.play().catch(() => {});
    };
    // 고른 3초 안에서만 되풀이하고, 지금 어디를 재생하는지 선으로 보여준다
    const follow = () => {
      if (!owner) return;
      const length = Math.min(Clip.SECONDS, owner.clip.duration);
      if (!vid.seeking && !vid.paused && (vid.currentTime >= startAt + length || vid.currentTime < startAt - 0.3)) playRange();
      const room = strip.clientWidth - grip;
      const max = Number(at.max) || 1;
      const part = Math.min(1, Math.max(0, (vid.currentTime - startAt) / length));
      $('playhead').style.transform = `translateX(${(room * startAt) / max + part * grip}px)`;
      requestAnimationFrame(follow);
    };
    // put(box)으로 자리를 잡고 구간 고르기를 보여준다. 영상이 아니면 치운다
    const mount = (next, put) => {
      const running = Boolean(owner);
      owner = next && next.clip ? next : null;
      box.hidden = !owner;
      if (!owner) { vid.pause(); vid.removeAttribute('src'); vid.removeAttribute('poster'); vid.load(); film.replaceChildren(); return; }
      if (put) put(box);
      const { clip } = owner;
      startAt = clip.start;
      $('trim').hidden = !isLong(clip);
      $('trimAll').hidden = isLong(clip);
      at.max = Math.max(0, clip.duration - Clip.SECONDS).toFixed(1);
      at.value = startAt;
      vid.poster = owner.url;
      if (vid.src !== clip.url) vid.src = clip.url;
      needFilm(clip);
      drawFilm();
      drawRange();
      sizeGrip();
      playRange();
      if (!running) requestAnimationFrame(follow);
    };
    vid.onended = playRange;
    at.oninput = () => {
      startAt = Number(at.value);
      vid.pause();
      vid.currentTime = startAt;
      drawRange();
    };
    at.onchange = async () => {
      const p = owner;
      if (!p) return;
      const { clip } = p;
      startAt = clip.start = Number(at.value);
      unpack(clip);
      const { turn } = clip;
      onStart(p);
      playRange();
      try {
        const { blob } = await Clip.still(clip.file, clip.start), url = URL.createObjectURL(blob);
        const img = await loadImage(url);
        if (clip.turn !== turn || p.clip !== clip) { URL.revokeObjectURL(url); return; }
        if (owner === p) vid.poster = url;
        const old = p.url;
        Object.assign(p, { url, blob, img });
        onImage(p, old);
        URL.revokeObjectURL(old);
      } catch (e) { /* 대표 장면만 그대로 두고, 움직이는 부분은 새로 고른 3초를 쓴다 */ }
    };
    return { box, mount, now: () => owner };
  };
  window.Trim = { isLong, read, revive, start, release, make, trimmer };
})();
