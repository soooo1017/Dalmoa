// 만들던 것을 이 기기의 브라우저 안에만 보관한다. 나갔다 들어와도 이어서 할 수 있다. 정산(recap)과 예산(plan)은 따로 둔다
// docs에는 글과 배치를, files에는 사진과 영상을 둔다. 글은 바로 쓰고, 큰 파일은 뒤이어 하나씩 쓴다
(function () {
  const flag = (name, on) => { try { if (on === undefined) return localStorage.getItem(`kept-${name}`) === '1'; if (on) localStorage.setItem(`kept-${name}`, '1'); else localStorage.removeItem(`kept-${name}`); } catch (e) { /* 저장소를 막아 둔 브라우저 */ } return false; };
  let opened = null;
  const open = () => (opened ||= new Promise((ok) => {
    const no = () => ok(null);
    try {
      const r = indexedDB.open('year-recap', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('files'); };
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = no;
      setTimeout(no, 4000);
    } catch (e) { no(); }
  }));
  // work(저장소)가 돌려준 요청들의 결과
  const ask = async (store, mode, work) => {
    const db = await open();
    if (!db) throw new Error('store');
    return new Promise((ok, no) => {
      const t = db.transaction(store, mode), r = work(t.objectStore(store));
      t.oncomplete = () => ok(Array.isArray(r) ? r.map((x) => x.result) : r && r.result);
      t.onerror = t.onabort = () => no(t.error || new Error('store'));
    });
  };
  // 그림(캔버스)은 파일로 바꿔서 쓴다
  const toBlob = (x) => (x instanceof Blob ? x : new Promise((ok, no) => {
    let c = x;
    if (!x.toBlob) { c = Object.assign(document.createElement('canvas'), { width: x.naturalWidth, height: x.naturalHeight }); c.getContext('2d').drawImage(x, 0, 0); }
    c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.92);
  }));

  // build(ref): 지금 만들던 것을 글로 옮긴다. 사진과 영상 자리에는 ref(파일이나 그림)를 적는다. 남길 것이 없으면 null
  window.Keep = (name, build, onFull) => {
    const all = IDBKeyRange.bound(`${name}/`, `${name}/\uffff`);
    const ids = new WeakMap(); // 파일이나 그림 → 적어 둔 이름
    const stored = new Set(), failed = new Set();
    let used = new Map(), last = null, on = false, writing = false, bad = false, stopped = false;
    const ref = (x) => {
      if (!x) return null;
      if (!ids.has(x)) ids.set(x, `${name}/${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
      used.set(ids.get(x), x);
      return ids.get(x);
    };
    const files = async () => {
      if (writing) return;
      writing = true;
      try {
        for (let next; on && (next = [...used].find(([id]) => !stored.has(id) && !failed.has(id)));) {
          const [id, x] = next;
          try { const blob = await toBlob(x); await ask('files', 'readwrite', (s) => s.put(blob, id)); stored.add(id); } catch (e) { if (!failed.size && onFull) onFull(); failed.add(id); }
        }
        const gone = [...stored].filter((id) => !used.has(id));
        if (on && gone.length) { gone.forEach((id) => stored.delete(id)); await ask('files', 'readwrite', (s) => { gone.forEach((id) => s.delete(id)); }); }
      } catch (e) { /* 다음에 다시 지운다 */ } finally { writing = false; }
    };
    const save = () => {
      if (!on) return;
      used = new Map();
      const doc = build(ref), text = JSON.stringify(doc);
      if (text !== last) {
        last = text; flag(name, Boolean(doc));
        ask('docs', 'readwrite', (s) => (doc ? s.put(doc, name) : s.delete(name))).then(() => { bad = false; }, () => { bad = true; });
      }
      files();
    };
    const start = () => {
      on = true; save();
      setInterval(() => { if (!document.hidden) save(); }, 400);
      document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
      addEventListener('pagehide', save);
      // 브라우저의 '뒤로'로 얼려 둔 옛 화면이 되살아나면, 그사이 바뀐 것을 덮어쓰지 않게 새로 읽는다
      addEventListener('pageshow', (e) => { if (e.persisted && (stopped || !api.dirty())) location.reload(); });
    };
    const api = {
      // 보관한 것을 읽는다. { doc, file(이름), know(그림, 이름) }. 없으면 null
      async load() {
        if (!flag(name)) return null;
        try {
          const doc = await ask('docs', 'readonly', (s) => s.get(name));
          const [keys, blobs] = await ask('files', 'readonly', (s) => [s.getAllKeys(all), s.getAll(all)]);
          const map = new Map(keys.map((k, i) => [k, blobs[i]]));
          keys.forEach((k) => stored.add(k));
          return doc ? { doc, file: (id) => map.get(id) || null, know: (x, id) => { ids.set(x, id); return x; } } : null;
        } catch (e) { return null; }
      },
      start, save,
      // 아직 다 보관하지 못했는지
      dirty() { if (!on) return true; save(); return bad || failed.size > 0 || [...used.keys()].some((id) => !stored.has(id)); },
      // 모두 지운다. stop이면 더 보관하지 않는다
      async clear(stop) {
        if (stop) { on = false; stopped = true; }
        last = stop ? null : 'null'; used = new Map(); stored.clear(); failed.clear(); flag(name, false);
        try { await ask('docs', 'readwrite', (s) => s.delete(name)); await ask('files', 'readwrite', (s) => s.delete(all)); } catch (e) { /* 저장소를 쓸 수 없는 브라우저 */ }
      },
    };
    return api;
  };
  Keep.has = (name) => flag(name);
})();
