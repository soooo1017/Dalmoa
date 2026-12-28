// 자유 배치 그리기. 편집 화면, 미리보기, 저장 이미지가 같은 함수를 쓴다
// 놓은 것(item)은 가운데 자리 x·y, 배율 k, 기울기 r을 갖는다
//   photo: s(사진·영상을 담은 것), ratio   note: s(이름과 목표), of(함께 움직일 사진)
//   text: text 또는 key(제목·한마디는 문구 설정을 그대로 쓴다), look, color   sticker: kind, color
const Free = (() => {
  const { torn, rng, flat, cover, inkOn, TINT, W, H } = Board;
  const HAND = { hand: true }, PAPER = '#fffdf8';
  const LOOKS = { paper: '쪽지', tag: '이름표', plain: '글자만' };
  const soft = (ctx, blur, a) => { const t = ctx.getTransform(), k = Math.hypot(t.a, t.b); ctx.shadowColor = `rgba(30,15,18,${a})`; ctx.shadowBlur = blur * k; ctx.shadowOffsetY = blur / 4 * k; };
  const wrap = (p, text, max) => {
    const lines = [], wide = (t) => p.ctx.measureText(t).width;
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (wide(next) <= max) { line = next; continue; }
        if (line) lines.push(line);
        line = '';
        for (const ch of word) { if (line && wide(line + ch) > max) { lines.push(line); line = ''; } line += ch; } // 띄어쓰기 없이 긴 말
      }
      lines.push(line);
    }
    return { lines, w: Math.max(20, ...lines.map(wide)) };
  };
  const words = (it, b) => (it.key ? b[it.key] : it.text) || '';
  const part = (it) => it.key || 'text';
  const seen = (it, b) => it.t !== 'text' || Boolean(words(it, b));
  // 배율 1일 때의 크기
  const size = (p, it, b) => {
    if (it.t === 'photo') { const s = Math.sqrt(it.ratio); return { w: 400 * s, h: 400 / s }; }
    if (it.t === 'sticker') { const s = Stickers.box(it.kind); return { w: s.w * 2.4, h: s.h * 2.4 }; }
    if (it.t === 'note') {
      const tag = 28 * p.size('name'), goal = 62 * p.size('goal');
      p.set('name', tag); const tw = p.ctx.measureText(it.s.name).width + 32, th = tag * 1.57;
      p.set('goal', goal, HAND); const g = it.s.goal ? wrap(p, it.s.goal, 426 * Math.max(1, p.size('goal'))) : null;
      return { tag, goal, tw, th, g, w: Math.max(tw, g ? g.w + 54 : 0), h: th + (g ? g.lines.length * goal * 0.94 + 24 : 0) };
    }
    const tag = it.look === 'tag', px = (tag ? 60 : 100) * p.size(part(it)); p.set(part(it), px, HAND);
    const g = wrap(p, words(it, b), 1100), pad = tag ? 22 : it.look === 'plain' ? 8 : 40, lh = px * 0.98;
    return { px, g, pad, lh, w: g.w + pad * 2, h: g.lines.length * lh + pad * (it.look === 'paper' ? 1.2 : 0.8) };
  };
  // 가운데가 (0,0). img: 영상을 만들 때 쓸 장면
  const item = (p, it, b, s, { guide = false, img } = {}) => {
    const { ctx } = p, r = rng(it.id % 900 + 3), x = -s.w / 2, y = -s.h / 2;
    if (it.t === 'photo') {
      soft(ctx, 18, 0.36); ctx.fillStyle = PAPER; torn(ctx, x - 12, y - 12, s.w + 24, s.h + 24, r, 13); ctx.fill(); flat(ctx);
      ctx.save(); torn(ctx, x + 1, y + 1, s.w - 2, s.h - 2, r, 7); ctx.clip();
      if (it.s.img) cover(ctx, img ? { ...it.s, img } : it.s, x, y, s.w, s.h);
      else { ctx.fillStyle = TINT[it.id % 10]; ctx.fillRect(x, y, s.w, s.h); if (guide) { ctx.strokeStyle = '#24171a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.moveTo(0, -30); ctx.lineTo(0, 30); ctx.stroke(); } }
      ctx.restore();
    } else if (it.t === 'note') {
      ctx.textAlign = 'left'; soft(ctx, 11, 0.3);
      if (s.g) { ctx.fillStyle = PAPER; torn(ctx, x + 10, y + s.th - 6, s.g.w + 44, s.h - s.th + 6, r, 7); ctx.fill(); }
      ctx.fillStyle = '#8e0a1e'; ctx.fillRect(x, y, s.tw, s.th); flat(ctx);
      ctx.fillStyle = '#fff'; p.set('name', s.tag); p.text(it.s.name, x + 16, y + s.th / 2 + s.tag * 0.36);
      if (s.g) { ctx.fillStyle = '#24171a'; p.set('goal', s.goal, HAND); s.g.lines.forEach((l, i) => p.text(l, x + 32, y + s.th + 8 + s.goal * (0.94 * (i + 1) - 0.12))); }
    } else if (it.t === 'sticker') {
      ctx.save(); ctx.translate(x, y); ctx.scale(2.4, 2.4); Stickers.paint(ctx, it.kind, it.color, (c) => soft(c, 4, 0.35)); ctx.restore();
    } else {
      const tag = it.look === 'tag', paper = it.look === 'paper';
      if (tag) { soft(ctx, 11, 0.32); ctx.fillStyle = it.color; ctx.fillRect(x, y, s.w, s.h); flat(ctx); }
      if (paper) {
        soft(ctx, 20, 0.36); ctx.fillStyle = PAPER; torn(ctx, x, y, s.w, s.h, r, 15); ctx.fill(); flat(ctx);
        ctx.save(); ctx.clip(); ctx.strokeStyle = '#cfe0ea'; ctx.lineWidth = 1.6; for (let q = y + 34; q < y + s.h - 12; q += 34) { ctx.beginPath(); ctx.moveTo(x + 18, q); ctx.lineTo(x + s.w - 18, q); ctx.stroke(); } ctx.restore();
        ctx.fillStyle = 'rgba(173,216,230,.85)'; ctx.fillRect(-56, y - 17, 112, 32);
      }
      ctx.fillStyle = tag ? inkOn(it.color) : it.color; ctx.textAlign = 'center'; p.set(part(it), s.px, HAND);
      const top = y + (s.h - s.g.lines.length * s.lh) / 2; s.g.lines.forEach((l, i) => p.text(l, 0, top + s.lh * (i + 0.78)));
    }
  };
  const put = (p, it, b, opt) => {
    if (!seen(it, b)) return;
    const { ctx } = p; ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.r); ctx.scale(it.k, it.k); item(p, it, b, size(p, it, b), opt); ctx.restore();
  };
  const ground = (ctx, b) => { ctx.fillStyle = b.color; ctx.fillRect(0, 0, W, H); };
  const paint = (p, b, guide) => { ground(p.ctx, b); b.free.forEach((it) => put(p, it, b, { guide })); };
  // 영상: 움직이지 않는 것은 미리 겹쳐 그려 두고, 장면마다 영상이 든 사진만 새로 그린다
  // key(s): 영상 장면을 찾을 열쇠
  const film = (b, key) => {
    const sheets = [];
    const open = () => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; sheets.push({ c }); return Type.pen(ctx, b.type, 'pen'); };
    let p = open(); ground(p.ctx, b);
    for (const it of b.free) {
      if (it.t === 'photo' && it.s.clip) { sheets.push({ it }); p = null; } else { p ||= open(); put(p, it, b); }
    }
    return (to, moving) => {
      to.width = W; to.height = H; const ctx = to.getContext('2d'); ctx.imageSmoothingQuality = 'high'; const q = Type.pen(ctx, b.type, 'pen');
      for (const { c, it } of sheets) { if (c) ctx.drawImage(c, 0, 0); else put(q, it, b, { img: moving[key(it.s)] }); }
    };
  };

  let uid = 1;
  const make = (t, o) => ({ id: uid++, t, x: W / 2, y: H / 2, k: 1, r: 0, ...o });
  // 지금 스크랩북 배치를 그대로 옮긴다. cells: Board가 그린 칸
  const seed = (b, cells) => {
    const p = Type.pen(document.createElement('canvas').getContext('2d'), b.type, 'pen'), photos = [], notes = [];
    cells.forEach((c, i) => {
      const ph = make('photo', { s: b.items[i], ratio: c.w / c.h, x: c.x + c.w / 2, y: c.y + c.h / 2, r: c.tilt }); ph.k = c.w / size(p, ph, b).w;
      const l = c.label, n = make('note', { s: b.items[i], of: ph.id, r: (i % 2 ? 1 : -1) * 0.021 }), s = size(p, n, b);
      n.k = l ? Math.min(l.w / s.w, (c.w - 20) / s.w) : Math.min(1, (c.w - 40) / s.w);
      n.x = l ? l.x + l.w / 2 : c.x + 24 + s.w * n.k / 2; n.y = l ? l.y + l.h / 2 : c.y + c.h - 36 - s.h * n.k / 2;
      photos.push(ph); notes.push(n);
    });
    const { band } = cells;
    return [...photos, make('text', { key: 'title', look: 'paper', color: '#8e0a1e', y: 750, k: Math.min(1.42, 900 / size(p, { t: 'text', key: 'title', look: 'paper' }, b).w), r: -0.026 }),
      make('text', { key: 'line', look: 'paper', color: '#24171a', x: 560, y: 860 + (band || 0), k: 0.5, r: 0.018 }), ...notes];
  };
  // 사진을 빈틈없이 다시 맞춘다. 글은 제목만 가운데로 옮긴다
  const tidy = (list, b) => {
    const p = Type.pen(document.createElement('canvas').getContext('2d'), b.type, 'pen');
    const ps = list.filter((i) => i.t === 'photo'), n = ps.length, find = (k) => list.find((i) => i.key === k && seen(i, b)), title = find('title'), line = find('line');
    if (!n) return;
    const only = n === 1, band = title || line ? 200 : 0, mid = only ? 1660 : 800;
    if (title) Object.assign(title, { x: W / 2, y: mid - 50, r: -0.026 });
    if (line) Object.assign(line, { x: title ? 560 : W / 2, y: mid + (title ? 60 : 0), r: 0.018 });
    const up = n < 5 ? Math.floor(n / 2) : Math.round(n * 0.38);
    const zones = !band ? [[0, H, n]] : only ? [[0, 1450, 1]] : [[0, mid - band / 2, up], [mid + band / 2, H, n - up]];
    let i = 0;
    for (const [y0, y1, m] of zones) {
      const h = y1 - y0, rows = Math.max(1, Math.round(Math.sqrt(m * h / W / 1.15))); let left = m;
      for (let r = 0; r < rows; r++) {
        const c = Math.ceil(left / (rows - r)), cw = W / c, ch = h / rows; left -= c;
        for (let j = 0; j < c; j++, i++) {
          const ph = ps[i], side = i % 2 ? 1 : -1; Object.assign(ph, { ratio: cw / ch, x: (j + 0.5) * cw, y: y0 + (r + 0.5) * ch, r: side * (0.018 + (i % 3) * 0.004) }); ph.k = cw / size(p, ph, b).w;
          const o = list.find((q) => q.of === ph.id); if (!o) continue;
          const s = size(p, o, b); o.k = Math.min(1, Math.max(0.45, cw / 540), (cw - 40) / s.w, (ch - 40) / s.h); o.x = j * cw + 24 + s.w * o.k / 2; o.y = y0 + (r + 1) * ch - 30 - s.h * o.k / 2; o.r = -side * 0.02;
        }
      }
    }
  };
  return { LOOKS, size, item, paint, film, make, seed, tidy, seen, words, inkOn };
})();
