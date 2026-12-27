// 콜라주 그리기. 미리보기와 저장 이미지가 같은 함수를 쓴다
(function () {
  const W = 1080;
  const HEIGHT = { '9:16': 1920, '4:5': 1350 };
  const THEME = {
    full: { margin: 0, gap: 6 },
    frame: { margin: 54, gap: 26 },
  };
  const DARK = '#24171a';
  // 고르지 않았을 때의 바탕색. 글자색은 바탕색에 맞춰 정한다
  const DEFAULT = { full: '#8e0a1e', frame: '#ffffff' };
  const COLORS = [
    ['크랜베리', '#8e0a1e'], ['포레스트', '#2e6f40'], ['네이비', '#1f2f4d'], ['블랙', '#1c1a1b'],
    ['화이트', '#ffffff'], ['아이시 블루', '#add8e6'], ['크림', '#f5ecd7'], ['핑크', '#f4c6cf'], ['라벤더', '#cdc3e6'],
  ];
  const font = (weight, size) => `${weight} ${size}px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;

  const fit = (ctx, text, weight, size, max, min = 14) => {
    for (; size > min; size -= 1) {
      ctx.font = font(weight, size);
      if (ctx.measureText(text).width <= max) break;
    }
    ctx.font = font(weight, size);
    return size;
  };
  const wrap = (ctx, text, max) => {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > max) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  const drawPhoto = (ctx, item, x, y, w, h) => {
    if (!item.img) { ctx.fillStyle = item.blank; ctx.fillRect(x, y, w, h); return; }
    const r = Core.cropRect(item.w, item.h, w, h, item.crop);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(item.img, r.sx, r.sy, r.sw, r.sh, x, y, w, h);
    ctx.restore();
  };

  const overlay = (ctx, item, c) => {
    const pad = Math.max(16, c.w * 0.05);
    const max = c.w - pad * 2;
    const month = `${item.month + 1}월`;
    const size = Math.min(56, 34 + c.w * 0.024);
    ctx.font = font(800, size);
    let lines = [item.keyword ? `${month} ${item.keyword}` : month];
    if (ctx.measureText(lines[0]).width > max) lines = [month, item.keyword];
    const shade = size * 1.25 * lines.length + pad * 2.4;
    const g = ctx.createLinearGradient(0, c.y + c.h - shade, 0, c.y + c.h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.68)');
    ctx.fillStyle = g;
    ctx.fillRect(c.x, c.y + c.h - shade, c.w, shade);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    lines.forEach((t, i) => {
      fit(ctx, t, 800, size, max);
      ctx.fillText(t, c.x + pad, c.y + c.h - pad - (lines.length - 1 - i) * size * 1.25);
    });
  };

  // plan: Core.PLANS의 배치
  // data: { year, style, ratio, color, plan, keyword, phrase, items: [{ month, img|null, w, h, crop, keyword }] }
  const render = (canvas, data) => {
    const H = HEIGHT[data.ratio];
    const bg = data.color || DEFAULT[data.style];
    const ink = Core.inkOn(bg, DARK);
    const t = { ...THEME[data.style], bg, ink, title: bg === '#ffffff' ? DEFAULT.full : ink };
    const tall = H > 1500;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);

    // 연도는 항상 표시한다. 한 해 키워드는 있을 때만 자리를 차지한다
    const pad = tall ? 50 : 32;
    const yearSize = tall ? 104 : 80;
    const keySize = tall ? 54 : 44;
    const plan = data.plan || Core.PLANS[data.items.length][0];
    const inCell = Boolean(plan && plan.year); // 연도가 사진 한 칸 자리에 들어간다
    const top = inCell ? t.margin : pad * 2 + yearSize * 0.8 + (data.keyword ? keySize * 1.45 : 0);
    ctx.fillStyle = t.title; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(800, yearSize);
    if (!inCell) ctx.fillText(String(data.year), W / 2, pad + yearSize * 0.77);
    if (data.keyword && !inCell) {
      fit(ctx, data.keyword, 500, keySize, W - 120);
      ctx.fillText(data.keyword, W / 2, pad + yearSize * 0.8 + keySize * 1.25);
    }

    ctx.fillStyle = t.ink;
    let bottom = t.margin;
    if (data.phrase) {
      let size = tall ? 48 : 42;
      let lines;
      do { ctx.font = font(500, size); lines = wrap(ctx, data.phrase, W - 130); size -= 2; } while (lines.length > 2 && size > 22);
      size += 2;
      const lh = size * 1.4;
      const p = tall ? 44 : 28;
      bottom = lines.length * lh + p * 2;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, H - bottom + p + i * lh + size * 1.03));
    }

    const blank = bg === '#add8e6' ? '#ffffff' : '#add8e6';
    const caption = data.style === 'frame' ? (tall ? 56 : 44) : 0;
    const cells = Core.layout(plan, { x: t.margin, y: top, w: W - t.margin * 2, h: H - top - bottom }, t.gap, caption);
    if (inCell) {
      const c = cells.shift();
      const mid = c.y + (c.h - caption) / 2;
      ctx.fillStyle = t.title; ctx.textAlign = 'center';
      const size = fit(ctx, String(data.year), 800, Math.min(170, c.h * 0.4), c.w * 0.8);
      ctx.fillText(String(data.year), c.x + c.w / 2, mid + size * (data.keyword ? 0.12 : 0.36));
      if (data.keyword) {
        const small = fit(ctx, data.keyword, 500, size * 0.48, c.w * 0.84);
        ctx.fillText(data.keyword, c.x + c.w / 2, mid + size * 0.12 + small * 1.4);
      }
    }
    return cells.map((c, i) => {
      const item = data.items[i];
      const box = { x: c.x, y: c.y, w: c.w, h: c.h - caption, month: item.month };
      drawPhoto(ctx, { ...item, blank }, box.x, box.y, box.w, box.h);
      if (!item.img) {
        ctx.fillStyle = DARK; ctx.textAlign = 'center';
        fit(ctx, `${item.month + 1}월`, 800, 44, box.w);
        ctx.fillText(`${item.month + 1}월`, box.x + box.w / 2, box.y + box.h / 2 + 15);
      } else if (!caption) overlay(ctx, item, box);
      else {
        const text = `${item.month + 1}월${item.keyword ? ` ${item.keyword}` : ''}`;
        ctx.fillStyle = t.ink; ctx.textAlign = 'left';
        fit(ctx, text, 800, tall ? 40 : 34, c.w);
        ctx.fillText(text, c.x, c.y + c.h - 9);
      }
      return box;
    });
  };

  const fontsReady = () => Promise.all([500, 800].map((w) => document.fonts.load(`${w} 40px Pretendard`, '월2026'))).catch(() => {});
  window.Draw = { DEFAULT, COLORS, render, drawPhoto, fontsReady };
})();
