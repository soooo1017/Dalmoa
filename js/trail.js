// 화면 이동. 화면의 '이전으로'와 휴대폰의 뒤로 가기가 똑같이 움직이게 한다
// 지나온 화면을 history에 함께 적어 두고, 돌아갈 때는 새로 쌓지 않고 그 자리까지 되돌아간다
(function () {
  const key = (s) => (s.name === 'month' ? `month${s.month}` : s.name);
  // show(상태): 화면을 그린다. first: 처음 화면
  window.Trail = (first, show) => {
    let now = key(first), leaving = false, queued = null, dialog = null;
    const trail = () => (history.state && history.state.trail) || [];
    const push = (s) => history.pushState({ ...s, trail: [...trail(), now] }, '');
    const leave = (steps) => { leaving = true; history.go(-steps); };
    // 새로 고쳤을 때도 몇 화면을 지나왔는지는 잊지 않는다
    history.replaceState({ ...first, trail: trail() }, '');

    const go = (s) => {
      if (leaving) { queued = () => go(s); return; }
      push(s); now = key(s); show(s);
    };
    const back = (s) => {
      if (leaving) return;
      const at = trail().lastIndexOf(key(s));
      if (at >= 0) { leave(trail().length - at); return; }
      history.replaceState({ ...s, trail: trail() }, ''); now = key(s); show(s); // 거치지 않은 화면이면 지금 자리를 바꾼다
    };
    // 창을 연다. 뒤로 가기를 누르면 창만 닫힌다
    const open = (d) => {
      if (leaving) { queued = () => open(d); return; }
      const { trail: _, ...s } = history.state;
      push({ ...s, modal: true }); dialog = d; d.showModal();
      d.addEventListener('close', () => { if (dialog !== d) return; dialog = null; if (!leaving && history.state && history.state.modal) leave(1); }, { once: true });
    };
    addEventListener('popstate', (e) => {
      const s = e.state || first;
      leaving = false;
      if (key(s) !== now) { now = key(s); show(s); } else if (dialog && !s.modal) dialog.close();
      if (queued) { const run = queued; queued = null; run(); }
    });
    return { go, back, open, depth: () => trail().length };
  };
})();
