(function () {
  const $ = (id) => document.getElementById(id);
  const MAX_SIDE = 1920; // 큰 원본은 메모리를 아끼려고 줄여서 보관한다
  const DAY_YEAR = Core.defaultYear(new Date());
  const newState = () => ({
    board: Core.createBoard(DAY_YEAR), keywords: Array(12).fill(''), keyword: '', phrase: '', style: 'full', ratio: '9:16',
  });
  let state = newState();
  let nextId = 1;
  let step = 1;
  let cells = [];
  const board = () => state.board;
  const photo = (id) => Core.find(board(), id);
  const make = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };
  const say = (text) => { $('status').textContent = text; $('status').hidden = !text; };

  // ---------- 사진 읽기 ----------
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
      const p = {
        id: nextId++, key: `${file.name}|${file.size}|${file.lastModified}`, url: URL.createObjectURL(blob),
        w: c.width, h: c.height, date, month: null, fixed: false, crop: { x: 0.5, y: 0.5, zoom: 1 },
      };
      c.width = c.height = 0;
      return p;
    } finally { URL.revokeObjectURL(src); }
  };

  let busy = false;
  const importFiles = async (files, month = null) => {
    files = [...files];
    if (!files.length || busy) return;
    busy = true;
    document.body.classList.add('busy');
    const added = [];
    let failed = 0;
    let same = 0;
    for (let i = 0; i < files.length; i++) {
      say(`사진을 읽고 있어요. ${i + 1} / ${files.length}`);
      const key = `${files[i].name}|${files[i].size}|${files[i].lastModified}`;
      const old = [...board().photos, ...added].find((p) => p.key === key);
      if (old) {
        same++;
        if (month !== null) Core.move(board(), old.id, month);
        continue;
      }
      try { added.push(await readPhoto(files[i])); } catch (e) { failed++; }
    }
    Core.addPhotos(board(), added);
    if (month !== null) added.forEach((p) => Core.choose(board(), month, p.id));
    busy = false;
    document.body.classList.remove('busy');
    const left = Core.unplaced(board()).length;
    const msg = [];
    if (added.length) msg.push(`사진 ${added.length}장을 넣었어요.`);
    if (same && month === null) msg.push(`이미 넣은 사진 ${same}장은 건너뛰었어요.`);
    if (added.length && left) msg.push(`월을 알 수 없는 사진 ${left}장은 아래 '월 미정'에 있어요.`);
    if (failed) msg.push(`${failed}장은 이 브라우저에서 열 수 없는 형식이에요. JPG로 바꾸어 넣어 주세요.`);
    say(msg.join(' '));
    renderPhotos();
  };
  let pickMonth = null;
  const pick = (month) => {
    pickMonth = month;
    const input = $(month === null ? 'files' : 'file');
    input.value = '';
    input.click();
  };
  $('files').addEventListener('change', (e) => importFiles(e.target.files));
  $('file').addEventListener('change', (e) => { $('photoDlg').close(); importFiles(e.target.files, pickMonth); });
  $('start').addEventListener('click', () => pick(null));
  $('more').addEventListener('click', () => pick(null));
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    if (step === 1) importFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name)));
  });

  // ---------- 1단계: 월별 배치 ----------
  const dateText = (p) => (p.date ? `${p.date.year}년 ${p.date.month + 1}월` : '날짜 없음');
  const thumb = (p, alt) => make('img', { src: p.url, alt });
  const renderPhotos = () => {
    const b = board();
    const has = b.photos.length > 0;
    $('intro').hidden = has || step === 2;
    $('photos').hidden = !has || step !== 1;
    $('design').hidden = step !== 2;
    $('bar').hidden = !has;
    const n = Core.filled(b).length;
    $('count').textContent = `${n}개월을 채웠어요`;
    $('grid').replaceChildren(...b.slots.map((id, m) => {
      const list = Core.candidates(b, m);
      const p = id === null ? null : photo(id);
      const btn = make('button', { type: 'button', className: p ? 'slot' : 'slot empty' });
      btn.dataset.month = m;
      if (p) btn.append(thumb(p, ''));
      btn.append(make('b', { textContent: `${m + 1}월` }));
      const extra = list.length - (p ? 1 : 0);
      if (extra) btn.append(make('span', { textContent: `후보 ${extra}장` }));
      btn.setAttribute('aria-label', `${m + 1}월, ${p ? '사진 수정' : '사진 넣기'}${extra ? `, 후보 ${extra}장` : ''}`);
      btn.onclick = () => (list.length ? openPhoto(m, id) : pick(m));
      return btn;
    }));
    const loose = Core.unplaced(b);
    $('loose').hidden = !loose.length;
    $('looseList').replaceChildren(...loose.map((p) => {
      const btn = make('button', { type: 'button', className: 'loose' }, thumb(p, ''), make('span', { textContent: dateText(p) }));
      btn.setAttribute('aria-label', `월 미정 사진, ${dateText(p)}, 월 고르기`);
      btn.onclick = () => openPhoto(null, p.id);
      return btn;
    }));
    $('next').disabled = step === 1 && !n;
    $('next').hidden = step !== 1;
    $('prev').hidden = step !== 2;
    $('save').hidden = step !== 2;
  };

  const openPhoto = (month, id) => {
    const b = board();
    const p = id === null ? null : photo(id);
    const list = month === null ? [] : Core.candidates(b, month);
    $('photoTitle').textContent = month === null ? '몇 월 사진인가요?' : `${month + 1}월 사진`;
    $('photoBig').hidden = !p;
    if (p) $('photoBig').src = p.url; else $('photoBig').removeAttribute('src');
    $('cands').hidden = list.length < 2 && !!p;
    $('candList').replaceChildren(...list.map((c, i) => {
      const btn = make('button', { type: 'button', className: 'cand' }, thumb(c, ''));
      btn.setAttribute('aria-label', `후보 ${i + 1}`);
      btn.setAttribute('aria-pressed', c.id === id);
      btn.onclick = () => { Core.choose(b, month, c.id); renderPhotos(); openPhoto(month, c.id); };
      return btn;
    }));
    $('moveBox').hidden = !p;
    $('moveTitle').textContent = month === null ? '넣을 달' : '다른 달로 옮기기';
    $('moveHint').textContent = month === null
      ? '이미 사진이 있는 달을 고르면 이 사진으로 바뀌고, 원래 사진은 후보로 남아요.'
      : '이미 사진이 있는 달(색칠된 달)을 고르면 두 사진을 맞바꿔요.';
    $('moveList').replaceChildren(...b.slots.map((s, m) => {
      const btn = make('button', { type: 'button', textContent: `${m + 1}월`, disabled: m === month, className: s === null ? '' : 'has' });
      btn.onclick = () => { Core.move(b, id, m); $('photoDlg').close(); say(`${m + 1}월에 넣었어요.`); renderPhotos(); };
      return btn;
    }));
    $('addHere').hidden = month === null;
    $('addHere').onclick = () => pick(month);
    $('clear').hidden = month === null || !p;
    $('clear').onclick = () => { Core.clearMonth(b, month); $('photoDlg').close(); say(`${month + 1}월을 뺐어요. 콜라주는 나머지 달로 채워져요.`); renderPhotos(); };
    $('remove').hidden = !p;
    $('remove').onclick = () => {
      Core.removePhoto(b, id); URL.revokeObjectURL(p.url);
      $('photoDlg').close(); say('사진을 지웠어요.'); renderPhotos();
    };
    if (!$('photoDlg').open) $('photoDlg').showModal();
  };

  const years = $('year');
  for (let y = new Date().getFullYear(); y >= 2000; y--) years.append(make('option', { value: y, textContent: `${y}년` }));
  years.value = DAY_YEAR;
  years.onchange = () => { Core.setYear(board(), Number(years.value)); say(`${years.value}년 사진으로 다시 배치했어요. 직접 정한 달은 그대로예요.`); renderPhotos(); };

  // ---------- 2단계: 꾸미기 ----------
  const ensureImages = () => Promise.all(Core.filled(board()).map(async (m) => {
    const p = photo(board().slots[m]);
    if (!p.img) p.img = await loadImage(p.url);
  }));
  const paint = () => {
    const b = board();
    const items = Core.filled(b).map((m) => {
      const p = photo(b.slots[m]);
      return { month: m, img: p.img, w: p.w, h: p.h, crop: p.crop, keyword: state.keywords[m].trim() };
    });
    cells = Draw.render($('canvas'), {
      year: b.year, style: state.style, ratio: state.ratio, keyword: state.keyword.trim(), phrase: state.phrase.trim(), items,
    });
    $('canvas').setAttribute('aria-label', `${b.year}년 콜라주 미리보기, 사진 ${items.length}장`);
  };
  let queued = false;
  const repaint = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (step === 2) paint(); });
  };
  const renderKeywords = () => {
    $('keywords').replaceChildren(...Core.filled(board()).map((m) => {
      const p = photo(board().slots[m]);
      const crop = make('button', { type: 'button', className: 'mini' }, thumb(p, ''));
      crop.setAttribute('aria-label', `${m + 1}월 사진 위치 조정`);
      crop.onclick = () => openCrop(m);
      const input = make('input', { id: `kw${m}`, type: 'text', maxLength: 8, value: state.keywords[m], placeholder: '비워도 돼요', autocomplete: 'off' });
      input.oninput = () => { state.keywords[m] = input.value; repaint(); };
      return make('li', {}, crop, make('label', { htmlFor: input.id, textContent: `${m + 1}월` }), input);
    }));
  };
  const go = async (to) => {
    if (to === 2) {
      say('');
      await Promise.all([ensureImages(), Draw.fontsReady()]);
      renderKeywords();
      paint();
    } else for (const p of board().photos) p.img = null;
    step = to;
    renderPhotos();
    scrollTo(0, 0);
  };
  $('next').onclick = () => go(2);
  $('prev').onclick = () => go(1);
  for (const name of ['style', 'ratio']) {
    document.querySelectorAll(`input[name=${name}]`).forEach((r) => { r.onchange = () => { state[name] = r.value; repaint(); }; });
  }
  for (const name of ['keyword', 'phrase']) $(name).oninput = (e) => { state[name] = e.target.value.replace(/\n/g, ' '); repaint(); };

  // ---------- 사진 위치 조정 ----------
  let editing = null;
  const paintCrop = () => {
    const { p, cell } = editing;
    const c = $('cropCanvas');
    const k = 720 / Math.max(cell.w, cell.h);
    c.width = Math.round(cell.w * k); c.height = Math.round(cell.h * k);
    Draw.drawPhoto(c.getContext('2d'), { img: p.img, w: p.w, h: p.h, crop: p.crop }, 0, 0, c.width, c.height);
  };
  const openCrop = (m) => {
    editing = { p: photo(board().slots[m]), cell: cells.find((c) => c.month === m) };
    $('cropTitle').textContent = `${m + 1}월 사진 위치`;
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
  $('cropDlg').addEventListener('close', () => { drag = null; repaint(); });
  $('canvas').addEventListener('click', (e) => {
    const r = e.target.getBoundingClientRect();
    const k = e.target.width / r.width;
    const x = (e.clientX - r.left) * k;
    const y = (e.clientY - r.top) * k;
    const c = cells.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (c) openCrop(c.month);
  });

  // ---------- 저장 ----------
  let result = null;
  let saved = false;
  $('save').onclick = async () => {
    paint();
    const blob = await new Promise((ok) => $('canvas').toBlob(ok, 'image/jpeg', 0.95));
    if (!blob) { say('이미지를 만들지 못했어요. 다시 눌러 주세요.'); return; }
    if (result) URL.revokeObjectURL(result.url);
    const name = `dalmoa-${board().year}.jpg`;
    result = { blob, name, url: URL.createObjectURL(blob), file: new File([blob], name, { type: 'image/jpeg' }) };
    $('resultImg').src = result.url;
    $('saveMsg').textContent = '';
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [result.file] }));
    $('saveDlg').showModal();
  };
  $('download').onclick = async () => {
    saved = true;
    if (window.dalmoaSave) { $('saveMsg').textContent = await window.dalmoaSave(result); return; }
    const a = make('a', { href: result.url, download: result.name });
    document.body.append(a); a.click(); a.remove();
    $('saveMsg').textContent = '저장이 시작되지 않으면 위 이미지를 길게 눌러 저장하세요.';
  };
  $('share').onclick = async () => {
    try { await navigator.share({ files: [result.file] }); saved = true; } catch (e) {
      if (e.name !== 'AbortError') $('saveMsg').textContent = '공유할 수 없어요. 위 이미지를 길게 눌러 저장하세요.';
    }
  };

  // ---------- 공통 ----------
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('reset').onclick = () => $('resetDlg').showModal();
  $('resetYes').onclick = () => {
    board().photos.forEach((p) => URL.revokeObjectURL(p.url));
    state = newState(); step = 1; saved = false; cells = [];
    years.value = DAY_YEAR; $('keyword').value = ''; $('phrase').value = '';
    document.querySelector('input[name=style][value=full]').checked = true;
    document.querySelector('input[name=ratio][value="9:16"]').checked = true;
    $('resetDlg').close(); say(''); renderPhotos(); scrollTo(0, 0);
  };
  // 아무것도 보관하지 않으므로, 저장 전에 닫으려 하면 한 번 묻는다
  addEventListener('beforeunload', (e) => { if (board().photos.length && !saved) { e.preventDefault(); e.returnValue = ''; } });
  document.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));
  document.querySelector('input[name=style][value=full]').checked = true;
  document.querySelector('input[name=ratio][value="9:16"]').checked = true;
  $('keyword').value = ''; $('phrase').value = '';
  renderPhotos();
})();
