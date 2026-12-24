// 콜라주 그리기. 미리보기와 저장 이미지가 같은 함수를 쓴다
(function () {
  const W = 1080;
  const HEIGHT = { '9:16': 1920, '4:5': 1350 };
  const THEME = {
    full: { margin: 0, gap: 6 },
    frame: { margin: 54, gap: 26 },
  };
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

  // data: { year, style, ratio, keyword, phrase, items: [{ month, img|null, w, h, crop, keyword }] }
  const render = (canvas, data) => {
    const H = HEIGHT[data.ratio];
    // 색은 css/style.css의 변수에서 가져온다
    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(`--${data.style}-${name}`).trim();
    const t = { ...THEME[data.style], bg: color('bg'), ink: color('ink'), title: color('title') || color('ink') };
    const tall = H > 1500;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);

    // 연도는 항상 표시한다. 한 해 키워드는 있을 때만 자리를 차지한다
    const pad = tall ? 50 : 32;
    const yearSize = tall ? 104 : 80;
    const keySize = tall ? 54 : 44;
    const top = pad * 2 + yearSize * 0.8 + (data.keyword ? keySize * 1.45 : 0);
    ctx.fillStyle = t.title; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(800, yearSize);
    ctx.fillText(String(data.year), W / 2, pad + yearSize * 0.77);
    if (data.keyword) {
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

    const blank = css.getPropertyValue('--sel').trim();
    const cells = Core.layout(data.items.length, t.margin, top, W - t.margin * 2, H - top - bottom, t.gap);
    const caption = data.style === 'frame' ? (tall ? 56 : 44) : 0;
    return cells.map((c, i) => {
      const item = data.items[i];
      const box = { x: c.x, y: c.y, w: c.w, h: c.h - caption, month: item.month };
      drawPhoto(ctx, { ...item, blank }, box.x, box.y, box.w, box.h);
      if (!item.img) {
        ctx.fillStyle = css.getPropertyValue('--ink').trim(); ctx.textAlign = 'center';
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
  window.Draw = { render, drawPhoto, fontsReady };
})();
