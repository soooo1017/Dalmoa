// 자유 배치 화면. 끌어 옮기기, 크기와 기울기, 되돌리기, 주제·사진·글·스티커 넣기
(() => {
  const { W, H } = Board, desk = $('desk');
  const INKS = { 먹색: '#24171a', 크랜베리: '#8e0a1e', 초록: '#2e6f40', 하늘: '#add8e6', 흰색: '#ffffff' };
  const HUES = { 빨강: '#e8455a', 노랑: '#ffc83d', 초록: '#4c9f62', 하늘: '#58b0d6', 분홍: '#ff9fb2', 먹색: '#24171a' };
  const RATIOS = [['세로', 3 / 4], ['정사각', 1], ['가로', 4 / 3]];
  let sel = null, view = 0, busy = false, guide = false, past = [], next = [], base = null;
  let dug = false; // 겹친 것 아래에서 골라낸 것인지
  const list = () => state.free.items;
  const by = (id) => (state.free ? list().find((i) => i.id === id) : null);
  const limit = (v, a, b) => Math.min(b, Math.max(a, v));
  const ruler = el('canvas').getContext('2d');
  const size = (it) => Free.size(Type.pen(ruler, state.type, 'pen'), it);
  const turn = (x, y, r) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];

  // ---------- 그리기: 하나씩 한 번만 그려 두고, 옮기는 동안에는 그대로 쓴다 ----------
  const PAD = 40, sprites = new Map(), ids = new WeakMap(); let uid = 0;
  const idOf = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, ++uid); return ids.get(o); };
  const clear = () => { sprites.forEach(({ cv }) => { cv.width = cv.height = 0; }); sprites.clear(); };
  const sprite = (it, want) => {
    const { x, y, k, r, s: src, ...own } = it;
    const key = JSON.stringify([own, state.type, src && [it.t === 'photo' ? [idOf(src.img), src.crop] : [src.name, src.goal]]]);
    const old = sprites.get(it.id); if (old && old.key === key && (busy || (old.res <= want * 1.4 && old.res >= want * 0.9))) return old;
    const s = size(it), res = Math.min(want, 2600 / Math.max(s.w, s.h)), cv = el('canvas', { width: Math.ceil((s.w + PAD * 2) * res), height: Math.ceil((s.h + PAD * 2) * res) }), c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.scale(res, res); c.translate(s.w / 2 + PAD, s.h / 2 + PAD); Free.item(Type.pen(c, state.type, 'pen'), it, s);
    const now = { key, res, cv, w: s.w, h: s.h }; if (old) old.cv.width = 0; sprites.set(it.id, now); return now;
  };
  // 크기 손잡이는 보드 안에 있는 모서리에 둔다. 작은 것은 손잡이에 가려지지 않게 더 바깥에 둔다
  const grip = (it) => {
    const s = size(it), m = 18 / view, far = 12 + Math.max(0, 56 / view - Math.min(s.w, s.h) * it.k) / 2, at = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const [x, y] = turn(a * (s.w / 2 * it.k + far), b * (s.h / 2 * it.k + far), it.r); return [it.x + x, it.y + y]; });
    const c = at.find(([x, y]) => x > m && x < W - m && y > m && y < H - m) || at[0]; return [limit(c[0], m, W - m), limit(c[1], m, H - m)];
  };
  let frame = 0;
  const draw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if ($('free').hidden || !view) return;
      const c = desk.getContext('2d'), z = desk.width / W, u = 1 / view;
      c.setTransform(z, 0, 0, z, 0, 0); c.imageSmoothingQuality = 'high'; c.fillStyle = state.color; c.fillRect(0, 0, W, H);
      for (const it of list()) { const s = sprite(it, it.k * z); c.save(); c.translate(it.x, it.y); c.rotate(it.r); c.scale(it.k, it.k); c.drawImage(s.cv, -s.w / 2 - PAD, -s.h / 2 - PAD, s.w + PAD * 2, s.h + PAD * 2); c.restore(); }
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
  const snap = () => ({ color: state.color, type: JSON.parse(JSON.stringify(state.type)), items: list().map((i) => ({ i: { ...i }, s: i.s && copyMedia(i.s) })) });
  const sign = (q) => JSON.stringify([q.color, q.type, q.items.map(({ i: { s: _, ...own }, s }) => [own, s && [s.name, s.goal, idOf(s.img), s.crop]])]);
  const sync = () => { const it = by(sel), on = Boolean(it); if (on) $('editName').textContent = it.t === 'sticker' ? '바꾸기' : '고치기'; const none = !list().length; $('empty').hidden = !none; $('fDone').disabled = none; document.querySelector('[data-do=tidy]').disabled = none; $('undo').disabled = !past.length; $('redo').disabled = !next.length; $('itemTools').hidden = !on; $('addTools').hidden = on; draw(); };
  const commit = () => { const q = snap(); if (sign(q) !== sign(base)) { past.push(base); if (past.length > 100) past.shift(); next = []; base = q; } sync(); };
  const travel = (from, to) => {
    if (!from.length) return; hideToast(); to.push(base); base = from.pop();
    Object.assign(state, { color: base.color, type: JSON.parse(JSON.stringify(base.type)) });
    state.free.items = base.items.map(({ i, s }) => { if (s) Object.assign(i.s, copyMedia(s)); return { ...i }; }); sync();
  };
  $('undo').onclick = () => travel(past, next); $('redo').onclick = () => travel(next, past);
  const select = (id) => { sel = id; dug = false; sync(); };
  const add = (it) => { list().push(it); sel = it.id; dug = false; };
  const told = () => toast('끌어서 옮기고, 동그란 손잡이로 크기와 기울기를 바꿔요.');

  // ---------- 만지기 ----------
  const inside = (it, x, y) => { const s = size(it), [a, b] = turn(x - it.x, y - it.y, -it.r), reach = (v) => Math.max(v / 2 * it.k + 8 / view, 20 / view); return Math.abs(a) <= reach(s.w) && Math.abs(b) <= reach(s.h); }; // 작은 것도 손가락으로 집을 수 있게 넓힌다
  const hits = (x, y) => list().filter((i) => inside(i, x, y)).reverse();
  const at = (e) => { const r = desk.getBoundingClientRect(); return [(e.clientX - r.left) / view, (e.clientY - r.top) / view]; };
  const onGrip = (it, p) => { const [x, y] = grip(it); return Math.hypot(p[0] - x, p[1] - y) < 26 / view; };
  const fingers = new Map(); let g = null;
  // 고른 것 하나만 움직인다
  const begin = (it, kind, p, q) => ({ it, kind, p, q, x: it.x, y: it.y, k: it.k, r: it.r });
  const apply = (x, y, k, r) => {
    const { it } = g, s = size(it), long = Math.max(s.w, s.h), q = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
    if (g.kind !== 'move') { k = limit(k, 60 / long, 2400 / long); if (Math.abs(r - q) < 0.05) r = q; } // 똑바로 세우기 쉽게
    guide = g.kind === 'move' && Math.abs(x - W / 2) < 14; if (guide) x = W / 2;
    Object.assign(it, { x: limit(x, 0, W), y: limit(y, 0, H), k, r });
    draw();
  };
  desk.onpointerdown = (e) => {
    hideToast(); desk.setPointerCapture(e.pointerId); desk.focus({ preventScroll: true }); const p = at(e), cur = by(sel); fingers.set(e.pointerId, p);
    if (fingers.size === 2) { const it = cur || (g && g.it); if (it) { sel = it.id; g = begin(it, 'pinch', ...fingers.values()); busy = true; } return; }
    if (fingers.size > 2) return;
    if (cur && onGrip(cur, p)) { g = begin(cur, 'grip', p); busy = true; return; }
    // 손가락이 닿은 맨 위의 것을 고른다. 겹친 아래 것을 골라 두었으면 그대로 쓴다
    const under = hits(...p), it = dug && cur && under.includes(cur) ? cur : under[0];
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
    if (e.type === 'pointerup' && g && g.kind === 'move' && !g.moved && g.was && g.under.length > 1) { sel = g.under[(g.under.indexOf(g.it) + 1) % g.under.length].id; dug = sel !== g.under[0].id; }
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
    $('tShape').hidden = !has;
    if (has) { c.height = 420; c.width = Math.round(420 * ratio); c.style.aspectRatio = ratio; Board.cover(c.getContext('2d'), s, 0, 0, c.width, c.height); }
    draw();
  };
  const drawNames = () => seg($('tNames'), AREAS.map((n) => [n, n]), () => $('tName').value.trim(), (v) => { $('tName').value = v; $('tName').oninput(); });
  const photoOf = (s) => list().find((i) => i.t === 'photo' && i.s === s);
  const shapeOf = (img) => (img.width > img.height ? 4 / 3 : 3 / 4);
  const drawRatios = () => seg($('tRatios'), RATIOS, () => (form.p ? form.p.ratio : form.ratio), (v) => { if (form.p) form.p.ratio = v; else form.ratio = v; drawShot(); });
  const openTopic = (s, p, photoOnly) => {
    const editing = Boolean(s); form = { s: s || { name: '', ...blank() }, p, editing, photoOnly, ratio: 3 / 4 }; const f = form;
    $('topicWords').hidden = Boolean(photoOnly); $('tName').value = f.s.name; $('tGoal').value = f.s.goal; $('tZoom').value = f.s.crop.zoom;
    $('tNames').hidden = editing; drawNames();
    drawRatios();
    drawShot(); open($('topicDlg'), !editing ? '주제 추가' : photoOnly ? '사진 고치기' : '주제 고치기', editing); trimmer.mount(f.s, (box) => $('tTrim').append(box));
  };
  $('tName').oninput = () => { const v = $('tName').value.trim(); if (!form.editing || v) form.s.name = v; [...$('tNames').children].forEach((b) => b.setAttribute('aria-pressed', b.textContent === v)); draw(); };
  $('tGoal').oninput = () => { form.s.goal = $('tGoal').value.trim(); draw(); };
  $('tZoom').oninput = () => { form.s.crop.zoom = Number($('tZoom').value); drawShot(); };
  let target = null; // 고르기를 누른 주제. 기다리는 동안 창을 닫아도 그 주제에 넣는다
  $('tPick').onclick = () => { target = form; Wait.pick($('fOne')); };
  const take = async (s, file) => { const media = await load(file, 1200); await Wait.calm(); Object.assign(s, media, { crop: blank().crop }); if (s.clip) Trim.start(s.clip); };
  $('fOne').onchange = () => Wait.run(async () => {
    const file = $('fOne').files[0], f = target || form; $('fOne').value = ''; if (!file || !f) return;
    try { await take(f.s, file); } catch { if (form === f) $('tPick').textContent = '열 수 없는 파일이에요. 다시 골라주세요'; return; }
    // 사진이 없던 주제에 사진을 넣으면 쪽지 아래에 놓는다
    if (!f.p && !(form === f && !f.editing)) { const n = list().find((i) => i.s === f.s); if (n) { f.p = photoFor(f.s, shapeOf(f.s.img)); Object.assign(f.p, { x: limit(n.x + 40, 0, W), y: limit(n.y - 150, 0, H) }); list().splice(list().indexOf(n), 0, f.p); } }
    if (form !== f) { if (!$('free').hidden) commit(); return; }
    if (!f.editing) f.ratio = shapeOf(f.s.img);
    $('tZoom').value = 1; drawRatios(); drawShot(); trimmer.mount(f.s, (box) => $('tTrim').append(box));
  });
  $('tClear').onclick = () => { const { img, thumb, url, clip, crop } = blank(); Object.assign(form.s, { img, thumb, url, clip, crop }); if (form.editing) { state.free.items = list().filter((i) => i !== form.p); form.p = null; } trimmer.mount(null); drawShot(); };
  const spot = () => ({ x: W * (0.3 + Math.random() * 0.4), y: H * (0.28 + Math.random() * 0.44) });
  const photoFor = (s, ratio) => Free.make('photo', { s, ratio, ...spot(), k: 0.95, r: (Math.random() - 0.5) * 0.14 });
  let pan = null;
  $('tShot').onpointerdown = (e) => { const r = $('tShot').getBoundingClientRect(); pan = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, crop: { ...form.s.crop } }; $('tShot').setPointerCapture(e.pointerId); };
  $('tShot').onpointermove = (e) => {
    if (!pan) return; const { img, crop } = form.s, k = Math.max(pan.w / img.width, pan.h / img.height) * crop.zoom, to = (v, d, room) => (room < 1 ? v : limit(v - d / room, 0, 1));
    crop.x = to(pan.crop.x, e.clientX - pan.x, img.width * k - pan.w); crop.y = to(pan.crop.y, e.clientY - pan.y, img.height * k - pan.h); drawShot();
  };
  $('tShot').onpointerup = $('tShot').onpointercancel = () => { pan = null; };
  $('topicDlg').querySelector('form').onsubmit = () => {
    const { s, ratio } = form, at = spot(); s.name ||= '주제';
    if (s.img) { add(photoFor(s, ratio)); Object.assign(at, { x: by(sel).x - 40, y: by(sel).y + 150 }); }
    add(Free.make('note', { s, ...at, k: 1, r: -0.02 })); told();
  };
  $('topicDlg').onclose = () => { form = null; trimmer.mount(null); commit(); };
  $('fMany').onchange = () => Wait.run(async () => {
    const files = [...$('fMany').files]; $('fMany').value = ''; let bad = 0, mine = null; if (!files.length) return;
    let idle = true; addEventListener('pointerdown', () => { idle = false; }, { once: true, capture: true });
    for (const [n, file] of files.entries()) {
      Wait.say(n, files.length);
      const s = { name: '', ...blank() }; try { await take(s, file); } catch { bad++; continue; }
      const keep = sel; add(photoFor(s, shapeOf(s.img))); mine = sel; sel = keep; // 넣는 동안에는 고른 것과 아래 단추를 바꾸지 않는다
      if (!$('free').hidden) sync(); await new Promise((ok) => setTimeout(ok));
    }
    if ($('free').hidden) return; if (idle && files.length === 1 && mine) select(mine); // 여러 장이면 아래 단추가 갑자기 바뀌지 않게 고르지 않는다
    commit(); if (bad) toast(`열 수 없는 파일 ${bad}개는 뺐어요.`); else told();
  });

  // 글. 디자인마다 지금 쓴 글로 미리 보여준다
  let note = null, writing = false;
  const drawLooks = () => {
    const sample = note.text.trim() || '천천히, 꾸준히';
    [...$('tLooks').children].forEach((b) => {
      b.setAttribute('aria-pressed', b.value === note.look); const c = b.firstChild, ctx = c.getContext('2d'); c.width = 260; c.height = 200;
      const it = { ...note, id: 7, look: b.value, text: sample }, p = Type.pen(ctx, state.type, 'pen'), s = Free.size(p, it), k = Math.min(1.1, 220 / s.w, 150 / s.h);
      ctx.translate(130, 104); ctx.rotate(-0.03); ctx.scale(k, k); Free.item(p, it, s);
    });
    $('tInkName').textContent = note.look === 'tag' ? '이름표 색' : '글자색'; draw();
  };
  $('tLooks').append(...Object.entries(Free.LOOKS).map(([v, name]) => { const b = el('button', { type: 'button', value: v }, el('canvas'), name); b.onclick = () => { note.look = v; drawLooks(); }; return b; }));
  const openText = (it) => { writing = !it; note = it || { t: 'text', text: '', look: 'paper', color: INKS.먹색 }; $('tWords').value = note.text; drawInks(); drawLooks(); open($('textDlg'), it ? '글 고치기' : '글 추가', !writing); };
  $('tWords').oninput = () => { note.text = $('tWords').value; drawLooks(); };
  const drawInks = (() => { note = { color: INKS.먹색 }; return swatches($('tInks'), INKS, () => note.color, (c) => { note.color = c; drawLooks(); }); })();
  $('textDlg').querySelector('form').onsubmit = (e) => { if (!note.text.trim()) { e.preventDefault(); $('tWords').focus(); return; } add(Free.make('text', { ...note, text: note.text.trim(), k: 0.8, y: H * (0.35 + Math.random() * 0.3), r: -0.03 })); told(); };
  $('textDlg').onclose = () => { if (!writing && !note.text.trim()) state.free.items = list().filter((i) => i !== note); commit(); };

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
  const openSticker = (it) => { mark = it || null; hue = it ? it.color : null; showHue(); drawStickers(); open($('stickerDlg'), it ? '스티커 바꾸기' : '스티커 추가', Boolean(it)); };
  $('stickerDlg').onclose = commit;

  const drawBack = swatches($('fColors'), Board.COLORS, () => state.color, (c) => { state.color = c; draw(); });
  $('colorDlg').onclose = commit; $('fontDlg').onclose = commit;
  const drawFont = Type.panel($('fType'), () => {
    return { type: state.type, fallback: 'pen', parts: [['text', '글', true], ['name', '주제', true], ['goal', '목표', true]] };
  }, () => { clear(); draw(); });

  // ---------- 아래 단추 ----------
  const act = {
    topic() { openTopic(); }, photo() { Wait.pick($('fMany')); }, text() { openText(); }, sticker() { openSticker(); },
    color() { drawBack(); open($('colorDlg'), '배경 색상', true); }, font() { drawFont(); open($('fontDlg'), '글꼴', true); },
    tidy() { Free.tidy(list(), state); commit(); toast('사진을 가지런히 맞췄어요.', () => travel(past, next)); },
    close() { select(null); },
    edit() { const it = by(sel); if (it.t === 'text') openText(it); else if (it.t === 'sticker') openSticker(it); else openTopic(it.s, photoOf(it.s), !it.s.name); },
    // 복사, 순서, 제외도 고른 것 하나에만 한다
    copy() {
      const { id: _, role: __, ...own } = by(sel); Object.assign(own, { x: limit(own.x + 60, 0, W), y: limit(own.y + 60, 0, H) });
      if (own.s) { const { name, goal, label } = own.s; own.s = own.t === 'photo' ? { ...copyMedia(own.s), name: '', goal: '', clip: own.s.clip && { ...own.s.clip } } : { ...blank(), name, goal, label: { ...label } }; }
      add(Free.make(own.t, own)); commit();
    },
    front() { const it = by(sel); state.free.items = [...list().filter((i) => i !== it), it]; commit(); },
    behind() { const it = by(sel); state.free.items = [it, ...list().filter((i) => i !== it)]; commit(); },
    remove() {
      const it = by(sel); state.free.items = list().filter((i) => i !== it);
      if (it.t === 'photo' && it.s.name) { const { img, thumb, url, clip, crop } = blank(); Object.assign(it.s, { img, thumb, url, clip, crop }); } // 주제와 목표는 남긴다
      sel = null; commit(); toast('제외했어요.', () => travel(past, next));
    },
  };
  document.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => act[b.dataset.do](); });

  // ---------- 들어오고 나가기 ----------
  $('fDone').onclick = () => go('finish');
  hooks.enter = () => {
    select(null); const q = snap(); if (!base || sign(q) !== sign(base)) base = q; // 되돌리기는 나갔다 와도 이어진다
    fit(); sync(); fonts.then(() => { clear(); draw(); });
  };
  hooks.leave = () => { fingers.clear(); g = null; busy = false; clear(); drawColors(); drawType(); };
  hooks.trimmed = (s) => { // 되돌려도 고른 3초와 시작 장면이 어긋나지 않게 한다
    [...past, ...next, base].filter(Boolean).forEach((q) => q.items.forEach((o) => { if (o.s && o.s.clip && o.s.clip === s.clip) Object.assign(o.s, { img: s.img, url: s.url, thumb: s.thumb }); }));
    if (form && form.s === s) drawShot(); else draw();
  };
  window.Editor = { grip, select, by, get sel() { return sel; }, get view() { return view; } };
})();
