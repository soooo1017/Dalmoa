const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

test('촬영일을 시간대 변환 없이 읽는다', () => {
  const d = C.parseExifDate('2026:03:31 23:59:59');
  assert.deepEqual([d.year, d.month], [2026, 2]);
  for (const v of [undefined, '', '0000:00:00 00:00:00', '2026:13:01 00:00:00']) assert.equal(C.parseExifDate(v), null);
});
test('카메라 파일명만 날짜로 인정한다', () => {
  for (const n of ['20260312_143000.jpg', 'IMG_20260312_143000.jpg', 'PXL_20260312_143000123.jpg', 'Screenshot_20260312-143000.png', 'Screenshot 2026-03-12 14.30.00.png']) assert.equal(C.parseNameDate(n)?.month, 2, n);
  for (const n of ['KakaoTalk_20260312_143000.jpg', 'IMG_1234.jpg', 'image.jpg', '20261399.jpg']) assert.equal(C.parseNameDate(n), null, n);
});
test('1~2월에는 지난해가 기본이다', () => {
  assert.equal(C.defaultYear(new Date(2027, 0, 5)), 2026);
  assert.equal(C.defaultYear(new Date(2026, 11, 24)), 2026);
});
test('고른 달과 찍은 달이 다를 때만 알려준다', () => {
  const d = C.parseExifDate('2026:05:20 10:00:00');
  assert.equal(C.dateNote(null, 2026, 4), '');
  assert.equal(C.dateNote(d, 2026, 4), '');
  assert.match(C.dateNote(d, 2026, 0), /^5월에/);
  assert.match(C.dateNote(d, 2025, 4), /^2026년 5월에/);
});
test('영상의 촬영일을 읽는다', () => {
  const view = (s) => { const b = Buffer.from(s, 'latin1'); return new DataView(b.buffer, b.byteOffset, b.length); };
  assert.equal(C.parseMovieDate(view('moov..com.apple.quicktime.creationdate..data2026-03-31T23:50:00+0900')).month, 2);
  const secs = Buffer.alloc(4); secs.writeUInt32BE(Date.UTC(2026, 6, 15, 12) / 1000 + 2082844800);
  const d = C.parseMovieDate(view('xxxxmvhd\0\0\0\0' + secs.toString('latin1') + '........'));
  assert.deepEqual([d.year, d.month], [2026, 6]);
  assert.equal(C.parseMovieDate(view('xxxxmvhd\0\0\0\0\0\0\0\0........')), null);
  assert.equal(C.parseMovieDate(view('nothing')), null);
});
test('어떤 바탕색이든 글자가 읽힌다', () => {
  assert.equal(C.inkOn('#8e0a1e', '#24171a'), '#ffffff');
  assert.equal(C.inkOn('#add8e6', '#24171a'), '#24171a');
  for (let n = 0; n < 4096; n++) {
    const hex = '#' + [n >> 8, (n >> 4) & 15, n & 15].map((v) => (v * 17).toString(16).padStart(2, '0')).join('');
    assert.ok(C.contrast(hex, C.inkOn(hex, '#24171a')) >= 4, hex);
  }
});
test('불러온 사진에서 그 달 것만 찍은 순서로 고른다', () => {
  const p = (id, t) => ({ id, date: t ? C.parseExifDate(t) : null });
  const pool = [p(1, '2026:03:20 10:00:00'), p(2, '2026:03:02 10:00:00'), p(3, null), p(4, '2025:03:01 10:00:00'), p(5, '2026:04:01 00:00:00'), p(6, '2026:03:02 09:00:00')];
  assert.deepEqual(C.takenIn(pool, 2026, 2).map((x) => x.id), [6, 2, 1]);
  assert.deepEqual(C.takenIn(pool, 2025, 2).map((x) => x.id), [4]);
});
test('1~12장 모두 영역을 빈칸 없이 채운다', () => {
  for (let n = 1; n <= 12; n++) for (const h of [900, 1350, 1700]) {
    const cells = C.layout(n, 0, 0, 1080, h, 0);
    assert.equal(cells.length, n);
    assert.ok(Math.abs(cells.reduce((t, c) => t + c.w * c.h, 0) - 1080 * h) < 1);
    const last = cells.at(-1);
    assert.ok(Math.abs(last.x + last.w - 1080) < 0.01 && Math.abs(last.y + last.h - h) < 0.01);
  }
});
test('잘라 쓰는 영역이 사진을 벗어나지 않는다', () => {
  for (const [w, h] of [[4000, 1000], [1000, 4000]]) for (const x of [0, 0.5, 1]) for (const zoom of [1, 3]) {
    const r = C.cropRect(w, h, 300, 400, { x, y: x, zoom });
    assert.ok(r.sx >= -1e-6 && r.sy >= -1e-6 && r.sx + r.sw <= w + 1e-6 && r.sy + r.sh <= h + 1e-6);
  }
});
