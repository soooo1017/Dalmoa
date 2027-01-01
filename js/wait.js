// 사진을 가져오는 동안 보이는 진행바. 정산과 예산이 같이 쓴다
// 휴대폰은 고른 파일을 다 준비한 뒤에야 웹에 알려주므로, 그 전에는 몇 장인지 모르는 채로 움직이는 막대만 보인다
(function () {
  const el = (tag, id) => Object.assign(document.createElement(tag), { id });
  const box = el('div', 'wait'), count = el('span', 'waitCount'), left = el('span', 'waitLeft'), bar = el('div', 'waitBar'), fill = document.createElement('i');
  box.hidden = true; count.setAttribute('role', 'status'); bar.append(fill); box.append(count, left, bar);
  let timer = 0, depth = 0, picking = false, now = null, phase = null;

  const remain = () => {
    if (!now || !now.done) return '';
    const s = Math.ceil((performance.now() - phase.at) / now.done * (now.total - now.done) / 1000);
    return s < 60 ? `약 ${s}초 남음` : `약 ${Math.round(s / 60)}분 남음`;
  };
  const draw = () => {
    const host = document.querySelector('dialog[open]') || document.body; // 열린 창이 있으면 그 위에 보이게 한다
    if (box.parentElement !== host) host.append(box);
    const many = now && now.total > 1;
    count.textContent = many ? `${now.done + 1} / ${now.total}${now.unit}` : '불러오는 중';
    left.textContent = many ? remain() : '';
    bar.className = many ? '' : 'unknown';
    fill.style.width = many ? `${Math.round((now.done / now.total) * 100)}%` : '';
    box.hidden = false;
  };
  const hide = () => { clearTimeout(timer); timer = 0; picking = false; now = null; box.hidden = true; };
  const soon = (ms) => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; draw(); }, ms); };

  const pick = (input) => { input.click(); picking = true; now = null; soon(400); };
  // 고르지 않고 닫았을 때. 알려주지 않는 브라우저에서는 다음에 화면을 누를 때 치운다
  const drop = () => { if (picking && !depth) hide(); };
  document.addEventListener('cancel', (e) => { if (e.target.type === 'file') drop(); }, true);
  document.addEventListener('pointerdown', drop, true);

  // total개 중 done개를 마쳤다
  const say = (done, total, unit = '장') => {
    if (!phase || phase.unit !== unit || phase.total !== total) phase = { unit, total, at: performance.now() };
    now = { done, total, unit };
    if (depth && !timer) draw();
  };
  // work가 끝날 때까지 보여준다. 금방 끝나는 일에는 깜빡이지 않게 한다
  const run = async (work) => {
    if (!depth++) { phase = now = null; soon(box.hidden ? 200 : 0); }
    try { return await work(); } finally { if (!--depth) hide(); }
  };
  window.Wait = { pick, say, run };
})();
