// 화면과 무관한 규칙: 촬영일 해석과 안내, 콜라주 칸 계산
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // 1~2월에는 지난해를 돌아보는 경우가 많다
  const defaultYear = (now) => now.getFullYear() - (now.getMonth() < 2 ? 1 : 0);

  const makeDate = (y, mo, d, h, mi, s) => {
    [y, mo, d, h, mi, s] = [y, mo, d, h, mi, s].map((v) => Number(v || 0));
    if (y < 1980 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { year: y, month: mo - 1, order: Date.UTC(y, mo - 1, d, h, mi, s) };
  };

  // "2026:03:12 14:30:00". 시간대 변환 없이 찍은 곳의 날짜를 그대로 쓴다
  const parseExifDate = (v) => {
    const m = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v || ''));
    return m && makeDate(...m.slice(1));
  };

  // 카메라·캡처 앱이 붙인 파일명. 메신저 파일명은 받은 날짜일 수 있어 제외한다
  const parseNameDate = (name) => {
    const m = /^(?:IMG|PXL|MVIMG|Screenshot|스크린샷)?[_ -]?(20\d{2})-?(\d{2})-?(\d{2})(?:[_ -]+(\d{2})[-.]?(\d{2})[-.]?(\d{2}))?/i.exec(name || '');
    return m && makeDate(...m.slice(1));
  };

  // MP4·MOV의 moov 상자. 아이폰은 찍은 곳의 시각을 글자로 남기고, 나머지는 1904년부터 센 초로 남긴다
  const parseMovieDate = (view) => {
    const text = new TextDecoder('latin1').decode(view);
    const apple = text.includes('com.apple.quicktime.creationdate') && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.exec(text);
    if (apple) return parseExifDate(apple[0]);
    const at = text.indexOf('mvhd');
    if (at < 0 || at + 16 > view.byteLength) return null;
    const seconds = view.getUint8(at + 4) === 1 ? Number(view.getBigUint64(at + 8)) : view.getUint32(at + 8);
    if (!seconds) return null;
    const d = new Date((seconds - 2082844800) * 1000);
    return makeDate(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  };

  // 고른 달과 찍은 달이 다르면 알려준다. 막지는 않는다
  const dateNote = (date, year, month, noun = '사진') => {
    if (!date || (date.year === year && date.month === month)) return '';
    const when = date.year === year ? `${date.month + 1}월` : `${date.year}년 ${date.month + 1}월`;
    return `${when}에 찍은 ${noun}이에요. 그대로 넣어도 괜찮아요.`;
  };

  // 바탕색 위에서 더 잘 읽히는 글자색
  const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const inkOn = (bg, dark) => (contrast(bg, '#ffffff') >= contrast(bg, dark) ? '#ffffff' : dark);

  // 불러온 사진 중 그 달에 찍은 것만, 찍은 순서대로
  const takenIn = (pool, year, month) => pool
    .filter((p) => p.date && p.date.year === year && p.date.month === month)
    .sort((a, b) => a.date.order - b.date.order);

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

  return { defaultYear, parseExifDate, parseNameDate, parseMovieDate, dateNote, takenIn, contrast, inkOn, chooseRows, layout, cropRect };
});
