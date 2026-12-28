// 보드 그리기. 미리보기와 저장 이미지가 같은 함수를 쓴다. 크기는 1080×1920 (9:16)
const Board = (() => {
  const W = 1080, H = 1920;
  const SANS = 'Pretendard, "Apple SD Gothic Neo", sans-serif'; // 빈칸 안내에만 쓴다
  const FONT = { scrap: 'pen', sheet: 'pretendard', photo: 'pretendard' }; // 고르기 전의 글꼴
  const HAND = { hand: true }, LIGHT = { heavy: false };
  const COLORS = { 크랜베리: '#8e0a1e', 초록: '#2e6f40', 하늘: '#add8e6', 크림: '#f3ead7', 먹색: '#1d1a1b' };
  // 바탕이 밝으면 어두운 글자, 어두우면 흰 글자
  const inkOn = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#24171a' : '#ffffff'; };
  // [윗줄 칸 수, 아랫줄 칸 수들]
  const ROWS = { 3: [1, [2]], 4: [2, [2]], 5: [2, [1, 2]], 6: [2, [2, 2]], 7: [2, [2, 3]], 8: [2, [2, 2, 2]], 9: [2, [2, 2, 3]], 10: [2, [2, 3, 3]] };
  const rng = (seed) => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
  const grid = (n, topH, from) => {
    const [top, rest] = ROWS[n], out = [];
    for (let i = 0; i < top; i++) out.push({ x: i * W / top, y: 0, w: W / top, h: topH, low: true });
    const h = (H - from) / rest.length;
    rest.forEach((c, r) => { for (let i = 0; i < c; i++) out.push({ x: i * W / c, y: from + r * h, w: W / c, h }); });
    return out;
  };
  const wrap = (ctx, text, width, max) => {
    const lines = []; let line = '';
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) { if (ctx.measureText(line + ch).width > width) { lines.push(line); line = ''; } line += ch; }
    }
    if (line) lines.push(line);
    return lines.length <= max ? lines : null;
  };
  // 들어갈 때까지 글자를 줄인다. p: Type.pen, key: 글자 종류
  const fitText = (p, key, text, size, width, max, opt) => {
    for (let s = size; s >= 18; s -= 2) { p.set(key, s, opt); const l = wrap(p.ctx, text, width, max); if (l) return { lines: l, size: s }; }
    p.set(key, 18, opt); return { lines: [text], size: 18 };
  };
  const cover = (ctx, item, x, y, w, h) => {
    const { img, crop } = item, iw = img.width, ih = img.height;
    const k = Math.max(w / iw, h / ih) * crop.zoom, sw = w / k, sh = h / k;
    ctx.drawImage(img, (iw - sw) * crop.x, (ih - sh) * crop.y, sw, sh, x, y, w, h);
  };
  const TINT = ['#f6c9c4', '#cfe3d2', '#cfe8f1', '#f3dfb5', '#dcd3ec', '#f7d5b9', '#d7dcc4', '#c9dfe0', '#f3cfdc', '#e6dcc8'];
  const fill = (ctx, item, i, x, y, w, h, guide) => {
    if (item.img) return cover(ctx, item, x, y, w, h);
    ctx.fillStyle = TINT[i % 10]; ctx.fillRect(x, y, w, h);
    if (!guide) return;
    ctx.fillStyle = '#24171a'; ctx.textAlign = 'center';
    const cy = y + h * 0.5;
    ctx.font = `500 110px ${SANS}`; ctx.fillText('+', x + w / 2, cy + 20);
    ctx.font = `800 ${w < 400 ? 34 : 42}px ${SANS}`; ctx.fillText(item.name, x + w / 2, cy + 84);
  };
  const torn = (ctx, x, y, w, h, rand, rough) => {
    const pts = []; const step = 26;
    const edge = (x1, y1, x2, y2, nx, ny) => { const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / step)); for (let i = 0; i < n; i++) { const j = (rand() - 0.5) * rough; pts.push([x1 + (x2 - x1) * i / n + nx * j, y1 + (y2 - y1) * i / n + ny * j]); } };
    edge(x, y, x + w, y, 0, 1); edge(x + w, y, x + w, y + h, 1, 0); edge(x + w, y + h, x, y + h, 0, 1); edge(x, y + h, x, y, 1, 0);
    ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath();
  };
  const shadow = (ctx, blur, a) => { ctx.shadowColor = `rgba(30,15,18,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = blur / 4; };
  const flat = (ctx) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };

  // 글자 덩어리를 칸 안에 놓는다. item.label: { x, y: 0~1 칸 안에서의 위치(null이면 기본 자리), size: 배율 }
  const place = (item, c, w, h, x, y, gap) => {
    const at = (pos, from, room, def) => (pos == null ? Math.min(from + Math.max(0, room), Math.max(from, def)) : from + pos * Math.max(0, room));
    const box = { x: at(item.label.x, c.x + gap, c.w - gap * 2 - w, x), y: at(item.label.y, c.y + gap, c.h - gap * 2 - h, y), w, h };
    c.label = { ...box, from: { x: c.x + gap, y: c.y + gap }, room: { x: c.w - gap * 2 - w, y: c.h - gap * 2 - h } };
    return box;
  };
  // 칸보다 커지지 않는 가장 큰 배율로 잰다
  const measure = (item, maxW, maxH, make) => { for (let k = item.label.size; ; k *= 0.93) { const m = make(k); if ((m.h <= maxH && m.w <= maxW) || k < 0.2) return m; } };
  const more = (size, base) => Math.max(0, size - base); // 기본보다 커진 만큼 자리를 넓힌다

  const scrap = (p, b, guide) => {
    const { ctx } = p, S = p.size;
    ctx.fillStyle = b.color; ctx.fillRect(0, 0, W, H);
    const wide = Math.min(930, 590 * Math.max(1, S('title'), S('line'))), base = b.title ? 58 : 100;
    const t = b.title && fitText(p, 'title', b.title, 142 * S('title'), wide, 1, HAND), s = b.line && fitText(p, 'line', b.line, base * S('line'), wide - 20, 1, HAND);
    const dt = t ? more(t.size, 142) * 0.6 : 0, ds = s ? more(s.size, base) * 0.8 : 0, grow = (dt + ds) / 2;
    const cells = grid(b.items.length, 700 - grow, 900 + grow);
    const tilt = [-1.6, 1.4, 1.2, -1.3, 1.6, -1.1, 1.3, -1.2, 1.1, -1.4];
    cells.band = grow;
    cells.forEach((c, i) => {
      const r = rng(i + 3), e = 16; c.tilt = tilt[i] * Math.PI / 180;
      ctx.save(); ctx.translate(c.x + c.w / 2, c.y + c.h / 2); ctx.rotate(c.tilt);
      shadow(ctx, 22, 0.35); ctx.fillStyle = '#fffdf8'; torn(ctx, -c.w / 2 - e, -c.h / 2 - e, c.w + e * 2, c.h + e * 2, r, 16); ctx.fill(); flat(ctx);
      torn(ctx, -c.w / 2 + 2, -c.h / 2 + 2, c.w - 4, c.h - 4, r, 8); ctx.clip();
      fill(ctx, b.items[i], i, -c.w / 2, -c.h / 2, c.w, c.h, guide);
      ctx.restore();
    });
    // 가운데 쪽지. 제목과 한마디를 모두 지우면 그리지 않는다
    if (b.title || b.line) {
    ctx.save(); ctx.translate(W / 2, 800); ctx.rotate(-1.5 * Math.PI / 180); shadow(ctx, 26, 0.4);
    ctx.fillStyle = '#fffdf8'; torn(ctx, -wide / 2 - 35, -118 - grow, wide + 70, 236 + grow * 2, rng(77), 20); ctx.fill(); flat(ctx);
    ctx.strokeStyle = '#cfe0ea'; ctx.lineWidth = 2; for (let y = -70 - grow; y < 110 + grow; y += 46) { ctx.beginPath(); ctx.moveTo(-wide / 2 - 5, y); ctx.lineTo(wide / 2 + 5, y); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.fillStyle = '#8e0a1e'; const ty = (b.line ? 26 : 46) - grow + dt; if (t) { p.set('title', t.size, HAND); p.text(t.lines[0], 0, ty); }
    ctx.fillStyle = '#24171a'; if (s) { p.set('line', s.size, HAND); p.text(s.lines[0], 0, b.title ? ty + 60 + ds : 34 - grow + ds); }
    ctx.fillStyle = 'rgba(173,216,230,.85)'; ctx.fillRect(-80, -142 - grow, 160, 44); ctx.restore();
    }
    // 영역 이름과 목표 쪽지
    cells.forEach((c, i) => {
      const it = b.items[i]; if (guide && !it.img && !it.goal) return;
      const pad = 22, { k, tag, tagW, tagH, g, bw, bh, w, h } = measure(it, c.w - 30, c.h - 40, (k) => {
        const tag = 28 * k * S('name'); p.set('name', tag); const tagW = ctx.measureText(it.name).width + 32 * k, tagH = tag * 1.57;
        const g = it.goal ? fitText(p, 'goal', it.goal, (c.w < 400 ? 50 : 62) * k * S('goal'), Math.min(c.w - 50, 470 * Math.max(1, k * S('goal'))) - pad * 2, 3, HAND) : null;
        let tw = 0; if (g) { p.set('goal', g.size, HAND); g.lines.forEach((l) => { tw = Math.max(tw, ctx.measureText(l).width); }); }
        const bw = g ? tw + pad * 2 : 0, bh = g ? g.lines.length * g.size * 0.94 + 30 : 0;
        return { k, tag, tagW, tagH, g, bw, bh, w: Math.max(tagW, bw + 10), h: tagH + (g ? bh - 6 : 0) };
      });
      const right = c.x + c.w > W - 5 && c.x > 5;
      const at = place(it, c, w, h, right ? W - w - 28 : c.x + 24, c.low ? c.h - 36 - h : c.y + (c.y === 900 + grow ? 24 : 14), 14);
      ctx.save(); ctx.translate(at.x + w / 2, at.y + h / 2); ctx.rotate((i % 2 ? 1 : -1) * 1.2 * Math.PI / 180); ctx.translate(-w / 2, -h / 2); shadow(ctx, 12, 0.3); ctx.textAlign = 'left';
      if (g) { ctx.fillStyle = '#fffdf8'; torn(ctx, 10, tagH - 6, bw, bh, rng(i + 40), 7); ctx.fill(); }
      ctx.fillStyle = '#8e0a1e'; ctx.fillRect(0, 0, tagW, tagH); flat(ctx);
      ctx.fillStyle = '#fff'; p.set('name', tag); p.text(it.name, 16 * k, tagH / 2 + tag * 0.36);
      if (g) { ctx.fillStyle = '#24171a'; p.set('goal', g.size, HAND); let ty = tagH + 8; g.lines.forEach((l) => { ty += g.size * 0.94; p.text(l, 10 + pad, ty - g.size * 0.12); }); }
      ctx.restore();
    });
    return cells;
  };

  const sheet = (p, b, guide) => {
    const { ctx } = p, S = p.size, n = b.items.length, st = S('stamp');
    const room = b.stamp ? 840 - 140 * st : 888; // 도장이 커지면 제목 자리가 준다
    const t = b.title && fitText(p, 'title', b.title, 76 * S('title'), room, 1), s = b.line && fitText(p, 'line', b.line, 34 * S('line'), room - 10, 1, LIGHT);
    const dt = t ? more(t.size, 76) * 0.8 : 0, ds = s ? more(s.size, 34) * 1.1 : 0;
    ctx.fillStyle = b.color; ctx.fillRect(0, 0, W, H);
    const head = Math.max(190 + dt + ds, b.stamp ? 30 + 140 * st : 0), foot = 104 + more(S('total'), 1) * 44, rh = Math.min(330, (1720 - head - foot) / n);
    const top = (H - head - foot - rh * n) / 2, bottom = H - top;
    ctx.fillStyle = '#fffaf0'; shadow(ctx, 30, 0.35);
    ctx.beginPath(); ctx.moveTo(50, top); for (let i = 0; i < 28; i++) { ctx.lineTo(50 + 35 * (i + 0.5), top - 16); ctx.lineTo(50 + 35 * (i + 1), top); }
    ctx.lineTo(1030, bottom); for (let i = 28; i > 0; i--) { ctx.lineTo(50 + 35 * (i - 0.5), bottom + 16); ctx.lineTo(50 + 35 * (i - 1), bottom); } ctx.closePath(); ctx.fill(); flat(ctx);
    ctx.textAlign = 'left'; ctx.fillStyle = '#24171a'; if (t) { p.set('title', t.size); p.text(t.lines[0], 96, top + 100 + dt); }
    if (s) { p.set('line', s.size, LIGHT); p.text(s.lines[0], 98, top + 152 + dt + ds); }
    const y0 = top + head, cells = [];
    ctx.strokeStyle = '#24171a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(96, y0); ctx.lineTo(984, y0); ctx.stroke();
    b.items.forEach((it, i) => {
      const y = y0 + i * rh, ph = rh - 28, pw = Math.min(ph * 1.15, 310);
      cells.push({ x: 96, y: y + 14, w: pw, h: ph, hit: { x: 50, y, w: 980, h: rh } });
      ctx.save(); ctx.beginPath(); ctx.rect(96, y + 14, pw, ph); ctx.clip();
      if (it.img) cover(ctx, it, 96, y + 14, pw, ph); else { ctx.fillStyle = TINT[i % 10]; ctx.fillRect(96, y + 14, pw, ph); if (guide) { ctx.fillStyle = '#24171a'; ctx.textAlign = 'center'; ctx.font = `500 70px ${SANS}`; ctx.fillText('+', 96 + pw / 2, y + rh / 2 + 24); } }
      ctx.restore();
      const tx = 96 + pw + 34, tw = 984 - tx; ctx.textAlign = 'left';
      let small, g, th;
      for (let k = 1; ; k *= 0.94) { // 줄 높이를 넘지 않게 줄인다
        small = fitText(p, 'name', it.name, Math.min(34, rh * 0.19) * S('name') * k, tw, 1).size;
        g = it.goal ? fitText(p, 'goal', it.goal, Math.min(54, rh * 0.28) * S('goal') * k, tw, rh > 200 ? 2 : 1) : null;
        th = small * 1.25 + (g ? g.lines.length * g.size * 1.22 : 0);
        if (th <= rh - 14 || k < 0.4) break;
      }
      let ty = y + (rh - th) / 2 + small * 0.95; p.set('name', small); ctx.fillStyle = '#8e0a1e'; p.text(it.name, tx, ty); ty += small * 0.25;
      if (g) { ctx.fillStyle = '#24171a'; p.set('goal', g.size); g.lines.forEach((l) => { ty += g.size * 1.22; p.text(l, tx, ty - g.size * 0.12); }); }
      ctx.strokeStyle = i === n - 1 ? '#24171a' : '#d9cfc0'; ctx.lineWidth = i === n - 1 ? 4 : 2; ctx.beginPath(); ctx.moveTo(96, y + rh); ctx.lineTo(984, y + rh); ctx.stroke();
    });
    const fy = bottom - 34; ctx.fillStyle = '#24171a'; p.set('total', 44 * S('total')); ctx.textAlign = 'left'; p.text('합계', 96, fy); if (b.total) { const w = 850 - ctx.measureText('합계').width, l = fitText(p, 'total', b.total, 44 * S('total'), w, 1); ctx.textAlign = 'right'; p.text(l.lines[0], 984, fy); }
    if (!b.stamp) return cells;
    ctx.save(); ctx.translate(966 - 70 * st, top + 22 + 70 * st); ctx.rotate(-0.2); ctx.scale(st, st); ctx.globalAlpha = 0.85; ctx.strokeStyle = ctx.fillStyle = '#b3122a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 70, 0, 7); ctx.stroke(); ctx.textAlign = 'center'; const mark = fitText(p, 'stamp', b.stamp, 52, 112, 1); p.text(mark.lines[0], 0, mark.size * 0.36); ctx.restore();
    return cells;
  };

  const photo = (p, b, guide) => {
    const { ctx } = p, S = p.size, base = b.title ? 38 : 60;
    const t = b.title && fitText(p, 'title', b.title, 82 * S('title'), 980, 1), s = b.line && fitText(p, 'line', b.line, base * S('line'), 960, 1, LIGHT);
    const dt = t ? more(t.size, 82) * 0.8 : 0, ds = s ? more(s.size, base) : 0, grow = (dt + ds) / 2;
    const y0 = 690 - grow, y1 = 860 + grow, cells = grid(b.items.length, y0, y1), g = 5, ink = inkOn(b.color);
    ctx.fillStyle = b.color; ctx.fillRect(0, 0, W, H);
    cells.forEach((c, i) => {
      const it = b.items[i], x = c.x + (c.x ? g : 0), w = c.w - (c.x ? g : 0) - (c.x + c.w < W - 5 ? g : 0), below = c.y > y1 + 1 ? g * 2 : 0, y = c.y + below, h = c.h - below;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); fill(ctx, it, i, x, y, w, h, guide);
      if (guide && !it.img && !it.goal) { ctx.restore(); return; }
      const m = measure(it, w - 36, h - 40, (k) => {
        const tag = 32 * k * S('name'), t = it.goal ? fitText(p, 'goal', it.goal, (c.w < 400 ? 46 : 60) * k * S('goal'), w - 48, 3) : null;
        p.set('name', tag); let tw = ctx.measureText(it.name).width;
        if (t) { p.set('goal', t.size); t.lines.forEach((l) => { tw = Math.max(tw, ctx.measureText(l).width); }); }
        return { tag, t, w: tw, h: tag * 1.2 + (t ? t.lines.length * t.size * 1.2 + 6 * k : 0) };
      });
      const cell = { x, y, w, h }, at = place(it, cell, m.w, m.h, x + 32, c.low ? y + h - m.h - 30 : y + 28, 18); c.label = cell.label;
      if (it.img) { const a = at.y - 110, z = at.y + m.h + 110, gr = ctx.createLinearGradient(0, a, 0, z), e = 110 / (z - a); gr.addColorStop(0, 'rgba(20,8,10,0)'); gr.addColorStop(e, 'rgba(20,8,10,.52)'); gr.addColorStop(1 - e, 'rgba(20,8,10,.52)'); gr.addColorStop(1, 'rgba(20,8,10,0)'); ctx.fillStyle = gr; ctx.fillRect(x, a, w, z - a); }
      ctx.fillStyle = it.img ? '#fff' : '#24171a'; ctx.textAlign = 'left'; p.set('name', m.tag); let ty = at.y + m.tag; p.text(it.name, at.x, ty); ty += m.tag * 0.2;
      if (m.t) { p.set('goal', m.t.size); m.t.lines.forEach((l) => { ty += m.t.size * 1.2; p.text(l, at.x, ty - m.t.size * 0.12); }); }
      ctx.restore();
    });
    ctx.fillStyle = ink; ctx.textAlign = 'center'; const ty = y0 + (b.line ? 82 : 114) + dt; if (t) { p.set('title', t.size); p.text(t.lines[0], W / 2, ty); }
    if (s) { p.set('line', s.size, LIGHT); p.text(s.lines[0], W / 2, b.title ? ty + 58 + ds : y0 + 106 + ds); }
    return cells;
  };
  const STYLES = { scrap: ['스크랩북', scrap], sheet: ['예산서', sheet], photo: ['꽉 찬 사진', photo] };
  // b: { title, line, total, stamp, color, type, style, items: [{ name, goal, img, crop, label }] }. guide: 빈칸에 + 표시. part: 이 부분만 그린다
  const render = (canvas, b, { scale = 1, guide = false, part = { x: 0, y: 0, w: W, h: H } } = {}) => {
    canvas.width = Math.round(part.w * scale); canvas.height = Math.round(part.h * scale); const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale); ctx.translate(-part.x, -part.y); ctx.imageSmoothingQuality = 'high'; ctx.textBaseline = 'alphabetic';
    const p = Type.pen(ctx, b.type, FONT[b.style]);
    if (b.free) { Free.paint(p, b, guide); return []; } // 자유 배치
    return STYLES[b.style][1](p, b, guide);
  };
  return { W, H, COLORS, FONT, STYLES, TINT, render, torn, rng, flat, cover, inkOn };
})();
