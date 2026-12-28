const $ = (id) => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const AREAS = ['일', '건강', '운동', '여행', '돈', '사랑', '가족', '친구', '배움', '취미', '쉼', '집'];
const MAX = 10, MIN = 3;
const YEAR = Core.defaultYear(new Date()) + 1; // 정산하는 해의 다음 해
const state = { words: {}, type: Type.blank(), style: 'scrap', color: Board.COLORS.크랜베리, chosen: [], own: [], slots: {}, free: null, freeOn: false };
// 자유 배치 화면(editor.js)이 끼워 넣는 일
const hooks = { enter() {}, leave() {}, trimmed() {} };
const blank = () => ({ goal: '', img: null, thumb: null, url: null, clip: null, crop: { x: 0.5, y: 0.5, zoom: 1 }, label: { x: null, y: null, size: 1 } });
const slot = (name) => (state.slots[name] ||= { name, ...blank() });
// 자유 배치에서 더한 주제도 자리가 있으면 다른 모양에 함께 나온다
const extras = () => (state.free ? state.free.items.filter((i) => i.t === 'note' && i.s.extra).map((i) => i.s) : []);
const items = () => [...state.chosen.map(slot), ...extras()].slice(0, MAX);
const isFree = () => state.style === 'scrap' && state.freeOn;
const isFull = (s) => Boolean(s.img || s.goal);
const todo = (s) => !s.goal; // 목표가 아직 없는 칸
// 기본 문구. 고친 것만 state.words에 담는다
const DEFAULTS = (style) => ({ title: style === 'sheet' ? `${YEAR} 내년 예산서` : `${YEAR} 내년 예산`, line: '마음을 쓸 곳', total: '내 마음 전부', stamp: '승인' });
const words = () => ({ ...DEFAULTS(state.style), ...state.words });
const board = (fixed) => ({ ...words(), type: state.type, style: state.style, color: state.color, items: items(), free: isFree() && !fixed ? state.free.items : null });
let toastTimer;
const hideToast = () => { $('toast').hidden = true; };
// undo를 주면 '되돌리기'를 함께 보여준다. 창이 열려 있으면 창 위에 띄운다
const toast = (t, undo) => {
  $('toast').replaceChildren(t); $('toast').hidden = false; ($('fill').open ? $('fill') : document.body).append($('toast'));
  if (undo) { const b = el('button', { type: 'button', textContent: '되돌리기' }); b.onclick = () => { hideToast(); undo(); }; $('toast').append(b); }
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, undo ? 7000 : 3500);
};

// ---------- 화면 이동 ----------
const show = (name) => {
  if (state.chosen.length < MIN) name = 'areas';
  hideToast();
  document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== name; });
  document.querySelector('.brand').hidden = name === 'free';
  if (name === 'free') hooks.enter(); else hooks.leave();
  if (name === 'areas') drawChips();
  if (name === 'board') { saved = false; drawBoard(); }
  if (name === 'finish') finish(); else if (name !== 'saved') making = null;
  if (name !== 'finish') $('resultVid').pause();
};
const trail = Trail({ name: 'areas' }, (s) => { if ($('fill').open) $('fill').close(); show(s.name); });
const go = (name) => trail.go({ name });
document.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => trail.back({ name: b.dataset.to }); });
// 다른 화면에서 들어온 것이면 그 화면으로 돌아간다. 정산을 끝내고 온 경우 완성한 콜라주가 그대로 남아 있을 수 있다
$('home').onclick = () => { if (document.referrer && history.length > trail.depth() + 1) history.go(-1 - trail.depth()); else location.href = '../index.html'; };
$('toBoard').onclick = () => go('board');
// 빈 곳을 누르면 키패드를 내린다
document.addEventListener('pointerdown', (e) => { const a = document.activeElement; if (a && a.matches('input,textarea') && !e.target.closest('button,input,textarea,label,a')) a.blur(); });

// ---------- 영역 고르기 ----------
const drawChips = () => {
  $('chips').replaceChildren(...[...AREAS, ...state.own].map((name) => {
    const b = el('button', { type: 'button', textContent: name });
    b.setAttribute('aria-pressed', state.chosen.includes(name));
    b.onclick = () => {
      if (state.chosen.includes(name)) state.chosen = state.chosen.filter((n) => n !== name);
      else if (state.chosen.length >= MAX) return toast('10개까지 고를 수 있어요. 하나를 빼고 골라주세요.');
      else state.chosen.push(name);
      b.setAttribute('aria-pressed', state.chosen.includes(name)); count();
    };
    return b;
  }));
  count();
};
const count = () => { const n = state.chosen.length; $('toBoard').disabled = n < MIN; $('toBoard').textContent = n < MIN ? `${MIN - n}개 더 골라주세요` : `${n}개로 시작하기`; };
$('own').onsubmit = (e) => {
  e.preventDefault(); const name = $('ownName').value.trim(); if (!name) return;
  if (!AREAS.includes(name) && !state.own.includes(name)) state.own.push(name);
  if (!state.chosen.includes(name)) { if (state.chosen.length >= MAX) toast('추가했어요. 10개까지만 고를 수 있어서 아직 선택되지 않았어요.'); else state.chosen.push(name); }
  $('ownName').value = ''; $('ownName').blur(); drawChips();
};

// ---------- 보드 ----------
let cells = [], frame = 0;
const paint = () => { if (isFree()) syncFree(); cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { cells = Board.render($('canvas'), board(), { scale: 0.7, guide: true }); }); };
// 설정은 탭으로 나눠 하나씩 보여준다
Tabs($('tabs'), document.querySelectorAll('[data-tab]'), () => { $('side').scrollTop = 0; });
const drawBoard = () => {
  const list = items(), empty = list.find(todo), n = list.filter((s) => !todo(s)).length;
  $('ask').textContent = empty ? (empty.img ? `${empty.name} 목표를 적어주세요` : `${empty.name} 칸을 채워주세요`) : '모든 칸을 채웠어요';
  $('left').textContent = empty ? `${list.length}칸 중 ${n}칸 채웠어요. 칸을 눌러도 채울 수 있어요.` : '칸을 누르면 언제든 고칠 수 있어요.';
  $('next').textContent = empty ? (empty.img ? `${empty.name} 목표 적기` : `${empty.name} 채우기`) : '완성하기';
  $('next').onclick = () => (empty ? openFill(empty) : go('finish'));
  $('slots').replaceChildren(...list.map((s) => {
    const pic = el('span', { textContent: s.img ? '' : isFull(s) ? '글' : '+' }); if (s.img) pic.style.backgroundImage = `url(${s.thumb})`;
    const b = el('button', { type: 'button', className: s === empty ? 'now' : '' }, pic, s.name); b.setAttribute('aria-label', `${s.name} ${isFull(s) ? '고치기' : '채우기'}`); b.onclick = () => openFill(s); return b;
  }));
  $('skip').hidden = !empty || !list.some(isFull);
  $('bulk').hidden = !list.some((s) => !s.img);
  $('bulk').textContent = list.some((s) => s.img) ? '사진 추가하기' : '사진 가져오기';
  paint();
};
// 고른 영역과 자유 배치를 맞춘다. 새로 고른 영역은 더하고, 고르지 않은 영역은 뺀다
const seedCells = () => Board.render(el('canvas'), board(true), { scale: 0.05 });
const syncFree = () => {
  if (!state.free) { state.free = { hidden: [], items: [] }; state.free.items = Free.seed(board(true), seedCells()); return; }
  const { free } = state, list = state.chosen.map(slot);
  free.items = free.items.filter((i) => !i.s || i.s.extra || !i.s.name || list.includes(i.s));
  free.hidden = free.hidden.filter((n) => state.chosen.includes(n));
  list.filter((s) => !free.hidden.includes(s.name) && !free.items.some((i) => i.s === s)).forEach((s, n) => addTopic(s, n));
};
const addTopic = (s, n = 0) => {
  const at = () => 0.32 + Math.random() * 0.36;
  const ph = Free.make('photo', { s, ratio: s.img && s.img.width > s.img.height ? 4 / 3 : 3 / 4, x: Board.W * at(), y: Board.H * at() + n * 40, k: 0.95, r: (Math.random() - 0.5) * 0.14 });
  const note = Free.make('note', { s, of: ph.id, x: ph.x - 40, y: ph.y + 150, k: 0.9, r: -0.02 });
  state.free.items.push(ph, note); return ph;
};
const pressed = (box, on) => [...box.children].forEach((b) => b.setAttribute('aria-pressed', b.value === on));
$('styles').append(...Object.entries(Board.STYLES).map(([id, [name]]) => { const b = el('button', { type: 'button', value: id, textContent: name }); b.onclick = () => { state.style = id; pressed($('styles'), id); drawLayout(); drawWords(); drawType(); paint(); }; return b; }));
// 색 고르기. 정해 둔 색 옆에서 원하는 색을 직접 고를 수도 있다. 돌려주는 함수는 고른 색을 다시 표시한다
const swatches = (box, colors, get, set) => {
  const own = el('input', { type: 'color' }), custom = el('label', { className: 'custom' }, own, '직접 선택');
  const list = el('div', { className: 'dots' }, ...Object.entries(colors).map(([name, c]) => { const b = el('button', { type: 'button', value: c, title: name }); b.setAttribute('aria-label', name); b.style.setProperty('--c', c); b.onclick = () => { set(c); draw(); }; return b; }));
  const draw = () => { const c = get(); pressed(list, c); own.value = c; custom.classList.toggle('on', !Object.values(colors).includes(c)); };
  own.oninput = () => { set(own.value); draw(); };
  box.replaceChildren(list, custom); draw(); return draw;
};
const drawColors = swatches($('colors'), Board.COLORS, () => state.color, (c) => { state.color = c; paint(); });
pressed($('styles'), state.style);
// 스크랩북은 정해진 배치와 자유 배치 중에 고른다. 자유 배치에서 바꾼 것은 정해진 배치로 돌아가도 남아 있다
const drawLayout = () => { $('layout').hidden = state.style !== 'scrap'; pressed($('layouts'), state.freeOn ? 'free' : 'fixed'); $('toFree').hidden = !state.freeOn; $('canvas').setAttribute('aria-label', isFree() ? '보드 미리보기. 누르면 배치를 고칠 수 있어요' : '보드 미리보기. 칸을 누르면 채울 수 있어요'); };
$('layouts').children[0].onclick = () => { state.freeOn = false; drawLayout(); drawType(); paint(); };
$('layouts').children[1].onclick = () => { if (state.freeOn) return; state.freeOn = true; drawLayout(); drawType(); go('free'); };
$('toFree').onclick = () => go('free');
const WORDS = ['title', 'line', 'total', 'stamp'];
const drawWords = () => {
  const w = words(); WORDS.forEach((k) => { $(k).value = w[k]; });
  document.querySelectorAll('.onlySheet').forEach((d) => { d.hidden = state.style !== 'sheet'; });
  $('wordsReset').hidden = !Object.keys(state.words).length;
};
WORDS.forEach((k) => {
  $(k).oninput = () => { state.words[k] = $(k).value.trim(); $('wordsReset').hidden = false; drawType(); paint(); };
  $(k).onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $(k).blur(); };
});
$('wordsReset').onclick = () => { state.words = {}; drawWords(); drawType(); paint(); };
// 보드에 나오는 글자만 고를 수 있게 한다. 합계 글자는 늘 나온다
const drawType = Type.panel($('type'), () => {
  const w = words(), sheet = state.style === 'sheet';
  return { type: state.type, fallback: Board.FONT[state.style], parts: [['title', '제목', true, w.title], ['line', '한마디', state.style === 'scrap', w.line], ['name', '영역 이름', true, 1], ['goal', '목표', true, 1], ['text', '넣은 글', true, isFree() && state.free && state.free.items.some((i) => i.t === 'text' && !i.key)], ['total', '합계', true, sheet], ['stamp', '도장', true, sheet && w.stamp]].filter((p) => p[3]).map((p) => p.slice(0, 3)) };
}, () => paint());
drawWords();
drawLayout();
$('canvas').onclick = (e) => {
  if (isFree()) return go('free');
  const r = $('canvas').getBoundingClientRect(), x = (e.clientX - r.left) * Board.W / r.width, y = (e.clientY - r.top) * Board.H / r.height;
  const i = cells.findIndex((c) => { const h = c.hit || c; return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h; });
  if (i >= 0) openFill(items()[i]);
};

// ---------- 사진과 영상: 기기 안에서만 읽는다 ----------
const shrink = (img, max) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = el('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; };
const thumbOf = (img) => shrink(img, 160).toDataURL('image/jpeg', 0.8);
const load = async (file, max = 1800) => {
  if (Clip.isVideo(file)) { const v = await Trim.read(file); return { ...v, thumb: thumbOf(v.img) }; }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return { img: shrink(img, max), thumb: thumbOf(img), url: null, clip: null };
  } finally { URL.revokeObjectURL(url); }
};
const put = async (s, file) => {
  try {
    const next = await load(file), { clip, url } = s;
    Object.assign(s, next, { crop: blank().crop });
    if (now === s) showTrim();
    if (clip) { Trim.release(clip); URL.revokeObjectURL(url); }
    if (s.clip) Trim.start(s.clip);
    return true;
  } catch { return false; }
};
$('skip').onclick = () => go('finish');
$('bulk').onclick = () => $('many').click();
$('many').onchange = async () => {
  const files = [...$('many').files]; $('many').value = ''; const free = items().filter((s) => !s.img); let bad = 0, i = 0;
  for (const f of files) { if (i >= free.length) break; if (await put(free[i], f)) i++; else bad++; }
  drawBoard();
  if (bad) toast(`열 수 없는 파일 ${bad}개는 뺐어요.`); else if (files.length > free.length) toast(`빈칸 ${free.length}개만큼만 넣었어요.`);
};

// ---------- 칸 채우기 ----------
let now = null;
// 영상이면 쓸 3초를 고르게 한다
const trimmer = Trim.trimmer(() => {}, (s) => { s.thumb = thumbOf(s.img); if (now) drawCrop(); if (!$('board').hidden && !now) drawBoard(); hooks.trimmed(s); });
$('trimHost').append(trimmer.box);
const showTrim = () => trimmer.mount(now, (box) => $('trimHost').append(box));
// 보드에서 이 칸만 잘라 그대로 보여준다. 보드와 언제나 똑같이 보인다
const cellNow = () => cells[items().indexOf(now)];
const movable = () => state.style !== 'sheet' && !isFree() && isFull(now);
let cropFrame = 0;
const drawCropSoon = () => { cancelAnimationFrame(cropFrame); cropFrame = requestAnimationFrame(() => { if (now) drawCrop(); }); };
const drawCrop = () => {
  const c = $('crop'), old = cellNow(); if (!old) return;
  const k = 800 / Math.max(old.w, old.h);
  cells = Board.render(c, board(true), { scale: k, guide: true, part: old });
  const cell = cellNow(), l = cell.label;
  if (movable() && l) { const ctx = c.getContext('2d'); ctx.setLineDash([10, 8]); ctx.lineWidth = 3 / k * 1.2; ctx.strokeStyle = '#fff'; ctx.strokeRect(l.x - 6, l.y - 6, l.w + 12, l.h + 12); ctx.lineDashOffset = 9; ctx.strokeStyle = '#8e0a1e'; ctx.strokeRect(l.x - 6, l.y - 6, l.w + 12, l.h + 12); }
  $('pick').textContent = now.clip ? '영상 바꾸기' : now.img ? '사진 바꾸기' : '사진·영상 고르기'; $('zoomRow').hidden = !now.img; $('sizeRow').hidden = !movable();
  $('clear').textContent = now.clip ? '영상 제외' : '사진 제외'; $('clear').hidden = !now.img; $('labelReset').hidden = !movable() || (now.label.x == null && now.label.y == null && now.label.size === 1);
  $('zoomName').textContent = now.clip ? '영상 크기' : '사진 크기';
  $('tip').textContent = isFree() && isFull(now) ? "자리와 크기는 '모양' 탭의 '배치 고치기'에서 바꿀 수 있어요." : state.style === 'sheet' ? (now.img ? `${now.clip ? '영상' : '사진'}을 끌어 옮길 수 있어요. 글자 자리는 스크랩북과 꽉 찬 사진에서 바꿀 수 있어요.` : '사진과 목표를 넣어주세요.') : movable() ? `점선 안의 글자를 끌면 글자가${now.clip ? ', 영상을 끌면 영상이' : now.img ? ', 사진을 끌면 사진이' : ''} 움직여요.` : '사진과 목표를 넣어주세요.';
};
const following = () => { const list = items(), i = list.indexOf(now); return [...list.slice(i + 1), ...list.slice(0, i)].find(todo); };
const openFill = (s) => {
  cancelAnimationFrame(frame); cells = Board.render(el('canvas'), board(true), { scale: 0.05, guide: true });
  now = s; $('fName').textContent = s.name; $('goal').value = s.goal; $('zoom').value = s.crop.zoom; $('size').value = s.label.size;
  drawCrop(); label(); if (!$('fill').open) trail.open($('fill')); showTrim(); document.querySelector('.scroll').scrollTop = 0;
};
const label = () => { const n = following(); $('nextSlot').textContent = n ? `다음 칸: ${n.name}` : '완료'; };
$('goal').oninput = () => { hideToast(); now.goal = $('goal').value.trim(); drawCropSoon(); };
$('fForm').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); if (!e.isComposing) e.target.blur(); } };
$('pick').onclick = () => $('one').click();
$('one').onchange = async () => { const f = $('one').files[0], s = now; $('one').value = ''; if (!f) return; hideToast(); if (!await put(s, f)) return toast('이 파일은 열 수 없어요. 다른 사진이나 영상을 골라주세요.'); if (now === s) { $('zoom').value = 1; drawCrop(); } drawBoard(); };
$('zoom').oninput = () => { now.crop.zoom = Number($('zoom').value); drawCropSoon(); };
$('size').oninput = () => { now.label.size = Number($('size').value); drawCropSoon(); };
$('labelReset').onclick = () => { now.label = blank().label; $('size').value = 1; drawCrop(); };
// 글자의 지금 자리를 칸 안의 0~1 위치로 바꾼다
const labelAt = () => { const l = cellNow().label; const f = (p, from, room) => (room < 1 ? 0.5 : (p - from) / room); return { x: f(l.x, l.from.x, l.room.x), y: f(l.y, l.from.y, l.room.y), room: l.room }; };
const clamp = (v) => Math.min(1, Math.max(0, v));
let drag = null;
$('crop').onpointerdown = (e) => {
  if (!isFull(now)) return;
  const c = $('crop'), r = c.getBoundingClientRect(), cell = cellNow(), k = cell.w / r.width, l = cell.label;
  const x = cell.x + (e.clientX - r.left) * k, y = cell.y + (e.clientY - r.top) * k, m = 8 * k; // 잡기 쉽게 조금 넓게
  const onLabel = movable() && l && x > l.x - m && x < l.x + l.w + m && y > l.y - m && y < l.y + l.h + m;
  if (!onLabel && !now.img) return;
  drag = { x: e.clientX, y: e.clientY, k, w: r.width, h: r.height, label: onLabel ? labelAt() : null, crop: { ...now.crop } }; c.setPointerCapture(e.pointerId);
};
$('crop').onpointermove = (e) => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.label) { const { x, y, room } = drag.label; now.label.x = room.x < 1 ? x : clamp(x + dx * drag.k / room.x); now.label.y = room.y < 1 ? y : clamp(y + dy * drag.k / room.y); }
  else {
    const k = Math.max(drag.w / now.img.width, drag.h / now.img.height) * now.crop.zoom, at = (start, d, room) => (room < 1 ? start : clamp(start - d / room));
    now.crop.x = at(drag.crop.x, dx, now.img.width * k - drag.w); now.crop.y = at(drag.crop.y, dy, now.img.height * k - drag.h);
  }
  drawCropSoon();
};
$('crop').onpointerup = $('crop').onpointercancel = () => { drag = null; };
$('crop').onclick = () => { if (!isFull(now)) $('one').click(); };
$('crop').onkeydown = (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !movable()) return;
  e.preventDefault(); const l = labelAt(); now.label.x = clamp(l.x + d[0] * 0.05); now.label.y = clamp(l.y + d[1] * 0.05); drawCrop();
};
$('clear').onclick = () => {
  const s = now, old = { ...s }, { img, thumb, url, clip, crop } = blank(); Object.assign(s, { img, thumb, url, clip, crop }); openFill(s); // 목표는 남긴다
  toast(`${s.name} ${old.clip ? '영상' : '사진'}을 제외했어요.`, () => { Object.assign(s, { img: old.img, thumb: old.thumb, url: old.url, clip: old.clip, crop: old.crop }); if (now === s) openFill(s); else drawBoard(); });
};
$('nextSlot').onclick = () => { const n = following(); if (n) { drawBoard(); openFill(n); } else $('fill').close(); };
$('fill').onclose = () => { now = null; showTrim(); document.body.append($('toast')); drawBoard(); };

// ---------- 완성 ----------
let result = null, still = null; // result: 저장할 것(이미지나 영상), still: 이미지
let making = null; // 지금 만들고 있는 차례. 화면을 떠나면 그만둔다
const pack = (blob, ext) => { const name = `내년예산-${YEAR}.${ext}`; return { blob, name, url: URL.createObjectURL(blob), file: new File([blob], name, { type: blob.type }) }; };
const say = (t) => { $('note').textContent = t; };
const ready = (moving) => {
  const viaShare = canShare(result); $('save').disabled = false; $('save').textContent = moving ? '영상 저장' : '이미지 저장'; $('stillSave').hidden = !moving;
  say(viaShare ? `열리는 창에서 '${moving ? '비디오' : '이미지'} 저장'을 누르면 사진 앱에 들어가요.` : moving ? '3초 영상으로 저장돼요.' : '');
};
const finish = async () => {
  if (saved) { if (result !== still) $('resultVid').play().catch(() => {}); return; } // 저장하고 되돌아왔으면 그대로 보여준다
  const mine = making = {}, alive = () => making === mine, list = isFree() ? [...new Set(state.free.items.filter((i) => i.t === 'photo').map((i) => i.s))] : items(), clips = list.flatMap((s, i) => (s.clip ? [[i, s.clip]] : []));
  $('resultVid').hidden = true; $('resultVid').removeAttribute('src'); $('resultVid').load(); $('result').hidden = false; $('result').removeAttribute('src');
  new Set([result, still].filter(Boolean)).forEach((r) => URL.revokeObjectURL(r.url)); result = still = null;
  $('save').disabled = true; $('save').textContent = clips.length ? '영상 저장' : '이미지 저장'; $('stillSave').hidden = true; say('');
  $('doneTitle').textContent = clips.length ? '만들고 있어요' : `${YEAR}년도 예산`;
  await fonts; const c = el('canvas'), b = board(); Board.render(c, b);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)); if (!alive()) return;
  if (!blob) return say('이미지를 만들지 못했어요. 이전으로 돌아갔다가 다시 와 주세요.');
  result = still = pack(blob, 'jpg'); $('result').src = still.url;
  let failed = false;
  if (clips.length) {
    try {
      const video = await Trim.make(clips, b.free ? Free.film(b, (s) => list.indexOf(s)) : (to, moving) => Board.render(to, { ...b, items: list.map((s, i) => (moving[i] ? { ...s, img: moving[i] } : s)) }), alive, say);
      if (!video || !alive()) return;
      result = pack(video, 'mp4'); $('resultVid').src = result.url; $('resultVid').hidden = false; $('result').hidden = true; $('resultVid').play().catch(() => {});
    } catch { if (!alive()) return; failed = true; }
  }
  $('doneTitle').textContent = `${YEAR}년도 예산`; ready(result !== still);
  if (failed) say('이 브라우저에서는 움직이는 보드를 만들지 못했어요. 이미지로는 저장할 수 있어요.');
};
// 아이폰은 내려받으면 파일 앱에 들어가므로, 사진 앱에 넣을 수 있는 공유 창을 연다. 아이패드는 Mac으로 표시된다
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let saved = false;
// 저장이 끝나면 마무리 화면으로 간다
const finished = (text) => { saved = true; $('savedNote').textContent = text; $('savedImg').src = still.url; go('saved'); };
const canShare = (r) => Boolean(isApple && navigator.canShare && navigator.canShare({ files: [r.file] }));
const save = async (r) => {
  if (!r) return;
  if (canShare(r)) { try { await navigator.share({ files: [r.file] }); finished(''); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = el('a', { href: r.url, download: r.name }); document.body.append(a); a.click(); a.remove();
  finished(r === still ? '저장을 시작했어요. 저장되지 않았으면 아래 이미지를 길게 눌러 저장하세요.' : '저장을 시작했어요.');
};
$('save').onclick = () => save(result);
$('stillSave').onclick = () => save(still);
$('reset').onclick = () => trail.open($('resetDlg'));
$('resetNo').onclick = () => $('resetDlg').close();
$('resetYes').onclick = () => { state.slots = {}; state.chosen = []; state.free = null; location.href = '../index.html'; };
// 아무것도 보관하지 않으므로, 저장 전에 닫으려 하면 한 번 묻는다
addEventListener('beforeunload', (e) => { if (!saved && (Object.values(state.slots).some(isFull) || (state.free && state.free.items.some((i) => i.t === 'sticker' || (i.s && isFull(i.s)))))) { e.preventDefault(); e.returnValue = ''; } });

const fonts = Promise.all(['pretendard', 'pen'].map(Type.load)).catch(() => {});
fonts.then(() => { if (!$('board').hidden) paint(); });
show('areas');
