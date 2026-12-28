// 자유 배치 화면. 끌어 옮기기, 크기와 기울기, 되돌리기, 주제·사진·글·스티커 넣기
(() => {
  const { W, H } = Board, desk = $('desk');
  const INKS = { 먹색: '#24171a', 크랜베리: '#8e0a1e', 초록: '#2e6f40', 하늘: '#add8e6', 흰색: '#ffffff' };
  const HUES = { 빨강: '#e8455a', 노랑: '#ffc83d', 초록: '#4c9f62', 하늘: '#58b0d6', 분홍: '#ff9fb2', 먹색: '#24171a' };
  const RATIOS = [['세로', 3 / 4], ['정사각', 1], ['가로', 4 / 3]];
  let sel = null, view = 0, busy = false, guide = false, past = [], next = [], base = null, made = [];
  const list = () => state.free.items;
  const by = (id) => (state.free ? list().find((i) => i.id === id) : null);
  const noteOf = (p) => list().find((i) => i.of === p.id);
  const family = (it) => (it.t === 'photo' ? [it, noteOf(it)].filter(Boolean) : [it]);
  const limit = (v, a, b) => Math.min(b, Math.max(a, v));
  const ruler = el('canvas').getContext('2d');
  const size = (it) => Free.size(Type.pen(ruler, state.type, 'pen'), it, words());
  const turn = (x, y, r) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];

  // ---------- 그리기: 하나씩 한 번만 그려 두고, 옮기는 동안에는 그대로 쓴다 ----------
  const PAD = 40, sprites = new Map(), ids = new WeakMap(); let uid = 0;
  const idOf = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, ++uid); return ids.get(o); };
  const clear = () => { sprites.forEach(({ cv }) => { cv.width = cv.height = 0; }); sprites.clear(); };
  const sprite = (it, want) => {
    const b = words(), { x, y, k, r, s: src, ...own } = it;
    const key = JSON.stringify([own, state.type, it.key && b[it.key], src && [it.t === 'photo' ? [idOf(src.img), src.crop] : [src.name, src.goal]]]);
    const old = sprites.get(it.id); if (old && old.key === key && (busy || (old.res <= want * 1.4 && old.res >= want * 0.9))) return old;
    const s = size(it), res = Math.min(want, 2600 / Math.max(s.w, s.h)), cv = el('canvas', { width: Math.ceil((s.w + PAD * 2) * res), height: Math.ceil((s.h + PAD * 2) * res) }), c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.scale(res, res); c.translate(s.w / 2 + PAD, s.h / 2 + PAD); Free.item(Type.pen(c, state.type, 'pen'), it, b, s, { guide: true });
    const now = { key, res, cv, w: s.w, h: s.h }; if (old) old.cv.width = 0; sprites.set(it.id, now); return now;
  };
  // 크기 손잡이는 보드 안에 있는 모서리에 둔다
  const grip = (it) => {
    const s = size(it), m = 18 / view, at = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const [x, y] = turn(a * (s.w / 2 * it.k + 12), b * (s.h / 2 * it.k + 12), it.r); return [it.x + x, it.y + y]; });
    const c = at.find(([x, y]) => x > m && x < W - m && y > m && y < H - m) || at[0]; return [limit(c[0], m, W - m), limit(c[1], m, H - m)];
  };
  let frame = 0;
  const draw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if ($('free').hidden || !view) return;
      const c = desk.getContext('2d'), z = desk.width / W, u = 1 / view, b = words();
      c.setTransform(z, 0, 0, z, 0, 0); c.imageSmoothingQuality = 'high'; c.fillStyle = state.color; c.fillRect(0, 0, W, H);
      for (const it of list()) { if (!Free.seen(it, b)) continue; const s = sprite(it, it.k * z); c.save(); c.translate(it.x, it.y); c.rotate(it.r); c.scale(it.k, it.k); c.drawImage(s.cv, -s.w / 2 - PAD, -s.h / 2 - PAD, s.w + PAD * 2, s.h + PAD * 2); c.restore(); }
      const it = by(sel); if (!it) return;
      if (guide) { c.fillStyle = '#add8e6'; c.fillRect(W / 2 - u, 0, 2 * u, H); }
      const s = size(it), w = s.w * it.k + 24, h = s.h * it.k + 24; c.save(); c.translate(it.x, it.y); c.rotate(it.r); c.lineWidth = 2.4 * u; c.strokeStyle = '#fff'; c.strokeRect(-w / 2, -h / 2, w, h); c.setLineDash([7 * u, 6 * u]); c.strokeStyle = '#8e0a1e'; c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
      const [x, y] = grip(it); c.beginPath(); c.arc(x, y, 15 * u, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3 * u; c.strokeStyle = '#8e0a1e'; c.stroke();
      c.lineWidth = 2.4 * u; c.beginPath(); c.arc(x, y, 6.5 * u, -2.4, 1.7); c.stroke(); c.beginPath(); c.moveTo(x - 9 * u, y - 6 * u); c.lineTo(x - 4.5 * u, y - 5 * u); c.lineTo(x - 5 * u, y - 0.5 * u); c.stroke();
    });
  };
  const fit = () => {
    const r = $('stage').getBoundingClientRect(); if (!r.width || $('free').hidden) return;
    const h = Math.max(120, Math.min(r.height - 20, (r.width - 20) * H / W)), w = h * W / H, d = Math.min(2, devicePixelRatio || 1);
    view = w / W; Object.assign(desk.style, { width: `${w}px`, height: `${h}px` }); desk.width = Math.round(w * d); desk.height = Math.round(h * d); draw();
  };
  new ResizeObserver(fit).observe($('stage'));

  // ---------- 되돌리기 ----------
  const copyMedia = (s) => ({ ...s, crop: { ...s.crop } });
  const snap = () => ({ color: state.color, words: { ...state.words }, type: JSON.parse(JSON.stringify(state.type)), hidden: [...state.free.hidden], items: list().map((i) => ({ i: { ...i }, s: i.s && copyMedia(i.s) })) });
  const sign = (q) => JSON.stringify([q.color, q.words, q.type, q.hidden, q.items.map(({ i: { s: _, ...own }, s }) => [own, s && [s.name, s.goal, idOf(s.img), s.crop]])]);
  const sync = () => { const on = Boolean(by(sel)); $('undo').disabled = !past.length; $('redo').disabled = !next.length; $('itemTools').hidden = !on; $('addTools').hidden = on; draw(); };
  const commit = () => { const q = snap(); if (sign(q) !== sign(base)) { past.push(base); if (past.length > 100) past.shift(); next = []; base = q; } sync(); };
  const travel = (from, to) => {
    if (!from.length) return; hideToast(); to.push(base); base = from.pop();
    Object.assign(state, { color: base.color, words: { ...base.words }, type: JSON.parse(JSON.stringify(base.type)) });
    state.free.hidden = [...base.hidden]; state.free.items = base.items.map(({ i, s }) => { if (s) Object.assign(i.s, copyMedia(s)); return { ...i }; }); sync();
  };
  $('undo').onclick = () => travel(past, next); $('redo').onclick = () => travel(next, past);
  const select = (id) => { sel = id; sync(); };
  const add = (it) => { list().push(it); sel = it.id; };
  const told = () => toast('끌어서 옮기고, 동그란 손잡이로 크기와 기울기를 바꿔요.');

  // ---------- 만지기 ----------
  const inside = (it, x, y) => { const s = size(it), [a, b] = turn(x - it.x, y - it.y, -it.r), m = 8 / view; return Math.abs(a) <= s.w / 2 * it.k + m && Math.abs(b) <= s.h / 2 * it.k + m; };
  const hits = (x, y) => { const b = words(); return list().filter((i) => Free.seen(i, b) && inside(i, x, y)).reverse(); };
  const at = (e) => { const r = desk.getBoundingClientRect(); return [(e.clientX - r.left) / view, (e.clientY - r.top) / view]; };
  const onGrip = (it, p) => { const [x, y] = grip(it); return Math.hypot(p[0] - x, p[1] - y) < 26 / view; };
  const fingers = new Map(); let g = null;
  const begin = (it, kind, p, q) => { const n = it.t === 'photo' && noteOf(it); return { it, kind, p, q, x: it.x, y: it.y, k: it.k, r: it.r, n, nx: n ? n.x - it.x : 0, ny: n ? n.y - it.y : 0, nr: n ? n.r : 0 }; };
  const apply = (x, y, k, r) => {
    const { it, n } = g, s = size(it), long = Math.max(s.w, s.h), q = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
    k = limit(k, 60 / long, 2400 / long); if (g.kind !== 'move' && Math.abs(r - q) < 0.05) r = q; // 똑바로 세우기 쉽게
    guide = g.kind === 'move' && Math.abs(x - W / 2) < 14; if (guide) x = W / 2;
    Object.assign(it, { x: limit(x, 0, W), y: limit(y, 0, H), k, r });
    if (n) { const [a, b] = turn(g.nx * k / g.k, g.ny * k / g.k, r - g.r); n.x = limit(it.x + a, 0, W); n.y = limit(it.y + b, 0, H); }
    draw();
  };
  desk.onpointerdown = (e) => {
    hideToast(); desk.setPointerCapture(e.pointerId); desk.focus({ preventScroll: true }); const p = at(e), cur = by(sel); fingers.set(e.pointerId, p);
    if (fingers.size === 2) { const it = cur || (g && g.it); if (it) { sel = it.id; g = begin(it, 'pinch', ...fingers.values()); busy = true; } return; }
    if (fingers.size > 2) return;
    if (cur && onGrip(cur, p)) { g = begin(cur, 'grip', p); busy = true; return; }
    const under = hits(...p), it = cur && under.includes(cur) ? cur : under[0];
    if (!it) { g = null; if (sel) select(null); return; }
    g = begin(it, 'move', p); g.under = under; g.was = cur === it; if (cur !== it) select(it.id);
  };
  desk.onpointermove = (e) => {
    const p = at(e);
    if (!fingers.has(e.pointerId)) { const c = by(sel); desk.style.cursor = c && onGrip(c, p) ? 'nwse-resize' : hits(...p).length ? 'grab' : 'default'; return; }
    fingers.set(e.pointerId, p); if (!g) return;
    if (g.kind === 'pinch') {
      const [a, b] = [...fingers.values()]; if (!b) return; const from = [g.q[0] - g.p[0], g.q[1] - g.p[1]], to = [b[0] - a[0], b[1] - a[1]];
      apply(g.x + (a[0] + b[0] - g.p[0] - g.q[0]) / 2, g.y + (a[1] + b[1] - g.p[1] - g.q[1]) / 2, g.k * Math.hypot(...to) / Math.max(1, Math.hypot(...from)), g.r + Math.atan2(to[1], to[0]) - Math.atan2(from[1], from[0])); return;
    }
    if (g.kind === 'grip') { const a = [g.p[0] - g.x, g.p[1] - g.y], b = [p[0] - g.x, p[1] - g.y]; apply(g.x, g.y, g.k * Math.hypot(...b) / Math.max(1, Math.hypot(...a)), g.r + Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])); return; }
    const dx = p[0] - g.p[0], dy = p[1] - g.p[1]; if (!g.moved && Math.hypot(dx, dy) < 5 / view) return;
    g.moved = busy = true; apply(g.x + dx, g.y + dy, g.k, g.r);
  };
  desk.onpointerup = desk.onpointercancel = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (g && g.kind === 'pinch' && fingers.size === 1) { g = begin(g.it, 'move', [...fingers.values()][0]); g.moved = true; return; }
    if (fingers.size) return;
    // 이미 고른 것을 한 번 더 누르면 그 아래 겹친 것을 고른다
    if (e.type === 'pointerup' && g && g.kind === 'move' && !g.moved && g.was && g.under.length > 1) sel = g.under[(g.under.indexOf(g.it) + 1) % g.under.length].id;
    g = null; busy = guide = false; commit();
  };
  desk.ondblclick = () => { if (by(sel)) act.edit(); };
  $('stage').onpointerdown = (e) => { if (e.target === $('stage') && sel) select(null); };
  addEventListener('keydown', (e) => {
    if ($('free').hidden || document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) travel(next, past); else travel(past, next); return; }
    const it = by(sel); if (e.target !== desk || !it) return;
    const m = { ArrowLeft: [-12, 0, 1, 0], ArrowRight: [12, 0, 1, 0], ArrowUp: [0, -12, 1, 0], ArrowDown: [0, 12, 1, 0], '[': [0, 0, 1, -0.035], ']': [0, 0, 1, 0.035], '+': [0, 0, 1.05, 0], '=': [0, 0, 1.05, 0], '-': [0, 0, 1 / 1.05, 0] }[e.key];
    if (m) { e.preventDefault(); g = begin(it, 'move'); apply(it.x + m[0], it.y + m[1], it.k * m[2], it.r + m[3]); if (!m[0]) it.x = g.x; g = null; guide = false; commit(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act.remove(); }
    if (e.key === 'Escape') select(null);
    if (e.key === 'Enter') { e.preventDefault(); act.edit(); }
  });

  // ---------- 창 ----------
  const seg = (box, options, get, set) => { box.replaceChildren(...options.map(([name, v]) => { const b = el('button', { type: 'button', textContent: name }); b.setAttribute('aria-pressed', get() === v); b.onclick = () => { set(v); seg(box, options, get, set); }; return b; })); };
  // 넣을 때는 '닫기'와 '보드에 넣기', 고칠 때는 바로 바뀌므로 '완료' 하나만 둔다
  const open = (d, title, editing) => { d.querySelector('h2').textContent = title; d.querySelector('[data-close]').textContent = editing ? '완료' : '닫기'; const end = d.querySelector('.end'); if (end) end.hidden = editing; hideToast(); trail.open(d); d.querySelector('.in').scrollTop = 0; };
  document.querySelectorAll('.pop').forEach((d) => {
    d.querySelector('[data-close]').onclick = () => d.close();
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); if (!e.isComposing) e.target.blur(); } });
  });

  // 주제와 사진. form: { s: 담는 것, p: 보드의 사진, editing, ratio }
  let form = null;
  const drawShot = () => {
    const { s } = form, c = $('tShot'), has = Boolean(s.img), ratio = form.p ? form.p.ratio : form.ratio;
    c.hidden = $('tZoomRow').hidden = $('tClear').hidden = !has; $('tPick').textContent = s.clip ? '영상 바꾸기' : has ? '사진 바꾸기' : '사진·영상 고르기'; $('tClear').textContent = s.clip ? '영상 제외' : '사진 제외';
    if (form.photoOnly) $('tClear').hidden = true;
    if (has) { c.height = 420; c.width = Math.round(420 * ratio); c.style.aspectRatio = ratio; Board.cover(c.getContext('2d'), s, 0, 0, c.width, c.height); }
    draw();
  };
  const drawNames = () => seg($('tNames'), AREAS.map((n) => [n, n]), () => $('tName').value.trim(), (v) => { $('tName').value = v; $('tName').oninput(); });
  const openTopic = (s, p, photoOnly) => {
    const editing = Boolean(s); form = { s: s || { name: '', ...blank(), extra: true }, p, editing, photoOnly, ratio: 3 / 4 }; const f = form;
    $('topicWords').hidden = Boolean(photoOnly); $('tName').value = f.s.name; $('tGoal').value = f.s.goal; $('tZoom').value = f.s.crop.zoom;
    // 첫 화면에서 고른 영역은 이름을 바꾸지 않는다
    $('tName').disabled = editing && !f.s.extra; $('tNames').hidden = editing; drawNames();
    seg($('tRatios'), RATIOS, () => (f.p ? f.p.ratio : f.ratio), (v) => { if (f.p) f.p.ratio = v; else f.ratio = v; drawShot(); }); $('tShape').hidden = editing && !p;
    drawShot(); open($('topicDlg'), !editing ? '주제 추가' : photoOnly ? '사진 고치기' : '주제 고치기', editing); trimmer.mount(f.s, (box) => $('tTrim').append(box));
  };
  $('tName').oninput = () => { const v = $('tName').value.trim(); if (!form.editing || v) form.s.name = v; [...$('tNames').children].forEach((b) => b.setAttribute('aria-pressed', b.textContent === v)); draw(); };
  $('tGoal').oninput = () => { form.s.goal = $('tGoal').value.trim(); draw(); };
  $('tZoom').oninput = () => { form.s.crop.zoom = Number($('tZoom').value); drawShot(); };
  $('tPick').onclick = () => $('fOne').click();
  const take = async (s, file) => { const media = await load(file, 1200); Object.assign(s, media, { crop: blank().crop }); if (s.clip) { made.push(s.clip); Trim.start(s.clip); } };
  $('fOne').onchange = async () => {
    const file = $('fOne').files[0], f = form; $('fOne').value = ''; if (!file || !f) return;
    try { await take(f.s, file); } catch { if (form === f) $('tPick').textContent = '열 수 없는 파일이에요. 다시 골라주세요'; return; }
    if (form !== f) { if (f.editing) commit(); return; }
    $('tZoom').value = 1; drawShot(); trimmer.mount(f.s, (box) => $('tTrim').append(box));
  };
  $('tClear').onclick = () => { const { img, thumb, url, clip, crop } = blank(); Object.assign(form.s, { img, thumb, url, clip, crop }); trimmer.mount(null); drawShot(); };
  let pan = null;
  $('tShot').onpointerdown = (e) => { const r = $('tShot').getBoundingClientRect(); pan = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, crop: { ...form.s.crop } }; $('tShot').setPointerCapture(e.pointerId); };
  $('tShot').onpointermove = (e) => {
    if (!pan) return; const { img, crop } = form.s, k = Math.max(pan.w / img.width, pan.h / img.height) * crop.zoom, to = (v, d, room) => (room < 1 ? v : limit(v - d / room, 0, 1));
    crop.x = to(pan.crop.x, e.clientX - pan.x, img.width * k - pan.w); crop.y = to(pan.crop.y, e.clientY - pan.y, img.height * k - pan.h); drawShot();
  };
  $('tShot').onpointerup = $('tShot').onpointercancel = () => { pan = null; };
  $('topicDlg').querySelector('form').onsubmit = () => {
    const f = form; f.s.name ||= '주제'; let { s } = f;
    if (state.free.hidden.includes(s.name)) { // 뺐던 영역을 다시 넣는다
      const old = slot(s.name), { goal, img, thumb, url, clip, crop } = s; if (goal) old.goal = goal; if (img) Object.assign(old, { img, thumb, url, clip, crop });
      state.free.hidden = state.free.hidden.filter((n) => n !== s.name); s = old;
    }
    const p = addTopic(s); p.ratio = f.ratio; sel = p.id; told();
  };
  $('topicDlg').onclose = () => { form = null; trimmer.mount(null); commit(); };
  $('fMany').onchange = async () => {
    const files = [...$('fMany').files]; $('fMany').value = ''; let bad = 0; if (!files.length) return;
    if (files.length > 3) toast('사진을 불러오고 있어요.');
    for (const file of files) {
      const s = { name: '', ...blank() }; try { await take(s, file); } catch { bad++; continue; }
      add(Free.make('photo', { s, ratio: s.img.width > s.img.height ? 4 / 3 : 3 / 4, x: W * (0.28 + Math.random() * 0.44), y: H * (0.25 + Math.random() * 0.5), k: 0.8, r: (Math.random() - 0.5) * 0.14 })); draw();
    }
    if ($('free').hidden) return; commit(); if (bad) toast(`열 수 없는 파일 ${bad}개는 뺐어요.`); else told();
  };

  // 글. 디자인마다 지금 쓴 글로 미리 보여준다
  let note = null, writing = false;
  const now = () => (note.key ? words()[note.key] : note.text);
  const drawLooks = () => {
    const sample = now().trim() || '천천히, 꾸준히';
    [...$('tLooks').children].forEach((b) => {
      b.setAttribute('aria-pressed', b.value === note.look); const c = b.firstChild, ctx = c.getContext('2d'); c.width = 260; c.height = 200;
      const it = { ...note, id: 7, look: b.value, key: null, text: sample }, p = Type.pen(ctx, state.type, 'pen'), s = Free.size(p, it, {}), k = Math.min(1.1, 220 / s.w, 150 / s.h);
      ctx.translate(130, 104); ctx.rotate(-0.03); ctx.scale(k, k); Free.item(p, it, {}, s);
    });
    $('tInkName').textContent = note.look === 'tag' ? '이름표 색' : '글자색'; draw();
  };
  $('tLooks').append(...Object.entries(Free.LOOKS).map(([v, name]) => { const b = el('button', { type: 'button', value: v }, el('canvas'), name); b.onclick = () => { note.look = v; drawLooks(); }; return b; }));
  const openText = (it) => { writing = !it; note = it || { t: 'text', text: '', look: 'paper', color: INKS.먹색 }; $('tWords').value = now(); $('tWords').maxLength = note.key ? 28 : 80; drawInks(); drawLooks(); open($('textDlg'), it ? '글 고치기' : '글 추가', !writing); };
  $('tWords').oninput = () => { const v = $('tWords').value; if (note.key) state.words[note.key] = v.replace(/\n/g, ' ').trim(); else note.text = v; drawLooks(); };
  const drawInks = (() => { note = { color: INKS.먹색 }; return swatches($('tInks'), INKS, () => note.color, (c) => { note.color = c; drawLooks(); }); })();
  $('textDlg').querySelector('form').onsubmit = (e) => { if (!note.text.trim()) { e.preventDefault(); $('tWords').focus(); return; } add(Free.make('text', { ...note, text: note.text.trim(), k: 0.8, y: H * (0.35 + Math.random() * 0.3), r: -0.03 })); told(); };
  $('textDlg').onclose = () => { if (!writing && !now().trim() && !note.key) state.free.items = list().filter((i) => i !== note); commit(); };

  // 스티커. 색을 고르지 않으면 스티커마다 처음 색을 쓴다
  let mark = null, hue = null;
  const drawStickers = () => [...$('sList').children].forEach((b) => {
    b.setAttribute('aria-pressed', Boolean(mark) && mark.kind === b.value); const c = b.firstChild, { w, h } = Stickers.box(b.value), k = 1.5; c.width = (w + 14) * k; c.height = (h + 14) * k;
    const ctx = c.getContext('2d'); ctx.scale(k, k); ctx.translate(7, 7); Stickers.paint(ctx, b.value, hue);
  });
  $('sList').append(...Object.entries(Stickers.LIST).map(([v, [name]]) => {
    const b = el('button', { type: 'button', value: v }, el('canvas')); b.setAttribute('aria-label', name); b.title = name;
    b.onclick = () => { if (mark) { mark.kind = v; drawStickers(); draw(); return; } add(Free.make('sticker', { kind: v, color: hue, k: 0.9, x: W * (0.3 + Math.random() * 0.4), y: H * (0.3 + Math.random() * 0.4), r: (Math.random() - 0.5) * 0.3 })); $('stickerDlg').close(); told(); };
    return b;
  }));
  const drawHues = swatches($('sHues'), HUES, () => hue || '#8e0a1e', (c) => { hue = c; if (mark) mark.color = c; first.setAttribute('aria-pressed', false); drawStickers(); draw(); });
  const first = el('button', { type: 'button', className: 'first', textContent: '기본' });
  first.onclick = () => { hue = null; if (mark) mark.color = null; showHue(); drawStickers(); draw(); };
  $('sHues').prepend(first);
  const showHue = () => { drawHues(); first.setAttribute('aria-pressed', !hue); if (!hue) $('sHues').querySelector('.custom').classList.remove('on'); };
  const openSticker = (it) => { mark = it || null; hue = it ? it.color : null; showHue(); drawStickers(); open($('stickerDlg'), it ? '스티커 고치기' : '스티커 추가', Boolean(it)); };
  $('stickerDlg').onclose = commit;

  const drawBack = swatches($('fColors'), Board.COLORS, () => state.color, (c) => { state.color = c; draw(); });
  $('colorDlg').onclose = commit; $('fontDlg').onclose = commit;
  const drawFont = Type.panel($('fType'), () => {
    const w = words(), has = (t) => state.free && list().some(t);
    return { type: state.type, fallback: 'pen', parts: [['title', '제목', w.title], ['line', '한마디', w.line], ['name', '영역 이름', 1], ['goal', '목표', 1], ['text', '넣은 글', has((i) => i.t === 'text' && !i.key)]].filter((p) => p[2]).map(([k, n]) => [k, n, true]) };
  }, () => { clear(); draw(); });

  // ---------- 아래 단추 ----------
  const act = {
    topic() { openTopic(); }, photo() { $('fMany').click(); }, text() { openText(); }, sticker() { openSticker(); },
    color() { drawBack(); open($('colorDlg'), '배경 색상', true); }, font() { drawFont(); open($('fontDlg'), '글꼴', true); },
    tidy() { Free.tidy(list(), words()); commit(); toast('사진을 가지런히 맞췄어요.', () => travel(past, next)); },
    ok() { select(null); },
    edit() { const it = by(sel); if (it.t === 'text') openText(it); else if (it.t === 'sticker') openSticker(it); else openTopic(it.s, it.t === 'photo' ? it : by(it.of), it.t === 'photo' && !noteOf(it)); },
    copy() {
      const [a, b] = family(by(sel)), { id: _, ...own } = a, to = (o) => ({ x: limit(o.x + 60, 0, W), y: limit(o.y + 60, 0, H) });
      if (a.s) { own.s = copyMedia(a.s); own.s.label = blank().label; own.s.extra = Boolean(own.s.name); if (own.s.clip) own.s.clip = { ...own.s.clip }; }
      if (a.key) { own.text = words()[a.key]; delete own.key; } delete own.of;
      if (a.t === 'note') own.t = 'note';
      const c = Free.make(a.t, { ...own, ...to(a) }); list().push(c); if (b) { const { id: __, ...rest } = b; list().push(Free.make('note', { ...rest, s: c.s, of: c.id, ...to(b) })); } sel = c.id; commit();
    },
    front() { const f = family(by(sel)); state.free.items = [...list().filter((i) => !f.includes(i)), ...f]; commit(); },
    behind() { const f = family(by(sel)); state.free.items = [...f, ...list().filter((i) => !f.includes(i))]; commit(); },
    remove() {
      const it = by(sel), f = family(it); if (it.key) state.words[it.key] = '';
      else { state.free.items = list().filter((i) => !f.includes(i)); if (it.s && it.s.name && !it.s.extra && !list().some((i) => i.s === it.s)) state.free.hidden.push(it.s.name); }
      sel = null; commit(); toast('제외했어요.', () => travel(past, next));
    },
  };
  document.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => act[b.dataset.do](); });

  // ---------- 들어오고 나가기 ----------
  let inside_ = false;
  hooks.enter = () => { syncFree(); inside_ = true; sel = null; past = []; next = []; base = snap(); fit(); sync(); fonts.then(() => { clear(); draw(); }); if (!hooks.met) { hooks.met = true; toast('사진이나 글을 눌러 옮겨 보세요.'); } };
  hooks.leave = () => {
    if (!inside_) return; inside_ = false; fingers.clear(); g = null; busy = false; past = []; next = []; clear(); drawColors(); drawWords(); drawType();
    // 되돌리기에도 남지 않은 영상만 치운다
    const used = new Set([...list().map((i) => i.s), ...Object.values(state.slots)].filter((s) => s && s.clip).map((s) => s.clip.url));
    made = made.filter((c) => { if (used.has(c.url)) return true; Trim.release(c); return false; });
  };
  hooks.trimmed = (s) => { // 되돌려도 고른 3초와 시작 장면이 어긋나지 않게 한다
    [...past, ...next, base].filter(Boolean).forEach((q) => q.items.forEach((o) => { if (o.s && o.s.clip && o.s.clip === s.clip) Object.assign(o.s, { img: s.img, url: s.url, thumb: s.thumb }); }));
    if (form && form.s === s) drawShot(); else draw();
  };
  window.Editor = { grip, select, by, get sel() { return sel; }, get view() { return view; } };
})();
