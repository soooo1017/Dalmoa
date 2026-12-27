// 글꼴. 올해정산과 내년예산이 함께 쓴다. 한 작품에는 한 글꼴만 쓰고, 굵기와 크기는 글자 종류마다 따로 정한다
(function () {
  // levels: 보통·굵게·더 굵게의 [글꼴 굵기, 덧그리는 두께]. 굵기가 모자란 글꼴은 글자 둘레를 덧그려 굵게 한다
  // heavy: 제목처럼 굵은 글자의 처음 단계. k: 글꼴마다 다른 겉보기 크기를 맞추는 배율
  const ONE = [[400, 0], [400, 0.03], [400, 0.06]];
  const FONTS = [
    { id: 'pretendard', name: '프리텐다드', family: 'Pretendard', levels: [[500, 0], [800, 0], [800, 0.035]], heavy: 1, k: 0.74 },
    { id: 'jua', name: '주아', family: 'Jua', levels: ONE, heavy: 0, k: 0.7 },
    { id: 'hahmlet', name: '함렛', family: 'Hahmlet', levels: [[500, 0], [700, 0], [900, 0]], heavy: 2, k: 0.76 },
    { id: 'gaegu', name: '개구', family: 'Gaegu', levels: [[400, 0], [700, 0], [700, 0.035]], heavy: 0, k: 1.14 },
    { id: 'pen', name: '나눔손글씨 펜', family: 'Hand', levels: ONE, heavy: 0, k: 1.1 },
    { id: 'brush', name: '나눔손글씨 붓', family: 'Brush', levels: ONE, heavy: 0, k: 1.26 },
    { id: 'blackhan', name: '검은고딕', family: 'Black Han Sans', levels: [[400, 0], [400, 0.015], [400, 0.03]], heavy: 0, k: 1 },
    { id: 'yeonsung', name: '연성', family: 'Yeon Sung', levels: ONE, heavy: 0, k: 1.06 },
  ];
  const LEVELS = ['보통', '굵게', '더 굵게'];
  const HAND = 1.26; // 손글씨에 맞춰 크게 잡아 둔 자리(스크랩북 쪽지)에서는 이만큼 줄인다
  const find = (id) => FONTS.find((f) => f.id === id);
  // font가 비어 있으면 작품이 정한 기본 글꼴을 쓴다. el: { 글자 종류: { size, level } }
  const blank = () => ({ font: null, el: {} });
  const el = (type, key) => (type && type.el[key]) || {};
  const level = (type, font, key, heavy) => el(type, key).level ?? (heavy ? font.heavy : 0);

  // 캔버스에 글자를 쓰는 펜
  const pen = (ctx, type, fallback) => {
    const f = find((type && type.font) || fallback);
    let edge = 0;
    return {
      ctx,
      size: (key) => el(type, key).size || 1,
      set(key, size, { heavy = true, hand = false } = {}) {
        const [weight, stroke] = f.levels[level(type, f, key, heavy)];
        const px = size * f.k / (hand ? HAND : 1);
        ctx.font = `${weight} ${px}px "${f.family}", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        edge = px * stroke;
      },
      text(text, x, y) {
        if (edge) {
          ctx.save();
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = edge; ctx.lineJoin = 'round';
          ctx.strokeText(text, x, y);
          ctx.restore();
        }
        ctx.fillText(text, x, y);
      },
    };
  };
  const load = (id) => {
    const f = find(id);
    return Promise.all([...new Set(f.levels.map(([w]) => w))].map((w) => document.fonts.load(`${w} 40px "${f.family}"`, '가월2026')));
  };

  // 글꼴·크기·굵기 고르기. get(): { type, fallback, parts: [[종류, 이름, 굵은 글자인지]] }
  const panel = (root, get, change) => {
    const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const press = (b, on) => b.setAttribute('aria-pressed', on);
    let part = null, asked = 0;
    const note = make('p', { className: 'fine' }); note.setAttribute('role', 'status');
    const fonts = make('div', { className: 'tFonts' }, ...FONTS.map((f) => {
      const b = make('button', { type: 'button', value: f.id, textContent: f.name });
      b.style.fontFamily = `"${f.id}-name", Pretendard, sans-serif`;
      b.onclick = async () => {
        const mine = ++asked, wait = setTimeout(() => { if (mine === asked) note.textContent = '글꼴을 불러오고 있어요.'; }, 250);
        try { await load(f.id); if (mine !== asked) return; get().type.font = f.id; note.textContent = ''; draw(); change(); }
        catch { if (mine === asked) note.textContent = '글꼴을 불러오지 못했어요. 다시 눌러주세요.'; }
        finally { clearTimeout(wait); }
      };
      return b;
    }));
    const parts = make('div', { className: 'tParts' });
    const levels = make('div', { className: 'tLevels' }, ...LEVELS.map((name, i) => {
      const b = make('button', { type: 'button', textContent: name });
      b.onclick = () => { put({ level: i }); draw(); change(); };
      return b;
    }));
    const size = make('input', { type: 'range', min: 0.6, max: 1.8, step: 0.02 }), pct = make('b');
    size.oninput = () => { put({ size: Number(size.value) }); draw(); change(); };
    const reset = make('button', { type: 'button', className: 'tReset', textContent: '처음대로' });
    reset.onclick = () => { delete get().type.el[part]; draw(); change(); };
    const put = (v) => { const t = get().type; t.el[part] = { ...t.el[part], ...v }; };
    const draw = () => {
      const { type, fallback, parts: list } = get(), f = find(type.font || fallback);
      const now = list.find(([k]) => k === part) || list[0]; part = now[0];
      [...fonts.children].forEach((b) => press(b, b.value === f.id));
      if (parts.dataset.list !== String(list)) {
        parts.dataset.list = String(list);
        parts.replaceChildren(...list.map(([k, name]) => { const b = make('button', { type: 'button', value: k, textContent: name }); b.onclick = () => { part = k; draw(); }; return b; }));
      }
      [...parts.children].forEach((b) => press(b, b.value === part));
      const lv = level(type, f, part, now[2]);
      [...levels.children].forEach((b, i) => { press(b, i === lv); b.setAttribute('aria-label', `${now[1]} ${LEVELS[i]}`); });
      size.value = el(type, part).size || 1; size.setAttribute('aria-label', `${now[1]} 크기`);
      pct.textContent = `${Math.round(size.value * 100)}%`;
      reset.disabled = !type.el[part];
    };
    root.replaceChildren(
      make('fieldset', {}, make('legend', { textContent: '글꼴' }), fonts, note),
      make('fieldset', {}, make('legend', { textContent: '글자 크기와 굵기' }), parts, levels, make('div', { className: 'tSize' }, make('span', { textContent: '크기' }), size, pct, reset)),
    );
    draw();
    return draw;
  };
  window.Type = { FONTS, blank, pen, load, panel };
})();
