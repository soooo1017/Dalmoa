// 사진을 가져오는 동안 보이는 진행바. 정산과 예산이 같이 쓴다. 그동안 다른 일을 계속할 수 있다
// 휴대폰은 고른 파일을 다 준비한 뒤에야 웹에 알려주므로, 그 전에는 몇 장인지 모르는 채로 움직이는 막대만 보인다
(function () {
  const el = (tag, id) => Object.assign(document.createElement(tag), { id });
  const box = el('div', 'wait'), count = el('span', 'waitCount'), left = el('span', 'waitLeft'), bar = el('div', 'waitBar'), fill = document.createElement('i');
  box.hidden = true; count.setAttribute('role', 'status'); bar.append(fill); box.append(count, bar, left);
  let timer = 0, follow = 0, depth = 0, now = null, phase = null;

  const remain = () => {
    if (!now || !now.done) return '';
    const s = Math.ceil((performance.now() - phase.at) / now.done * (now.total - now.done) / 1000);
    return s < 60 ? `약 ${s}초 남음` : `약 ${Math.round(s / 60)}분 남음`;
  };
  // 진행바가 자리를 차지하거나 비우면 화면 크기에 맞춰 그리는 것들이 다시 맞춘다
  const settle = () => dispatchEvent(new Event('resize'));
  // 머리글 바로 아래에 둔다. 창이 열려 있으면 그 창의 제목 줄 아래에 둔다
  const place = () => {
    const dialog = document.querySelector('dialog[open]');
    const head = dialog ? dialog.querySelector('.top, h2') : [...document.querySelectorAll('header, #fHead')].find((e) => e.offsetParent);
    if (head ? box.previousElementSibling === head : box.isConnected) return;
    if (head) head.after(box); else document.body.prepend(box);
    settle();
  };
  const draw = () => {
    const many = now && now.total > 1;
    count.textContent = many ? `${now.done + 1} / ${now.total}${now.unit}` : '불러오는 중';
    left.textContent = many ? remain() : '';
    bar.className = many ? '' : 'unknown';
    fill.style.width = many ? `${Math.round((now.done / now.total) * 100)}%` : '';
    if (!box.hidden) return;
    box.hidden = false; place(); settle();
    follow = setInterval(place, 200);
  };
  const hide = () => {
    clearTimeout(timer); clearInterval(follow); timer = 0; now = null;
    if (!box.hidden) { box.hidden = true; box.remove(); settle(); }
  };
  const soon = (ms) => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; draw(); }, ms); };

  const pick = (input) => {
    input.click();
    if (depth) return; // 앞서 고른 것을 아직 넣고 있다
    now = null; soon(400);
  };
  // 고르지 않고 닫았을 때
  document.addEventListener('cancel', (e) => { if (e.target.type === 'file' && !depth) hide(); }, true);

  // total개 중 done개를 마쳤다
  const say = (done, total, unit = '장') => {
    if (!phase || phase.unit !== unit || phase.total !== total || done < now.done) phase = { unit, total, at: performance.now() };
    now = { done, total, unit };
    if (depth && !timer) draw();
  };
  // work가 끝날 때까지 보여준다. 금방 끝나는 일에는 깜빡이지 않게 한다
  const run = async (work) => {
    if (!depth++) { document.body.classList.add('loading'); phase = now = null; soon(box.hidden ? 200 : 0); }
    try { return await work(); } finally { if (!--depth) { document.body.classList.remove('loading'); hide(); } }
  };

  // 화면을 누르고 있는 동안에는 기다린다. 누르던 단추나 끌던 것이 바뀌어 버리지 않게 한다
  let pressed = 0;
  addEventListener('pointerdown', () => { pressed = performance.now(); }, true);
  for (const name of ['pointerup', 'pointercancel']) addEventListener(name, () => { setTimeout(() => { pressed = 0; }, 30); }, true);
  const calm = async () => { while (pressed && performance.now() - pressed < 5000) await new Promise((ok) => setTimeout(ok, 40)); };
  window.Wait = { pick, say, run, calm };
})();
