/* ♡ 내 찜 목록 — localStorage 'donjup:saved' 전용 (서버 전송·로그인·개인정보 0)
   - 저장 형태: [{ id: 'ev:...' | 'hw:...' | 'cp:...' | 'deal:...' | 'bank:...', page, title, sub, url, ts }]
   - 카드의 .save-btn[data-save-id] 클릭은 문서 단위 위임으로 처리해, 목록을 다시 그려도 그대로 동작한다.
   - 저장이 바뀌면 .save-btn 상태(♡/♥)와 [data-save-count="접두어"] 개수를 맞추고
     document에 'donjup:saved-changed' 이벤트를 보낸다(각 페이지가 '찜' 필터를 다시 그릴 때 사용). */
(function () {
  'use strict';
  var KEY = 'donjup:saved';

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (x) { return x && typeof x.id === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function write(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (e) { /* 저장 공간 부족·시크릿 모드 무시 */ }
  }
  function has(id) {
    if (!id) return false;
    var arr = read();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return true;
    return false;
  }
  function count(prefix) {
    var arr = read(), n = 0;
    for (var i = 0; i < arr.length; i++) if (arr[i].id.indexOf(prefix) === 0) n++;
    return n;
  }
  function toggle(id, meta) {
    if (!id) return false;
    var arr = read();
    var idx = -1;
    for (var i = 0; i < arr.length; i++) { if (arr[i].id === id) { idx = i; break; } }
    var on;
    if (idx >= 0) { arr.splice(idx, 1); on = false; }
    else {
      on = true;
      meta = meta || {};
      arr.unshift({ id: id, page: meta.page || '', title: meta.title || '', sub: meta.sub || '', url: meta.url || '', ts: Date.now() });
    }
    write(arr);
    sync();
    return on;
  }
  function sync() {
    var arr = read(), ids = {};
    for (var i = 0; i < arr.length; i++) ids[arr[i].id] = 1;
    var btns = document.querySelectorAll('.save-btn[data-save-id]');
    for (var b = 0; b < btns.length; b++) {
      var btn = btns[b];
      var id = btn.getAttribute('data-save-id');
      var on = !!ids[id];
      btn.classList.toggle('is-saved', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? '♥' : '♡';
      btn.title = on ? '찜 해제' : '찜하기';
      var label = btn.getAttribute('data-save-title') || '';
      btn.setAttribute('aria-label', (label ? label + ' ' : '') + (on ? '찜 해제' : '찜하기'));
    }
    var counters = document.querySelectorAll('[data-save-count]');
    for (var c = 0; c < counters.length; c++) {
      counters[c].textContent = String(count(counters[c].getAttribute('data-save-count') || ''));
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.save-btn[data-save-id]') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    var id = btn.getAttribute('data-save-id');
    toggle(id, {
      page: btn.getAttribute('data-save-page') || '',
      title: btn.getAttribute('data-save-title') || '',
      sub: btn.getAttribute('data-save-sub') || '',
      url: btn.getAttribute('data-save-url') || ''
    });
    try {
      document.dispatchEvent(new CustomEvent('donjup:saved-changed', { detail: { id: id, saved: has(id) } }));
    } catch (err) { /* 구형 브라우저 무시 */ }
  });

  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    sync();
    try { document.dispatchEvent(new CustomEvent('donjup:saved-changed', { detail: { id: '', saved: false } })); } catch (err) {}
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync);
  else sync();

  window.DonjupSaved = { KEY: KEY, read: read, has: has, toggle: toggle, count: count, sync: sync };
})();
