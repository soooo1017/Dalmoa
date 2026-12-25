(function () {
  const $ = (id) => document.getElementById(id);
  const MAX_SIDE = 1920; // 큰 원본은 메모리를 아끼려고 줄여서 보관한다
  const VIEWS = ['start', 'hub', 'year', 'month', 'overview', 'design', 'done'];
  const newState = () => ({
    year: Core.defaultYear(new Date()), keyword: '', phrase: '', style: 'full', ratio: '9:16',
    show: { keyword: true, phrase: true, months: true }, // 입력했어도 이미지에서 뺄 수 있다
    pool: [], // 한 번에 불러온 사진. { id, key, file, date, thumb }
    months: Array.from({ length: 12 }, () => ({ photo: null, keyword: '', skipped: false })),
  });
  let state = newState();
  // back: 고친 뒤 돌아갈 화면. 'overview'면 한 달만 고치고 바로 돌아간다
  let view = { name: 'start', month: 0, back: 'hub' };
  let cells = [];
  let saved = false;
  let busy = false;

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
    for (const v of VIEWS) $(v).hidden = v !== view.name;
    $('reset').hidden = view.name === 'start';
    document.body.dataset.view = view.name;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    ({ hub: renderHub, year: renderYear, month: renderMonth, overview: renderOverview, design: renderDesign, done: renderDone }[view.name] || (() => {}))();
    scrollTo(0, 0);
  };
  const go = (name, opt = {}) => {
    const next = { month: 0, back: 'hub', ...opt, name };
    history.pushState(next, '');
    show(next);
  };
  addEventListener('popstate', (e) => {
    const s = e.state;
    const needsPhoto = s && ['overview', 'design', 'done'].includes(s.name);
    show(!s || !VIEWS.includes(s.name) || (needsPhoto && !filled().length) ? { name: 'start', month: 0, back: 'hub' } : s);
  });
  history.replaceState({ name: 'start', month: 0, back: 'hub' }, '');

  // ---------- 콜라주 그리기 ----------
  const item = (i) => {
    const { photo: p, keyword } = state.months[i];
    return { month: i, img: p && p.img, w: p && p.w, h: p && p.h, crop: p && p.crop, keyword: keyword.trim() };
  };
  const paint = (canvas, months, show) => Draw.render(canvas, {
    year: state.year, style: state.style, ratio: state.ratio,
    keyword: show.keyword ? state.keyword.trim() : '', phrase: show.phrase ? state.phrase.trim() : '',
    items: months.map((i) => (show.months ? item(i) : { ...item(i), keyword: '' })),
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
  const nextMonth = () => {
    const i = state.months.findIndex((m) => !m.photo && !m.skipped);
    return i < 0 ? 0 : i;
  };
  const renderHub = () => {
    const n = filled().length;
    $('yearState').textContent = state.keyword.trim() || state.phrase.trim() || '키워드와 문구';
    $('monthState').textContent = n ? `${n}개월 고름` : '사진과 키워드';
    $('toOverview').disabled = !n;
    // 건너뛴 달은 빼고, 아직 고르지 않은 달은 빈 칸으로 보여준다
    const list = state.months.flatMap((m, i) => (m.photo || !m.skipped ? [i] : []));
    cells = paint($('hubCanvas'), list, { keyword: true, phrase: true, months: true });
    $('hubCanvas').setAttribute('aria-label', `${state.year}년 미리보기, 사진 ${n}장`);
  };
  $('toYear').onclick = () => go('year');
  $('toMonth').onclick = () => go('month', { month: nextMonth() });
  $('toOverview').onclick = () => go('overview');
  $('hubCanvas').onclick = (e) => { const c = cellAt($('hubCanvas'), e); if (c) go('month', { month: c.month }); };

  // ---------- 전체 ----------
  for (let y = new Date().getFullYear(); y >= 2000; y--) $('yearSel').append(make('option', { value: y, textContent: `${y}년` }));
  const renderYear = () => {
    $('yearSel').value = state.year;
    $('keyword').value = state.keyword;
    $('phrase').value = state.phrase;
  };
  $('yearSel').onchange = () => { state.year = Number($('yearSel').value); };
  $('keyword').oninput = () => { state.keyword = $('keyword').value; };
  $('phrase').oninput = () => { state.phrase = $('phrase').value.replace(/\n/g, ' '); };
  $('yearDone').onclick = () => go(view.back);
  $('yearBack').onclick = () => go(view.back);

  // ---------- 월별 ----------
  const renderMonth = () => {
    const i = view.month;
    const m = state.months[i];
    const fromOverview = view.back === 'overview';
    $('progress').replaceChildren(...state.months.map((x, k) => make('i', { className: k === i ? 'now' : x.photo ? 'on' : '' })));
    $('monthTitle').textContent = `${i + 1}월`;
    $('monthCount').textContent = `${i + 1} / 12`;
    $('pickText').textContent = `${i + 1}월 사진 고르기`;
    $('picked').hidden = !m.photo;
    if (m.photo) $('pickedImg').src = m.photo.url; else $('pickedImg').removeAttribute('src');
    $('pickedImg').alt = `고른 ${i + 1}월 사진`;
    $('monthNote').textContent = m.photo ? Core.dateNote(m.photo.date, state.year, i) : '';
    renderPool(i);
    $('monthKwLabel').textContent = `${i + 1}월 키워드 (선택)`;
    $('monthKw').value = m.keyword;
    $('monthPrev').disabled = i === 0;
    $('toHub').textContent = fromOverview ? '한눈에 보기' : '메인으로';
    $('monthNext').textContent = i === 11 && !fromOverview ? '한눈에 보기' : m.photo || i === 11 ? '다음 달' : '건너뛰기';
    $('monthNext').className = m.photo ? 'main' : '';
    $('monthNext').disabled = i === 11 && (fromOverview || !filled().length);
  };
  $('monthKw').oninput = () => { state.months[view.month].keyword = $('monthKw').value; };
  $('monthPrev').onclick = () => go('month', { month: view.month - 1, back: view.back });
  $('monthNext').onclick = () => {
    const i = view.month;
    state.months[i].skipped = !state.months[i].photo;
    if (i < 11) go('month', { month: i + 1, back: view.back });
    else go('overview');
  };
  $('toHub').onclick = () => go(filled().length ? view.back : 'hub');

  const loadImage = (url) => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error('image'));
    img.src = url;
  });
  const readDate = async (file) => {
    try {
      const t = await exifr.parse(file, { reviveValues: false });
      const d = t && (Core.parseExifDate(t.DateTimeOriginal) || Core.parseExifDate(t.CreateDate || t[0x9004]));
      if (d) return d;
    } catch (e) { /* 촬영 정보가 없는 파일 */ }
    return Core.parseNameDate(file.name);
  };
  const readPhoto = async (file) => {
    const date = await readDate(file);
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
      const p = { url, img: await loadImage(url), w: c.width, h: c.height, date, crop: { x: 0.5, y: 0.5, zoom: 1 } };
      c.width = c.height = 0;
      return p;
    } finally { URL.revokeObjectURL(src); }
  };
  const drop = (i) => {
    const m = state.months[i];
    if (m.photo) URL.revokeObjectURL(m.photo.url);
    m.photo = null;
  };
  const importTo = async (i, file, poolId = null) => {
    if (!file || busy) return;
    const owner = state;
    busy = true;
    document.body.classList.add('busy');
    $('monthNote').textContent = '사진을 읽고 있어요.';
    let failed = false;
    try {
      const p = await readPhoto(file);
      if (owner !== state) { URL.revokeObjectURL(p.url); return; }
      drop(i);
      Object.assign(state.months[i], { photo: { ...p, poolId }, skipped: false });
      saved = false;
    } catch (e) { failed = true; } finally {
      busy = false;
      document.body.classList.remove('busy');
    }
    if (view.name === 'month') { renderMonth(); scrollTo(0, 0); } else show(view);
    if (failed && view.name === 'month') $('monthNote').textContent = '이 브라우저에서 열 수 없는 사진이에요. JPG로 바꾸거나 다른 사진을 골라 주세요.';
  };
  const pick = () => { $('file').value = ''; $('file').click(); };
  $('pick').onclick = pick;
  $('change').onclick = pick;
  $('fromGallery').onclick = pick;
  $('removePhoto').onclick = () => { drop(view.month); renderMonth(); };
  $('file').onchange = (e) => importTo(view.month, e.target.files[0]);
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); if (view.name === 'month') importTo(view.month, e.dataTransfer.files[0]); });

  // ---------- 여러 장 불러와서 그 달 사진만 보기 ----------
  const makeThumb = async (entry) => {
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
  const poolButton = (entry, i, n) => {
    const btn = make('button', { type: 'button' });
    btn.setAttribute('aria-label', `불러온 사진 ${n + 1}`);
    btn.setAttribute('aria-pressed', state.months[i].photo?.poolId === entry.id);
    btn.onclick = () => importTo(i, entry.file, entry.id);
    const fill = () => {
      if (entry.thumb) btn.replaceChildren(make('img', { src: entry.thumb, alt: '' }));
      else if (entry.broken) { btn.textContent = '열 수 없음'; btn.disabled = true; }
    };
    fill();
    return { btn, entry, fill };
  };
  let thumbRun = 0;
  // 큰 사진을 한꺼번에 펼치지 않도록, 보이는 것만 한 장씩 작은 그림으로 만든다
  const fillThumbs = async (tiles) => {
    const run = ++thumbRun;
    for (const t of tiles) {
      if (run !== thumbRun) return;
      if (!t.entry.thumb && !t.entry.broken) { await makeThumb(t.entry); }
      t.fill();
    }
  };
  const renderPool = (i) => {
    const has = Boolean(state.months[i].photo);
    const loaded = state.pool.length > 0;
    const mine = Core.takenIn(state.pool, state.year, i);
    const undated = state.pool.filter((p) => !p.date);
    $('monthBody').className = has ? 'has' : loaded ? 'choosing' : '';
    $('pickBox').hidden = has || loaded;
    $('pool').hidden = !loaded;
    if (!loaded) { thumbRun++; return; }
    $('poolTitle').textContent = mine.length ? `${i + 1}월에 찍은 사진 ${mine.length}장` : `불러온 사진 중 ${i + 1}월 사진이 없어요`;
    const tiles = mine.map((p, n) => poolButton(p, i, n));
    $('poolGrid').replaceChildren(...tiles.map((t) => t.btn));
    $('undated').hidden = !undated.length;
    $('undatedTitle').textContent = `날짜를 알 수 없는 사진 ${undated.length}장`;
    const extra = undated.map((p, n) => poolButton(p, i, n));
    $('undatedGrid').replaceChildren(...extra.map((t) => t.btn));
    const run = () => fillThumbs($('undated').open ? [...tiles, ...extra] : tiles);
    $('undated').ontoggle = run;
    run();
  };
  const loadPool = async (files) => {
    files = [...files];
    if (!files.length || busy) return;
    const owner = state;
    busy = true;
    document.body.classList.add('busy');
    const keys = new Set(state.pool.map((p) => p.key));
    const added = [];
    for (let n = 0; n < files.length; n++) {
      const f = files[n];
      if (n % 5 === 0) $('monthNote').textContent = `촬영일을 읽고 있어요. ${n + 1} / ${files.length}`;
      const key = `${f.name}|${f.size}|${f.lastModified}`;
      if (keys.has(key)) continue;
      keys.add(key);
      added.push({ id: key, key, file: f, date: await readDate(f), thumb: null });
    }
    busy = false;
    document.body.classList.remove('busy');
    if (owner !== state) return;
    state.pool.push(...added);
    if (view.name !== 'month') { show(view); return; }
    renderMonth();
    const other = added.filter((p) => p.date && p.date.year !== state.year).length;
    $('monthNote').textContent = `사진 ${added.length}장을 불러왔어요.${other ? ` ${state.year}년에 찍지 않은 ${other}장은 보이지 않아요.` : ''}`;
  };
  const pickMany = () => { $('files').value = ''; $('files').click(); };
  $('load').onclick = pickMany;
  $('loadMore').onclick = pickMany;
  $('files').onchange = (e) => loadPool(e.target.files);

  // ---------- 한눈에 보기 ----------
  const renderOverview = () => {
    $('count').textContent = `${filled().length}개월을 골랐어요. 누르면 다시 고칠 수 있어요.`;
    $('sumTitle').textContent = [`${state.year}년`, state.keyword.trim()].filter(Boolean).join(', ');
    $('sumPhrase').textContent = state.phrase.trim() || '한 해 문구 없음';
    $('grid').replaceChildren(...state.months.map((m, i) => {
      const btn = make('button', { type: 'button', className: m.photo ? 'slot' : 'slot empty' });
      btn.dataset.month = i;
      if (m.photo) btn.append(make('img', { src: m.photo.url, alt: '' }));
      btn.append(make('b', { textContent: m.photo ? label(i) : `${i + 1}월` }));
      btn.setAttribute('aria-label', `${label(i)}, ${m.photo ? '고치기' : '사진 고르기'}`);
      btn.onclick = () => go('month', { month: i, back: 'overview' });
      return btn;
    }));
  };
  $('summary').onclick = () => go('year', { back: 'overview' });
  $('overviewBack').onclick = () => go('hub');
  $('toDesign').onclick = () => go('design');

  // ---------- 프레임 고르기 ----------
  const repaint = () => {
    cells = paint($('canvas'), filled(), state.show);
    $('canvas').setAttribute('aria-label', `${state.year}년 콜라주 미리보기, 사진 ${filled().length}장`);
  };
  const renderDesign = () => {
    for (const name of ['style', 'ratio']) document.querySelector(`input[name=${name}][value="${state[name]}"]`).checked = true;
    const words = {
      keyword: state.keyword.trim(), phrase: state.phrase.trim(),
      months: filled().map((i) => state.months[i].keyword.trim()).filter(Boolean).join(', '),
    };
    for (const k of Object.keys(words)) {
      $(`${k}Val`).textContent = words[k] || '입력하지 않았어요';
      $(`${k}On`).disabled = !words[k];
      $(`${k}On`).checked = Boolean(words[k]) && state.show[k];
    }
    repaint();
    $('thumbs').replaceChildren(...filled().map((i) => {
      const btn = make('button', { type: 'button' }, make('img', { src: state.months[i].photo.url, alt: '' }), make('span', { textContent: `${i + 1}월` }));
      btn.setAttribute('aria-label', `${i + 1}월 사진 위치 조정`);
      btn.onclick = () => openCrop(i);
      return btn;
    }));
  };
  for (const name of ['style', 'ratio']) {
    document.querySelectorAll(`input[name=${name}]`).forEach((r) => { r.onchange = () => { state[name] = r.value; repaint(); }; });
  }
  for (const k of ['keyword', 'phrase', 'months']) $(`${k}On`).onchange = (e) => { state.show[k] = e.target.checked; repaint(); };
  $('designBack').onclick = () => go('overview');
  $('toDone').onclick = () => go('done');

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
    $('cropDlg').showModal();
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
  $('cropReset').onclick = () => { editing.p.crop = { x: 0.5, y: 0.5, zoom: 1 }; $('zoom').value = 1; paintCrop(); };
  $('cropDlg').addEventListener('close', () => { drag = null; if (view.name === 'design') repaint(); });
  $('canvas').onclick = (e) => { const c = cellAt($('canvas'), e); if (c) openCrop(c.month); };

  // ---------- 완성 ----------
  let result = null;
  // 아이폰은 내려받으면 파일 앱에 들어가므로, 사진 앱에 넣을 수 있는 공유 창을 연다. 아이패드는 Mac으로 표시된다
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let viaShare = false;
  const renderDone = async () => {
    const mine = view;
    if (result) { URL.revokeObjectURL(result.url); result = null; }
    $('resultImg').removeAttribute('src');
    $('saveMsg').textContent = '';
    $('download').disabled = true;
    $('share').hidden = true;
    const c = make('canvas');
    paint(c, filled(), state.show);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95));
    if (view !== mine) return;
    if (!blob) { $('saveMsg').textContent = '이미지를 만들지 못했어요. 이전으로 돌아갔다가 다시 와 주세요.'; return; }
    const name = `dalmoa-${state.year}.jpg`;
    result = { blob, name, url: URL.createObjectURL(blob), file: new File([blob], name, { type: 'image/jpeg' }) };
    $('resultImg').src = result.url;
    $('download').disabled = false;
    const canShare = Boolean(navigator.canShare && navigator.canShare({ files: [result.file] }));
    viaShare = isApple && canShare;
    $('share').hidden = !canShare || viaShare;
    $('download').textContent = viaShare ? '이미지 저장' : '내려받기';
    if (viaShare) $('saveHint').textContent = "열리는 창에서 '이미지 저장'을 누르면 사진 앱에 들어가요.";
  };
  const download = async () => {
    saved = true;
    if (window.dalmoaSave) { $('saveMsg').textContent = await window.dalmoaSave(result); return; }
    const a = make('a', { href: result.url, download: result.name });
    document.body.append(a); a.click(); a.remove();
    $('saveMsg').textContent = '저장이 시작되지 않으면 위 이미지를 길게 눌러 저장하세요.';
  };
  // 공유 창을 닫기만 했으면 그대로 두고, 열 수 없으면 fallback을 한다
  const share = async (fallback) => {
    $('saveMsg').textContent = '';
    try { await navigator.share({ files: [result.file] }); saved = true; } catch (e) {
      if (e.name !== 'AbortError') await fallback();
    }
  };
  $('download').onclick = () => (viaShare ? share(download) : download());
  $('share').onclick = () => share(() => { $('saveMsg').textContent = '공유할 수 없어요. 위 이미지를 길게 눌러 저장하세요.'; });
  $('doneBack').onclick = () => go('design');

  // ---------- 공통 ----------
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('reset').onclick = () => $('resetDlg').showModal();
  $('resetYes').onclick = () => {
    state.months.forEach((_, i) => drop(i));
    state.pool.forEach((p) => p.thumb && URL.revokeObjectURL(p.thumb));
    state = newState(); saved = false; cells = [];
    go('start');
  };
  // 아무것도 보관하지 않으므로, 저장 전에 닫으려 하면 한 번 묻는다
  addEventListener('beforeunload', (e) => {
    const touched = filled().length || state.pool.length || state.keyword || state.phrase;
    if (touched && !saved) { e.preventDefault(); e.returnValue = ''; }
  });
  Draw.fontsReady().then(() => { if (['hub', 'design'].includes(view.name)) show(view); });
  show(view);
})();
