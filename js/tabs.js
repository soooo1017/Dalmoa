// 설정을 탭으로 나눠 하나씩 보여준다. 정산과 예산이 같이 쓴다
// bar: 탭 줄. panels: data-tab에 탭 이름을 적은 칸들. onOpen: 탭을 바꿀 때마다 부른다
(function () {
  window.Tabs = (bar, panels, onOpen = () => {}) => {
    panels = [...panels];
    const open = (name) => {
      panels.forEach((p) => { p.hidden = p.dataset.tab !== name; });
      [...bar.children].forEach((b) => {
        const on = b.textContent === name;
        b.setAttribute('aria-selected', on);
        b.tabIndex = on ? 0 : -1;
      });
      onOpen(name);
    };
    bar.append(...panels.map((p, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: p.dataset.tab, id: `tab${i}` });
      b.setAttribute('role', 'tab');
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-labelledby', b.id);
      b.onclick = () => open(p.dataset.tab);
      b.onkeydown = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        const next = bar.children[(i + step + panels.length) % panels.length];
        next.click();
        next.focus();
      };
      return b;
    }));
    open(panels[0].dataset.tab);
    return open;
  };
})();
