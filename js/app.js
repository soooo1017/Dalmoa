(function () {
  const $ = (id) => document.getElementById(id);
  const MAX_SIDE = 1920; // 큰 원본은 메모리를 아끼려고 줄여서 보관한다
  const VIEWS = ['start', 'hub', 'year', 'month', 'gallery', 'design', 'words', 'done', 'saved'];
  const newState = () => ({
    year: Core.defaultYear(new Date()), keyword: '', phrase: '', style: 'full', ratio: '9:16',
    plans: {}, // { 사진 장수: 고른 배치 번호 }. 없으면 첫 번째
    type: Type.blank(), // 글꼴과 글자 크기·굵기
    color: null, // 고르기 전에는 프레임마다 정해진 기본 색
    show: { keyword: true, phrase: true, months: true }, // 입력했어도 이미지에서 뺄 수 있다
    pool: [], // 가져온 사진. 월별과 갤러리가 함께 쓴다. { id, key, file, date, thumb }
    months: Array.from({ length: 12 }, () => ({ photo: null, keyword: '' })),
  });
  let state = newState();
  // back: 고친 뒤 돌아갈 화면. 한 해 문구는 프레임 고르기에서도 고친다
  let view = { name: 'start', month: 0, back: 'hub' };
  let cells = [];
  let saved = false;
  let kept = false; // 만들어 둔 결과를 그대로 쓸 수 있는지
  let busy = false;
  let trimming = null; // 지금 3초를 고르고 있는 영상

  const make = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };
  const filled = () => state.months.flatMap((m, i) => (m.photo ? [i] : []));
  const label = (i) => [`${i + 1}월`, state.months[i].keyword.trim()].filter(Boolean).join(' ');

  // ---------- 화면 이동. 브라우저의 뒤로 가기도 단계별로 움직인다 ----------
  const show = (next) => {
    view = next;
    if (view.name !== 'month') mountTrim(null);
    if (view.name !== 'done') $('resultVid').pause();
    if (!['done', 'saved'].includes(view.name)) kept = false;
    for (const v of VIEWS) $(v).hidden = v !== view.name;
    $('reset').hidden = view.name === 'start';
    document.body.dataset.view = view.name;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    ({ hub: renderHub, year: renderYear, month: renderMonth, gallery: renderGallery, design: renderDesign, words: renderWords, done: renderDone }[view.name] || (() => {}))();
    scrollTo(0, 0);
  };
  const START = { name: 'start', month: 0, back: 'hub' };
  const trail = Trail(START, (s) => {
    const needsPhoto = ['design', 'words', 'done', 'saved'].includes(s.name);
    show(!VIEWS.includes(s.name) || (needsPhoto && !filled().length) ? START : s);
  });
  const go = (name, opt = {}) => trail.go({ ...START, ...opt, name });
  const back = (name, opt = {}) => trail.back({ ...START, ...opt, name }); // 지나온 화면으로 돌아간다

  // ---------- 콜라주 그리기 ----------
  const item = (i) => {
    const { photo: p, keyword } = state.months[i];
    return { month: i, img: p && p.img, w: p && p.w, h: p && p.h, crop: p && p.crop, keyword: keyword.trim() };
  };
  const planFor = (n) => Core.PLANS[n][state.plans[n] || 0];
  // moving: { 달: 영상의 한 장면 }. 있으면 대표 장면 대신 그린다
  const paint = (canvas, months, show, moving = {}) => Draw.render(canvas, {
    year: state.year, style: state.style, ratio: state.ratio, color: state.color, type: state.type,
    plan: planFor(months.length),
    keyword: show.keyword ? state.keyword.trim() : '', phrase: show.phrase ? state.phrase.trim() : '',
    items: months.map((i) => ({ ...item(i), ...(show.months ? {} : { keyword: '' }), ...moving[i] })),
  });
  const cellAt = (canvas, e) => {
    const r = canvas.getBoundingClientRect();
    const k = canvas.width / r.width;
    const x = (e.clientX - r.left) * k;
    const y = (e.clientY - r.top) * k;
    return cells.find((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
  };

  // ---------- 시작 ----------
  $('start').querySelector('button').onclick = () => go('hub');

  // ---------- 전체 / 월별 ----------
  const renderHub = () => {
    const n = filled().length;
    $('yearState').textContent = state.keyword.trim() || state.phrase.trim() || '키워드와 문구';
    $('yearLabel').textContent = `${state.year}년`;
    $('galleryState').textContent = state.pool.length ? `${state.pool.length}장 가져옴` : '한 번에 넣기';
    $('toDesign').disabled = !n;
    $('count').textContent = n ? `${n}개월을 골랐어요. 달을 누르면 고칠 수 있어요.` : '달을 눌러 사진을 넣어주세요. 한 장만 있어도 돼요.';
    $('grid').replaceChildren(...state.months.map((m, i) => {
      const btn = make('button', { type: 'button', className: m.photo ? 'slot' : 'slot empty' });
      btn.dataset.month = i;
      if (m.photo) btn.append(make('img', { src: m.photo.url, alt: '' }));
      btn.append(make('b', { textContent: m.photo ? label(i) : `${i + 1}월` }));
      btn.setAttribute('aria-label', `${label(i)}, ${m.photo ? '고치기' : '사진 고르기'}`);
      btn.onclick = () => go('month', { month: i });
      return btn;
    }));
  };
  $('toYear').onclick = () => go('year');
  $('toGallery').onclick = () => go('gallery');

  // ---------- 전체 ----------
  for (let y = new Date().getFullYear(); y >= 2000; y--) $('yearSel').append(make('option', { value: y, textContent: `${y}년` }));
  const renderYear = () => {
    $('yearSel').value = state.year;
    $('yearTitle').textContent = `${state.year}년`;
    $('keyword').value = state.keyword;
    $('phrase').value = state.phrase;
  };
  $('yearSel').onchange = () => { state.year = Number($('yearSel').value); $('yearTitle').textContent = `${state.year}년`; };
  $('keyword').oninput = () => { state.keyword = $('keyword').value; };
  $('phrase').oninput = () => { state.phrase = $('phrase').value.replace(/\n/g, ' '); };
  $('yearDone').onclick = () => back(view.back);
  $('yearBack').onclick = () => back(view.back);

  // ---------- 영상에서 쓸 3초 고르기. 월별 화면과 갤러리 창이 함께 쓴다 ----------
  const clock = (t) => {
    const tenths = Math.round(t * 10);
    return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
  };
  const vid = $('pickedVid');
  let startAt = 0; // 막대를 미는 동안에도 바로 바뀌는 시작점
  let grip = 0; // 3초 틀의 너비(px)
  const drawFilm = () => $('film').replaceChildren(...Array.from({ length: FILM }, (_, n) => {
    const url = trimming.clip.film[n];
    return url ? make('img', { src: url, alt: '' }) : make('span');
  }));
  const drawRange = () => {
    const end = startAt + Clip.SECONDS;
    $('trimText').textContent = `${clock(startAt)} ~ ${clock(end)}`;
    $('trimAt').setAttribute('aria-valuetext', `${clock(startAt)}부터 ${clock(end)}까지`);
  };
  const sizeGrip = () => {
    if (!trimming) return;
    // 긴 영상에서도 손가락으로 잡을 수 있는 크기는 지킨다
    grip = Math.max(44, ($('strip').clientWidth * Clip.SECONDS) / trimming.clip.duration);
    $('strip').style.setProperty('--grip', `${grip}px`);
  };
  addEventListener('resize', sizeGrip);
  const playRange = () => {
    if (!trimming) return;
    vid.currentTime = startAt;
    vid.play().catch(() => {});
  };
  // 고른 3초 안에서만 되풀이하고, 지금 어디를 재생하는지 선으로 보여준다
  const follow = () => {
    if (!trimming) return;
    const length = Math.min(Clip.SECONDS, trimming.clip.duration);
    if (!vid.seeking && !vid.paused && (vid.currentTime >= startAt + length || vid.currentTime < startAt - 0.3)) playRange();
    const room = $('strip').clientWidth - grip;
    const max = Number($('trimAt').max) || 1;
    const part = Math.min(1, Math.max(0, (vid.currentTime - startAt) / length));
    $('playhead').style.transform = `translateX(${(room * startAt) / max + part * grip}px)`;
    requestAnimationFrame(follow);
  };
  // host 안에 구간 고르기를 보여준다. 영상이 아니거나 host가 없으면 치운다
  const mountTrim = (host, photo) => {
    const running = Boolean(trimming);
    trimming = host && photo && photo.clip ? photo : null;
    $('trimmer').hidden = !trimming;
    if (!trimming) { vid.pause(); vid.removeAttribute('src'); vid.removeAttribute('poster'); vid.load(); $('film').replaceChildren(); return; }
    const { clip } = trimming;
    if ($('trimmer').parentElement !== host) {
      if (host === $('picked')) $('pickedImg').after($('trimmer')); else host.append($('trimmer'));
    }
    startAt = clip.start;
    $('trim').hidden = !isLong(clip);
    $('trimAll').hidden = isLong(clip);
    $('trimAt').max = Math.max(0, clip.duration - Clip.SECONDS).toFixed(1);
    $('trimAt').value = startAt;
    vid.poster = trimming.url;
    if (vid.src !== clip.url) vid.src = clip.url;
    drawFilm();
    drawRange();
    sizeGrip();
    playRange();
    if (!running) requestAnimationFrame(follow);
  };
  vid.onended = playRange;
  $('trimAt').oninput = () => {
    startAt = Number($('trimAt').value);
    vid.pause();
    vid.currentTime = startAt;
    drawRange();
  };
  $('trimAt').onchange = async () => {
    const p = trimming;
    if (!p) return;
    const { clip } = p;
    startAt = clip.start = Number($('trimAt').value);
    unpack(clip);
    const { turn } = clip;
    saved = false;
    playRange();
    try {
      const url = URL.createObjectURL((await Clip.still(clip.file, clip.start)).blob);
      const img = await loadImage(url);
      if (clip.turn !== turn) { URL.revokeObjectURL(url); return; }
      if (trimming === p) vid.poster = url;
      if ($('pickedImg').src === p.url) $('pickedImg').src = url;
      URL.revokeObjectURL(p.url);
      Object.assign(p, { url, img });
      if (['hub', 'design'].includes(view.name)) show(view);
    } catch (e) { /* 대표 장면만 그대로 두고, 움직이는 부분은 새로 고른 3초를 쓴다 */ }
  };
  // 갤러리에서는 창으로 연다
  let trimMonth = 0;
  const openTrim = (i) => {
    trimMonth = i;
    $('trimDlgTitle').textContent = `${i + 1}월에 쓸 3초`;
    trail.open($('trimDlg'));
    mountTrim($('trimHost'), state.months[i].photo);
  };
  $('trimDlg').addEventListener('close', () => { if ($('trimmer').parentElement === $('trimHost')) mountTrim(null); });

  // ---------- 월별 ----------
  const renderMonth = () => {
    const i = view.month;
    const m = state.months[i];
    $('progress').replaceChildren(...state.months.map((x, k) => make('i', { className: k === i ? 'now' : x.photo ? 'on' : '' })));
    $('monthTitle').textContent = `${i + 1}월`;
    $('monthCount').textContent = `${i + 1} / 12`;
    $('pickText').textContent = `${i + 1}월 사진·영상 고르기`;
    $('picked').hidden = !m.photo;
    $('removePhoto').textContent = m.photo && m.photo.clip ? '영상 제외' : '사진 제외';
    if (m.photo) $('pickedImg').src = m.photo.url; else $('pickedImg').removeAttribute('src');
    $('pickedImg').alt = `고른 ${i + 1}월 사진`;
    $('pickedImg').hidden = Boolean(m.photo && m.photo.clip);
    mountTrim($('picked'), m.photo);
    $('monthNote').textContent = m.photo ? Core.dateNote(m.photo.date, state.year, i, m.photo.clip ? '영상' : '사진') : '';
    renderPool(i);
    $('monthKwLabel').textContent = `${i + 1}월 키워드 (선택)`;
    $('monthKw').value = m.keyword;
    $('monthPrev').disabled = i === 0;
    $('monthNext').textContent = m.photo ? '다음 달' : '건너뛰기';
    $('monthNext').className = m.photo ? 'main' : '';
    $('monthNext').hidden = i === 11; // 12월 다음은 메인으로 돌아간다
    $('toHub').className = i === 11 ? 'main' : '';
  };
  $('monthKw').oninput = () => { state.months[view.month].keyword = $('monthKw').value; };
  $('monthPrev').onclick = () => back('month', { month: view.month - 1 });
  $('monthNext').onclick = () => {
    const i = view.month;
    go('month', { month: i + 1 });
  };
  $('toHub').onclick = () => back('hub');

  const loadImage = (url) => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error('image'));
    img.src = url;
  });
  const readDate = async (file) => {
    if (Clip.isVideo(file)) return (await Clip.readDate(file).catch(() => null)) || Core.parseNameDate(file.name);
    try {
      const t = await exifr.parse(file, { reviveValues: false });
      const d = t && (Core.parseExifDate(t.DateTimeOriginal) || Core.parseExifDate(t.CreateDate || t[0x9004]));
      if (d) return d;
    } catch (e) { /* 촬영 정보가 없는 파일 */ }
    return Core.parseNameDate(file.name);
  };
  const FULL = () => ({ x: 0.5, y: 0.5, zoom: 1 });
  // 영상은 시작 장면을 사진처럼 쓰고, 움직이는 3초는 clip에 따로 둔다
  const readVideo = async ({ file, date }) => {
    const { blob, duration } = await Clip.still(file, 0);
    const url = URL.createObjectURL(blob);
    const img = await loadImage(url);
    return { url, img, w: img.naturalWidth, h: img.naturalHeight, date, crop: FULL(), clip: { file, url: URL.createObjectURL(file), start: 0, duration, frames: null, film: [] } };
  };
  // 영상은 하나씩 차례로 푼다. 그동안 다른 달을 계속 고를 수 있다
  let line = Promise.resolve();
  const unpack = (clip) => {
    const turn = {};
    clip.turn = turn;
    clip.frames = null;
    clip.ready = line.then(async () => {
      const alive = () => clip.turn === turn;
      const list = alive() ? await Clip.frames(clip.file, clip.start, alive) : null;
      if (list && alive()) clip.frames = list;
    });
    line = clip.ready.catch(() => {});
  };
  const isLong = (clip) => clip.duration > Clip.SECONDS + 0.1;
  const FILM = 8;
  const loadFilm = (clip) => {
    line = line.then(() => Clip.film(clip.file, FILM, (blob, n) => {
      clip.film[n] = URL.createObjectURL(blob);
      if (trimming && trimming.clip === clip) drawFilm();
    }, () => clip.turn)).catch(() => {});
  };
  const release = (p) => {
    if (trimming === p) mountTrim(null); // 지우기 전에 화면에서 먼저 뗀다
    URL.revokeObjectURL(p.url);
    if (p.clip) { p.clip.turn = null; [p.clip.url, ...p.clip.film].forEach((u) => URL.revokeObjectURL(u)); }
  };
  const readPhoto = async (entry) => {
    const { file, date } = entry;
    if (Clip.isVideo(file)) return readVideo(entry);
    const src = URL.createObjectURL(file);
    try {
      const raw = await loadImage(src);
      const k = Math.min(1, MAX_SIDE / Math.max(raw.naturalWidth, raw.naturalHeight));
      const c = make('canvas', { width: Math.max(1, Math.round(raw.naturalWidth * k)), height: Math.max(1, Math.round(raw.naturalHeight * k)) });
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(raw, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
      if (!blob) throw new Error('blob');
      const url = URL.createObjectURL(blob);
      const p = { url, img: await loadImage(url), w: c.width, h: c.height, date, crop: FULL() };
      c.width = c.height = 0;
      return p;
    } finally { URL.revokeObjectURL(src); }
  };
  const drop = (i) => {
    const m = state.months[i];
    if (m.photo) release(m.photo);
    m.photo = null;
  };
  const note = (text) => { $(view.name === 'gallery' ? 'galleryNote' : 'monthNote').textContent = text; };
  const setBusy = (on) => { busy = on; document.body.classList.toggle('busy', on); };
  const placedIn = (entry) => state.months.findIndex((m) => m.photo && m.photo.poolId === entry.id);

  // 직접 뺀 달은 비워 두려는 뜻이므로, 자동으로 다시 채우지 않는다
  const exclude = (i) => { drop(i); state.months[i].cleared = true; };

  // 가져온 사진을 그 달의 대표로 넣는다. 열 수 없으면 false
  const insert = async (i, entry) => {
    const owner = state;
    try {
      const p = await readPhoto(entry);
      if (owner !== state) { release(p); return false; }
      drop(i);
      Object.assign(state.months[i], { photo: { ...p, poolId: entry.id }, cleared: false });
      if (p.clip) {
        p.clip.turn = {};
        if (isLong(p.clip)) loadFilm(p.clip);
        unpack(p.clip);
      }
      saved = false;
      return true;
    } catch (e) {
      entry.broken = true;
      return false;
    }
  };
  const place = async (i, entry) => {
    if (busy) return false;
    setBusy(true);
    try { return await insert(i, entry); } finally { setBusy(false); }
  };
  // 비어 있는 달마다 그 달에 찍은 가장 최근 사진을 넣고, 넣은 달 수를 돌려준다. 영상은 3초를 골라야 하므로 넣지 않는다
  const autofill = async () => {
    const owner = state;
    const jobs = state.months.flatMap((m, i) => {
      const list = m.photo || m.cleared ? [] : Core.takenIn(state.pool, state.year, i).filter((p) => !Clip.isVideo(p.file) && !p.broken && placedIn(p) < 0);
      return list.length ? [[i, list]] : [];
    });
    let done = 0;
    setBusy(true);
    try {
      for (const [n, [i, list]] of jobs.entries()) {
        if (view.name === 'gallery') note(`달마다 사진을 넣고 있어요. ${n + 1} / ${jobs.length}`);
        for (const entry of list) {
          const ok = await insert(i, entry);
          if (owner !== state) return 0;
          if (ok) { done++; break; }
        }
      }
    } finally { setBusy(false); }
    return done;
  };
  const CANNOT_OPEN = '이 브라우저에서 열 수 없는 파일이에요. 사진은 JPG, 영상은 MP4로 바꾸거나 다른 것을 골라 주세요.';

  // ---------- 사진 가져오기: 월별과 갤러리가 같은 방식으로 모은다 ----------
  const load = async (files) => {
    files = [...files];
    if (!files.length || busy) return;
    const owner = state;
    const at = view;
    setBusy(true);
    const keyOf = (f) => `${f.name}|${f.size}|${f.lastModified}`;
    const keys = new Set(state.pool.map((p) => p.key));
    const added = [];
    for (let n = 0; n < files.length; n++) {
      if (n % 5 === 0) note(`사진을 읽고 있어요. ${n + 1} / ${files.length}`);
      const key = keyOf(files[n]);
      if (keys.has(key)) continue;
      keys.add(key);
      added.push({ id: key, key, file: files[n], date: await readDate(files[n]), thumb: null });
    }
    setBusy(false);
    if (owner !== state) return;
    state.pool.push(...added);
    const auto = at.name === 'gallery' ? await autofill() : 0;
    if (owner !== state) return;
    if (view !== at) { show(view); return; }
    // 월별에서 딱 한 장을 골랐으면 그 달에 넣으려는 뜻이다
    if (view.name === 'month' && files.length === 1) {
      const entry = state.pool.find((p) => p.key === keyOf(files[0]));
      const ok = await place(view.month, entry);
      if (owner !== state) return;
      if (!ok) state.pool = state.pool.filter((p) => p !== entry);
      if (view !== at) { show(view); return; }
      renderMonth();
      scrollTo(0, 0);
      if (!ok) note(CANNOT_OPEN);
      return;
    }
    show(view);
    const other = added.filter((p) => p.date && p.date.year !== state.year).length;
    const elsewhere = view.name === 'month' && added.some((p) => p.date && p.date.year === state.year && p.date.month !== view.month);
    note([
      added.length ? (added.some((p) => Clip.isVideo(p.file)) ? `사진과 영상 ${added.length}개를 가져왔어요.` : `사진 ${added.length}장을 가져왔어요.`) : '이미 가져온 사진이에요.',
      elsewhere ? '다른 달 사진은 그 달에서 볼 수 있어요.' : '',
      auto ? `${auto}개월에 가장 최근 사진을 넣었어요. 다른 사진을 누르면 바뀌어요.` : '',
      other ? `${state.year}년에 찍지 않은 ${other}장은 보이지 않아요.` : '',
    ].filter(Boolean).join(' '));
  };
  const pick = () => { $('files').value = ''; $('files').click(); };
  for (const id of ['pick', 'loadMore', 'galleryLoad']) $(id).onclick = pick;
  $('files').onchange = (e) => load(e.target.files);
  $('removePhoto').onclick = () => { exclude(view.month); renderMonth(); };
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); if (['month', 'gallery'].includes(view.name)) load(e.dataTransfer.files); });

  // ---------- 가져온 사진을 작은 그림으로 보여주기 ----------
  const makeThumb = async (entry) => {
    if (Clip.isVideo(entry.file)) {
      try { entry.thumb = URL.createObjectURL((await Clip.still(entry.file, 0, 260)).blob); } catch (e) { entry.broken = true; }
      return;
    }
    const src = URL.createObjectURL(entry.file);
    try {
      const raw = await loadImage(src);
      const k = Math.min(1, 260 / Math.min(raw.naturalWidth, raw.naturalHeight));
      const c = make('canvas', { width: Math.max(1, Math.round(raw.naturalWidth * k)), height: Math.max(1, Math.round(raw.naturalHeight * k)) });
      c.getContext('2d').drawImage(raw, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
      c.width = c.height = 0;
      entry.thumb = URL.createObjectURL(blob);
    } catch (e) { entry.broken = true; } finally { URL.revokeObjectURL(src); }
  };
  let tiles = [];
  let queue = [];
  let working = false;
  // 큰 사진을 한꺼번에 펼치지 않도록, 화면에 보이는 것부터 한 장씩 만든다
  const work = async () => {
    if (working) return;
    working = true;
    while (queue.length) {
      const t = queue.shift();
      if (!t.entry.thumb && !t.entry.broken) await makeThumb(t.entry);
      t.update();
    }
    working = false;
  };
  const seen = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      queue.push(tiles.find((t) => t.btn === e.target));
    }
    queue = queue.filter(Boolean);
    work();
  }, { rootMargin: '300px' });
  const clearTiles = () => { seen.disconnect(); tiles = []; queue = []; };
  // month: 이 칸이 속한 달. 날짜를 모르는 사진은 갤러리에서 null
  const addTile = (entry, month, name, onPick) => {
    const btn = make('button', { type: 'button' });
    const update = () => {
      const at = placedIn(entry);
      const on = month === null ? at >= 0 : at === month;
      btn.replaceChildren();
      if (entry.thumb) btn.append(make('img', { src: entry.thumb, alt: '' }));
      else if (entry.broken) { btn.textContent = '열 수 없음'; btn.disabled = true; }
      if (Clip.isVideo(entry.file) && !entry.broken) btn.append(make('em', { textContent: '영상' }));
      if (at >= 0 && at !== month) btn.append(make('span', { textContent: `${at + 1}월` }));
      btn.setAttribute('aria-pressed', on);
      btn.setAttribute('aria-label', name);
    };
    btn.onclick = () => onPick(entry);
    update();
    tiles.push({ btn, entry, update });
    seen.observe(btn);
    return btn;
  };
  const undatedOnes = () => state.pool.filter((p) => !p.date);

  const renderPool = (i) => {
    clearTiles();
    const has = Boolean(state.months[i].photo);
    const mine = Core.takenIn(state.pool, state.year, i);
    const undated = undatedOnes();
    const choose = async (entry) => {
      if (placedIn(entry) === i) { exclude(i); renderMonth(); return; }
      const ok = await place(i, entry);
      if (view.name !== 'month' || view.month !== i) return;
      renderMonth();
      scrollTo(0, 0);
      if (!ok) note(CANNOT_OPEN);
    };
    $('monthBody').className = !has && mine.length ? 'choosing' : '';
    $('pickBox').hidden = has || mine.length > 0;
    $('pickHint').textContent = state.pool.length
      ? `가져온 사진 중 ${i + 1}월에 찍은 사진은 없어요.`
      : '여러 장을 한 번에 골라도 돼요. 다른 달 사진은 그 달에서 볼 수 있어요. 영상은 3초를 골라 써요.';
    $('pool').hidden = !state.pool.length;
    $('poolTitle').hidden = !mine.length;
    $('poolTitle').textContent = `${i + 1}월에 찍은 사진 ${mine.length}장`;
    $('poolGrid').replaceChildren(...mine.map((p, n) => addTile(p, i, `${i + 1}월 사진 ${n + 1}`, choose)));
    $('undated').hidden = !undated.length;
    $('undatedTitle').textContent = `날짜를 알 수 없는 사진 ${undated.length}장`;
    $('undatedGrid').replaceChildren(...undated.map((p, n) => addTile(p, i, `날짜를 알 수 없는 사진 ${n + 1}`, choose)));
    $('loadMore').hidden = !has && !mine.length;
  };

  // ---------- 갤러리: 가져온 사진을 달별로 모아 보고 고르기 ----------
  const renderGallery = () => {
    clearTiles();
    const refresh = () => {
      tiles.forEach((t) => t.update());
      state.months.forEach((m, i) => { const el = $(`pickedIn${i}`); if (el) el.textContent = !m.photo ? '한 장을 골라 주세요' : m.photo.clip && isLong(m.photo.clip) ? '누르면 구간을 바꿀 수 있어요' : '골랐어요'; });
    };
    const choose = async (entry, i) => {
      const at = placedIn(entry);
      const range = () => { const p = state.months[i].photo; return p && p.clip && isLong(p.clip); };
      if (at === i && range()) { openTrim(i); return; }
      if (at === i) { exclude(i); note(''); refresh(); return; }
      const ok = await place(i, entry);
      if (view.name !== 'gallery') return;
      note(ok ? '' : CANNOT_OPEN);
      refresh();
      if (ok && range()) openTrim(i);
    };
    $('trimRemove').onclick = () => { $('trimDlg').close(); exclude(trimMonth); refresh(); };
    const askMonth = (entry) => {
      const at = placedIn(entry);
      if (at >= 0) { choose(entry, at); return; }
      $('monthPick').replaceChildren(...state.months.map((m, i) => {
        const btn = make('button', { type: 'button', textContent: `${i + 1}월`, className: m.photo ? 'has' : '' });
        btn.onclick = () => { $('monthDlg').close(); choose(entry, i); };
        return btn;
      }));
      trail.open($('monthDlg'));
    };
    const groups = state.months.map((_, i) => Core.takenIn(state.pool, state.year, i));
    const undated = undatedOnes();
    const list = groups.flatMap((g, i) => (g.length ? [make('section', {},
      make('div', { className: 'ghead' }, make('h2', { textContent: `${i + 1}월` }), make('span', { id: `pickedIn${i}` })),
      make('div', { className: 'pool' }, ...g.map((p, n) => addTile(p, i, `${i + 1}월 사진 ${n + 1}`, (e) => choose(e, i)))))] : []));
    const none = groups.flatMap((g, i) => (g.length ? [] : [`${i + 1}월`]));
    if (undated.length) {
      list.push(make('section', {},
        make('div', { className: 'ghead' }, make('h2', { textContent: '날짜 모름' }), make('span', { textContent: '누르면 넣을 달을 고를 수 있어요' })),
        make('div', { className: 'pool' }, ...undated.map((p, n) => addTile(p, null, `날짜를 알 수 없는 사진 ${n + 1}`, askMonth)))));
    }
    if (state.pool.length && none.length) list.push(make('p', { className: 'fine', textContent: `가져온 사진이 없는 달: ${none.join(', ')}` }));
    $('galleryList').replaceChildren(...list);
    $('galleryLoad').textContent = state.pool.length ? '사진 추가하기' : '사진 가져오기';
    $('galleryLoad').className = state.pool.length ? '' : 'main';
    note('');
    refresh();
  };
  $('galleryBack').onclick = () => back('hub');

  $('toDesign').onclick = () => go('design');

  // ---------- 프레임 고르기 ----------
  const repaint = () => {
    cells = paint($('canvas'), filled(), state.show);
    $('canvas').setAttribute('aria-label', `${state.year}년 콜라주 미리보기, 사진 ${filled().length}장`);
  };
  const openTab = Tabs($('tabs'), document.querySelectorAll('#design [data-tab]'), () => { $('side').scrollTop = 0; });
  const colorNow = () => state.color || Draw.DEFAULT[state.style];
  const markColor = () => {
    const known = Draw.COLORS.find(([, hex]) => hex === colorNow());
    document.querySelectorAll('#colors button').forEach((b) => b.setAttribute('aria-pressed', b.value === colorNow()));
    $('colorName').textContent = known ? known[0] : '직접 고름';
    $('customColor').classList.toggle('on', !known);
    $('color').value = colorNow();
  };
  let painting = 0;
  const repaintSoon = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(() => { if (view.name === 'design') repaint(); });
  };
  const setColor = (hex) => { state.color = hex; markColor(); repaintSoon(); };
  // 이미지에 나오는 글자만 고를 수 있게 한다
  const drawType = Type.panel($('type'), () => ({
    type: state.type, fallback: 'pretendard',
    parts: [['year', '연도', true], ['keyword', '한 해 키워드', false], ['phrase', '한 해 문구', false], ['months', '월별 글자', true]]
      .filter(([k]) => k === 'year' || k === 'months' || (state.show[k] && state[k].trim())),
  }), repaintSoon);
  $('customColor').before(...Draw.COLORS.map(([name, hex]) => {
    const btn = make('button', { type: 'button', value: hex, title: name });
    btn.style.background = hex;
    btn.setAttribute('aria-label', name);
    btn.onclick = () => setColor(hex);
    return btn;
  }));
  $('color').oninput = (e) => setColor(e.target.value.toLowerCase());

  // 배치를 작은 그림으로 보여준다
  const drawPlans = () => {
    const n = filled().length;
    const list = Core.PLANS[n];
    $('planBox').hidden = list.length < 2;
    const H = state.ratio === '9:16' ? 96 : 68;
    $('plans').replaceChildren(...list.map((plan, k) => {
      const pic = make('span', { className: 'mini' });
      pic.style.height = `${H}px`;
      const head = plan.year ? 3 : 13;
      if (!plan.year) pic.append(make('b', { textContent: state.year }));
      Core.layout(plan, { x: 3, y: head, w: 48, h: H - head - 3 }, 2).forEach((c, i) => {
        const cell = plan.year && !i ? make('b', { textContent: state.year, className: 'in' }) : make('i');
        Object.assign(cell.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px`, fontSize: `${Math.min(8, c.w * 0.36)}px` });
        pic.append(cell);
      });
      const btn = make('button', { type: 'button' }, pic, plan.name);
      btn.setAttribute('aria-pressed', (state.plans[n] || 0) === k);
      btn.onclick = () => {
        state.plans[n] = k;
        [...$('plans').children].forEach((b, j) => b.setAttribute('aria-pressed', j === k));
        repaint();
      };
      return btn;
    }));
  };
  const clips = () => filled().filter((i) => state.months[i].photo.clip);
  const renderDesign = () => {
    drawPlans();
    $('clipHint').hidden = !clips().length;
    markColor();
    for (const name of ['style', 'ratio']) document.querySelector(`input[name=${name}][value="${state[name]}"]`).checked = true;
    const words = {
      keyword: state.keyword.trim(), phrase: state.phrase.trim(),
      months: filled().map((i) => state.months[i].keyword.trim()).filter(Boolean).join(', '),
    };
    for (const k of Object.keys(words)) {
      $(`${k}Val`).textContent = words[k] || '아직 없어요. 켜면 입력할 수 있어요';
      $(`${k}Edit`).hidden = !words[k];
      $(`${k}On`).checked = Boolean(words[k]) && state.show[k];
    }
    drawType();
    repaint();
    $('thumbs').replaceChildren(...filled().map((i) => {
      const btn = make('button', { type: 'button' }, make('img', { src: state.months[i].photo.url, alt: '' }), make('span', { textContent: `${i + 1}월` }));
      btn.setAttribute('aria-label', `${i + 1}월 사진 위치 조정`);
      btn.onclick = () => openCrop(i);
      return btn;
    }));
  };
  for (const name of ['style', 'ratio']) {
    document.querySelectorAll(`input[name=${name}]`).forEach((r) => { r.onchange = () => { state[name] = r.value; markColor(); drawPlans(); repaint(); }; });
  }
  // 켰는데 적어 둔 내용이 없으면 입력 화면으로 보낸다. 적고 돌아오면 켜져 있고, 비워 두면 꺼져 있다
  const hasWords = (k) => (k === 'months' ? filled().some((i) => state.months[i].keyword.trim()) : Boolean(state[k].trim()));
  const editWords = (k) => {
    if (k === 'months') { go('words'); $('wordList').querySelector('input').focus(); } else { go('year', { back: 'design' }); $(k).focus(); }
  };
  for (const k of ['keyword', 'phrase', 'months']) {
    $(`${k}Edit`).onclick = () => editWords(k);
    $(`${k}On`).onchange = (e) => {
      state.show[k] = e.target.checked;
      drawType();
      if (!e.target.checked || hasWords(k)) { repaint(); return; }
      editWords(k);
    };
  }
  $('designBack').onclick = () => back('hub');
  $('toDone').onclick = () => go('done');

  // ---------- 월별 키워드 한 번에 적기 ----------
  const renderWords = () => {
    $('wordList').replaceChildren(...filled().map((i) => {
      const m = state.months[i];
      const input = make('input', { type: 'text', maxLength: 8, value: m.keyword, placeholder: '키워드', autocomplete: 'off', enterKeyHint: 'next' });
      input.setAttribute('aria-label', `${i + 1}월 키워드`);
      input.oninput = () => { m.keyword = input.value; };
      input.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        const next = input.parentElement.nextElementSibling;
        if (next) next.querySelector('input').focus(); else input.blur();
      };
      return make('label', { className: 'word' }, make('img', { src: m.photo.url, alt: '' }), make('b', { textContent: `${i + 1}월` }), input);
    }));
  };
  $('wordsBack').onclick = () => back('design');
  $('wordsDone').onclick = () => back('design');

  // ---------- 사진 위치 ----------
  let editing = null;
  const paintCrop = () => {
    const { p, cell } = editing;
    const c = $('cropCanvas');
    const k = 720 / Math.max(cell.w, cell.h);
    c.width = Math.round(cell.w * k); c.height = Math.round(cell.h * k);
    Draw.drawPhoto(c.getContext('2d'), p, 0, 0, c.width, c.height);
  };
  const openCrop = (i) => {
    editing = { p: state.months[i].photo, cell: cells.find((c) => c.month === i) };
    $('cropTitle').textContent = `${i + 1}월 사진 위치`;
    $('zoom').value = editing.p.crop.zoom;
    paintCrop();
    trail.open($('cropDlg'));
  };
  const shift = (dx, dy) => {
    const { p } = editing;
    const c = $('cropCanvas');
    const r = Core.cropRect(p.w, p.h, c.width, c.height, p.crop);
    const clamp = (v) => Math.min(1, Math.max(0, v));
    if (p.w - r.sw > 0.5) p.crop.x = clamp(p.crop.x - dx / r.scale / (p.w - r.sw));
    if (p.h - r.sh > 0.5) p.crop.y = clamp(p.crop.y - dy / r.scale / (p.h - r.sh));
    paintCrop();
  };
  let drag = null;
  $('cropCanvas').addEventListener('pointerdown', (e) => { if (!drag) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.target.setPointerCapture(e.pointerId); } });
  $('cropCanvas').addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const k = e.target.width / e.target.getBoundingClientRect().width;
    shift((e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  for (const t of ['pointerup', 'pointercancel']) $('cropCanvas').addEventListener(t, () => { drag = null; });
  $('cropCanvas').addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (d) { e.preventDefault(); shift(...d); }
  });
  $('zoom').oninput = () => { editing.p.crop.zoom = Number($('zoom').value); paintCrop(); };
  $('cropReset').onclick = () => { editing.p.crop = FULL(); $('zoom').value = 1; paintCrop(); };
  $('cropDlg').addEventListener('close', () => { drag = null; if (view.name === 'design') repaint(); });
  $('canvas').onclick = (e) => { const c = cellAt($('canvas'), e); if (c) openCrop(c.month); };

  // ---------- 완성 ----------
  let result = null;
  // 아이폰은 내려받으면 파일 앱에 들어가므로, 사진 앱에 넣을 수 있는 공유 창을 연다. 아이패드는 Mac으로 표시된다
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let still = null;
  let viaShare = false;
  const pack = (blob, ext) => {
    const name = `올해정산-${state.year}.${ext}`;
    return { blob, name, url: URL.createObjectURL(blob), file: new File([blob], name, { type: blob.type }) };
  };
  const canShare = (r) => Boolean(navigator.canShare && navigator.canShare({ files: [r.file] }));
  const making = (text) => { $('saveHint').textContent = text; };

  // 달마다 풀어 둔 3초를 한 장면씩 콜라주로 그려 영상으로 묶는다
  const makeVideo = async (alive) => {
    const list = clips().map((i) => [i, state.months[i].photo.clip]);
    for (let n = 0; n < list.length; n++) {
      const clip = list[n][1];
      making(`영상을 준비하고 있어요. ${n + 1} / ${list.length}`);
      if (!clip.frames) await clip.ready.catch(() => {});
      if (!clip.frames && alive()) { unpack(clip); await clip.ready; }
      if (!alive()) return null;
      if (!clip.frames) throw new Error('frames');
    }
    const c = make('canvas');
    const months = filled();
    const draw = async (n) => {
      const moving = {};
      await Promise.all(list.map(async ([i, clip]) => {
        const img = await createImageBitmap(clip.frames[n]);
        moving[i] = { img, w: img.width, h: img.height };
      }));
      paint(c, months, state.show, moving);
      Object.values(moving).forEach((m) => m.img.close());
    };
    return Clip.encode(c, draw, alive, (k) => making(`움직이는 콜라주를 만들고 있어요. ${Math.round(k * 100)}%`));
  };

  const renderDone = async () => {
    if (kept) { if (result !== still) $('resultVid').play().catch(() => {}); return; } // 저장하고 되돌아왔으면 다시 만들지 않는다
    const mine = view;
    const alive = () => view === mine;
    const old = new Set([result, still].filter(Boolean));
    result = still = null;
    $('resultImg').removeAttribute('src');
    $('resultImg').hidden = false;
    $('resultVid').hidden = true;
    $('resultVid').removeAttribute('src');
    $('resultVid').load(); // 재생하던 영상을 놓은 다음에 지운다
    old.forEach((r) => URL.revokeObjectURL(r.url));
    $('doneTitle').textContent = `${state.year}년도 정산`;
    $('saveMsg').textContent = '';
    $('download').disabled = true;
    $('download').textContent = clips().length ? '영상 저장' : '이미지 저장';
    $('share').hidden = $('stillSave').hidden = true;
    making('');
    const c = make('canvas');
    paint(c, filled(), state.show);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95));
    if (!alive()) return;
    if (!blob) { $('saveMsg').textContent = '이미지를 만들지 못했어요. 이전으로 돌아갔다가 다시 와 주세요.'; return; }
    result = still = pack(blob, 'jpg');
    $('resultImg').src = still.url;
    if (clips().length) {
      $('doneTitle').textContent = '만들고 있어요';
      try {
        const video = await makeVideo(alive);
        if (!video || !alive()) return;
        result = pack(video, 'mp4');
        $('resultVid').src = result.url;
        $('resultVid').hidden = false;
        $('resultImg').hidden = true;
        $('resultVid').play().catch(() => {});
      } catch (e) {
        if (!alive()) return;
        $('saveMsg').textContent = '이 브라우저에서는 움직이는 콜라주를 만들지 못했어요. 이미지로는 저장할 수 있어요.';
      }
    }
    const moving = result !== still;
    $('doneTitle').textContent = `${state.year}년도 정산`;
    $('download').disabled = false;
    $('stillSave').hidden = !moving;
    viaShare = isApple && canShare(result);
    $('share').hidden = !canShare(result) || viaShare;
    const what = moving ? '영상' : '이미지';
    $('download').textContent = `${what} 저장`;
    if (viaShare) making(`열리는 창에서 '${moving ? '비디오' : '이미지'} 저장'을 누르면 사진 앱에 들어가요.`);
    else making(moving ? '3초 영상으로 저장돼요.' : '사진 앱(갤러리)에 바로 넣으려면 이미지를 길게 눌러 저장하세요.');
  };
  // 저장이 끝나면 마무리 화면으로 간다
  const finished = (text) => { kept = true; $('savedNote').textContent = text; if (view.name === 'done') go('saved'); };
  $('savedBack').onclick = () => back('done');
  const download = async (r) => {
    saved = true;
    if (window.saveImage) { $('saveMsg').textContent = await window.saveImage(r); return; }
    const a = make('a', { href: r.url, download: r.name });
    document.body.append(a); a.click(); a.remove();
    finished(r === still ? '저장을 시작했어요. 저장되지 않았으면 이전으로 돌아가 이미지를 길게 눌러 저장하세요.' : '저장을 시작했어요.');
  };
  // 공유 창을 닫기만 했으면 그대로 두고, 열 수 없으면 fallback을 한다
  const share = async (r, fallback) => {
    $('saveMsg').textContent = '';
    try { await navigator.share({ files: [r.file] }); saved = true; finished(''); } catch (e) {
      if (e.name !== 'AbortError') await fallback(r);
    }
  };
  const save = (r) => (isApple && canShare(r) ? share(r, download) : download(r));
  $('download').onclick = () => save(result);
  $('stillSave').onclick = () => save(still);
  $('share').onclick = () => share(result, () => { $('saveMsg').textContent = '공유할 수 없어요. 저장한 뒤 갤러리에서 공유해 주세요.'; });
  $('doneBack').onclick = () => back('design');

  // ---------- 공통 ----------
  // 글자를 적다가 빈 곳을 누르면 키보드를 내린다. 화면을 밀어 움직일 때는 그대로 둔다
  let press = null;
  addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', (e) => {
    const on = document.activeElement;
    if (!press || !on || !on.matches('input[type=text], textarea')) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) return;
    if (!e.target.closest('button, a, input, textarea, select, label, summary, dialog')) on.blur();
  });

  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('reset').onclick = () => trail.open($('resetDlg'));
  $('resetYes').onclick = () => {
    openTab('프레임');
    state.months.forEach((_, i) => drop(i));
    state.pool.forEach((p) => p.thumb && URL.revokeObjectURL(p.thumb));
    state = newState(); saved = false; cells = [];
    back('start');
  };
  // 아무것도 보관하지 않으므로, 저장 전에 닫으려 하면 한 번 묻는다
  addEventListener('beforeunload', (e) => {
    const touched = filled().length || state.pool.length || state.keyword || state.phrase;
    if (touched && !saved) { e.preventDefault(); e.returnValue = ''; }
  });
  Type.load('pretendard').catch(() => {}).then(() => { if (['hub', 'design'].includes(view.name)) show(view); });
  show(view);
})();
