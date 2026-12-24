// 화면과 무관한 규칙: 촬영일 해석, 월별 배치, 콜라주 칸 계산
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MONTHS = 12;

  // 1~2월에는 지난해를 돌아보는 경우가 많다
  const defaultYear = (now) => now.getFullYear() - (now.getMonth() < 2 ? 1 : 0);

  const makeDate = (y, mo, d, h = 0, mi = 0, s = 0) => {
    [y, mo, d, h, mi, s] = [y, mo, d, h, mi, s].map(Number);
    if (y < 1980 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { year: y, month: mo - 1, order: ((((y * 100 + mo) * 100 + d) * 100 + h) * 100 + mi) * 100 + s };
  };

  // "2026:03:12 14:30:00". 시간대 변환 없이 찍은 곳의 날짜를 그대로 쓴다
  const parseExifDate = (v) => {
    const m = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v || ''));
    return m && makeDate(...m.slice(1).map((x) => x || 0));
  };

  // 카메라·캡처 앱이 붙인 파일명. 메신저 파일명은 받은 날짜일 수 있어 제외한다
  const parseNameDate = (name) => {
    const m = /^(?:IMG|PXL|MVIMG|Screenshot|스크린샷)?[_ -]?(20\d{2})-?(\d{2})-?(\d{2})(?:[_ -]+(\d{2})[-.]?(\d{2})[-.]?(\d{2}))?/i.exec(name || '');
    return m && makeDate(...m.slice(1).map((x) => x || 0));
  };

  // photo: { id, date|null, month|null, fixed }  fixed: 사용자가 직접 월을 정함
  const createBoard = (year) => ({
    year, photos: [], slots: Array(MONTHS).fill(null), manual: Array(MONTHS).fill(false),
  });
  const find = (b, id) => b.photos.find((p) => p.id === id);
  const candidates = (b, m) => b.photos.filter((p) => p.month === m)
    .sort((x, y) => (x.date ? x.date.order : Infinity) - (y.date ? y.date.order : Infinity));
  const unplaced = (b) => b.photos.filter((p) => p.month === null);
  const filled = (b) => b.slots.flatMap((id, m) => (id === null ? [] : [m]));

  // 직접 고친 달은 건드리지 않고, 나머지는 그 달에 가장 먼저 찍은 사진을 넣는다
  const arrange = (b) => {
    for (const p of b.photos) if (!p.fixed) p.month = p.date && p.date.year === b.year ? p.date.month : null;
    for (let m = 0; m < MONTHS; m++) {
      const list = candidates(b, m);
      if (!b.manual[m]) b.slots[m] = list.length ? list[0].id : null;
      else if (b.slots[m] !== null && !list.some((p) => p.id === b.slots[m])) b.slots[m] = null;
    }
  };
  const addPhotos = (b, photos) => { b.photos.push(...photos); arrange(b); };
  const setYear = (b, year) => { b.year = year; arrange(b); };

  const choose = (b, m, id) => {
    const p = find(b, id);
    p.month = m; p.fixed = true;
    b.slots[m] = id; b.manual[m] = true;
  };
  const clearMonth = (b, m) => {
    // 연도를 바꿔도 뺀 사진이 다른 곳으로 옮겨 가지 않게 한다
    b.slots[m] = null; b.manual[m] = true;
  };
  // 대표 사진끼리는 맞바꾸고, 그 밖에는 옮긴 사진이 그 달의 대표가 된다
  const move = (b, id, to) => {
    const from = find(b, id).month;
    if (from === to) return choose(b, to, id);
    const wasSlot = from !== null && b.slots[from] === id;
    const other = b.slots[to];
    choose(b, to, id);
    if (wasSlot) {
      if (other !== null) choose(b, from, other);
      else { b.slots[from] = null; arrange(b); }
    }
  };
  const removePhoto = (b, id) => {
    b.photos = b.photos.filter((p) => p.id !== id);
    b.slots = b.slots.map((s) => (s === id ? null : s));
    arrange(b);
  };

  // 사진 비율이 정사각형에 가장 가까워지는 줄 수를 고른다. 모든 칸의 비율은 같다
  const chooseRows = (n, w, h) => {
    let best = null;
    for (let r = 1; r <= n; r++) {
      const base = Math.floor(n / r);
      const extra = n % r;
      const rows = Array.from({ length: r }, (_, i) => (i < r - extra ? base : base + 1));
      const sum = rows.reduce((t, c) => t + 1 / c, 0);
      const score = Math.abs(Math.log(h / w / sum));
      if (!best || score < best.score) best = { rows, sum, score };
    }
    return best;
  };
  const layout = (n, x, y, w, h, gap) => {
    if (!n) return [];
    const { rows, sum } = chooseRows(n, w, h);
    const usable = h - gap * (rows.length - 1);
    const cells = [];
    for (const c of rows) {
      const ch = usable / c / sum;
      const cw = (w - gap * (c - 1)) / c;
      for (let i = 0; i < c; i++) cells.push({ x: x + i * (cw + gap), y, w: cw, h: ch });
      y += ch + gap;
    }
    return cells;
  };

  // 원본에서 잘라 쓸 영역. crop: { x, y: 0~1, zoom: 1~3 }
  const cropRect = (iw, ih, cw, ch, crop) => {
    const scale = Math.max(cw / iw, ch / ih) * crop.zoom;
    const sw = cw / scale;
    const sh = ch / scale;
    return { sx: (iw - sw) * crop.x, sy: (ih - sh) * crop.y, sw, sh, scale };
  };

  return {
    defaultYear, parseExifDate, parseNameDate, createBoard, find, candidates, unplaced, filled,
    addPhotos, setYear, choose, clearMonth, move, removePhoto, chooseRows, layout, cropRect,
  };
});
