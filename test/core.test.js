const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

const shot = (id, text) => ({ id, date: text ? C.parseExifDate(text) : null, month: null, fixed: false });
const board = (...p) => { const b = C.createBoard(2026); C.addPhotos(b, p); return b; };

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
test('가장 먼저 찍은 사진이 대표가 되고 나머지는 후보나 월 미정이 된다', () => {
  const b = board(shot(1, '2026:05:20 10:00:00'), shot(2, '2026:05:02 10:00:00'), shot(3, null), shot(4, '2025:05:01 10:00:00'));
  assert.equal(b.slots[4], 2);
  assert.deepEqual(C.candidates(b, 4).map((p) => p.id), [2, 1]);
  assert.deepEqual(C.unplaced(b).map((p) => p.id), [3, 4]);
});
test('직접 고친 달은 사진을 더 넣어도 유지된다', () => {
  const b = board(shot(1, '2026:05:20 10:00:00'), shot(2, '2026:06:02 10:00:00'));
  C.choose(b, 4, 1); C.clearMonth(b, 5);
  C.addPhotos(b, [shot(3, '2026:05:01 10:00:00'), shot(4, '2026:06:01 10:00:00')]);
  assert.equal(b.slots[4], 1); assert.equal(b.slots[5], null);
});
test('빈 달로 옮기기, 두 달 맞바꾸기, 월 미정 넣기', () => {
  const b = board(shot(1, '2026:01:01 10:00:00'), shot(2, '2026:02:01 10:00:00'), shot(3, null));
  C.move(b, 1, 6); assert.deepEqual([b.slots[0], b.slots[6]], [null, 1]);
  C.move(b, 1, 1); assert.deepEqual([b.slots[1], b.slots[6]], [1, 2]);
  C.move(b, 3, 1); assert.equal(b.slots[1], 3);
  assert.deepEqual(C.candidates(b, 1).map((p) => p.id), [1, 3]);
});
test('연도를 바꾸면 다시 배치하고, 사진을 지우면 다음 후보가 들어간다', () => {
  const b = board(shot(1, '2025:05:20 10:00:00'), shot(2, '2025:05:21 10:00:00'));
  assert.deepEqual(C.filled(b), []);
  C.setYear(b, 2025); assert.equal(b.slots[4], 1);
  C.removePhoto(b, 1); assert.equal(b.slots[4], 2);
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
