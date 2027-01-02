/* 돈줍는날 통합 검색 (전 메인 페이지 공통 · assets/search.css와 한 쌍)
   - 상단 🔎(#globalSearchBtn)을 누르면 모달이 열리고, 그때 처음으로 /search-index.json을 한 번만 받아온다.
   - search-index.json은 build.py가 라이브 JSON(이벤트·핫딜·세일·편의점·재테크·꿀팁)에서 생성한다.
   - 결과는 코너 배지로 구분하고 최대 30건(전체 보기에서는 코너별 8건 상한)까지 보여 준다.
   - 클릭 시 각 페이지/공식 페이지로 바로 이동한다(핫딜·편의점은 사이트 안 필터 화면으로 이동). */
(function () {
  'use strict';
  var INDEX_URL = '/search-index.json';
  var LIMIT = 30;
  var PER_CORNER_CAP = 8;
  var CORNERS = [
    { k: 'event', label: '이벤트', cls: 'ev' },
    { k: 'hotdeal', label: '핫딜', cls: 'hot' },
    { k: 'sale', label: '세일', cls: 'sale' },
    { k: 'cvs', label: '편의점', cls: 'cvs' },
    { k: 'bank', label: '재테크', cls: 'bank' },
    { k: 'guide', label: '꿀팁', cls: 'guide' }
  ];
  var CORNER_MAP = {};
  CORNERS.forEach(function (c) { CORNER_MAP[c.k] = c; });
  var BRAND_LABEL = { cu: 'CU', gs25: 'GS25', seven: '세븐일레븐', emart24: '이마트24' };
  var QUICK = ['스타벅스', '1+1', '적금', '네이버페이', '환급', '커피'];
  var TRIGGER_ID = 'globalSearchBtn';
  var MODAL_ID = 'globalSearchModal';

  var modal = null;
  var inputEl = null;
  var statusEl = null;
  var listEl = null;
  var chipsEl = null;
  var state = { q: '', corner: '전체', loaded: false, loading: false, items: null, lastFocus: null };
  var debounceTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function highlight(text, terms) {
    var out = esc(text);
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (!t) continue;
      try {
        var re = new RegExp(escRe(esc(t)), 'gi');
        out = out.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
      } catch (e) { /* ignore */ }
    }
    return out;
  }

  function buildModal() {
    if (modal && document.body.contains(modal)) return modal;
    modal = document.createElement('div');
    modal.className = 'gsearch-modal';
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '돈줍는날 통합 검색');
    modal.hidden = true;
    var chips = CORNERS.map(function (c) {
      return '<button type="button" class="gchip' + (c.k === 'event' ? '' : '') + '" data-gc="' + c.k + '" aria-pressed="false">' + c.label + '</button>';
    }).join('');
    modal.innerHTML =
      '<div class="gsearch-backdrop" data-gsearch-close></div>' +
      '<div class="gsearch-sheet" role="document">' +
        '<div class="gsearch-head">' +
          '<form class="gsearch-form" role="search" action="/" method="get">' +
            '<span class="gsearch-ico" aria-hidden="true">🔎</span>' +
            '<input type="search" id="gsearchInput" class="gsearch-input" placeholder="이벤트·핫딜·세일·편의점·재테크·꿀팁 검색" aria-label="통합 검색어" autocomplete="off" enterkeyhint="search">' +
          '</form>' +
          '<button type="button" class="gsearch-close" data-gsearch-close aria-label="검색 닫기">✕</button>' +
        '</div>' +
        '<div class="gsearch-chips" role="group" aria-label="코너 선택">' +
          '<button type="button" class="gchip active" data-gc="전체" aria-pressed="true">전체</button>' + chips +
        '</div>' +
        '<p class="gsearch-status" id="gsearchStatus" aria-live="polite"></p>' +
        '<ul class="gsearch-list" id="gsearchList"></ul>' +
        '<p class="gsearch-foot">이벤트·핫딜·세일·편의점·재테크·꿀팁을 한 번에 검색해요 · 핫딜 결과는 제휴 링크를 포함할 수 있어요</p>' +
      '</div>';
    document.body.appendChild(modal);
    inputEl = modal.querySelector('#gsearchInput');
    statusEl = modal.querySelector('#gsearchStatus');
    listEl = modal.querySelector('#gsearchList');
    chipsEl = modal.querySelector('.gsearch-chips');

    modal.addEventListener('click', function (e) {
      var closeBtn = e.target.closest ? e.target.closest('[data-gsearch-close]') : null;
      if (closeBtn) { e.preventDefault(); closeModal(); return; }
      var chip = e.target.closest ? e.target.closest('.gchip') : null;
      if (chip) {
        state.corner = chip.getAttribute('data-gc') || '전체';
        syncChips();
        run();
        return;
      }
      var quick = e.target.closest ? e.target.closest('[data-gquick]') : null;
      if (quick) {
        inputEl.value = quick.getAttribute('data-gquick') || '';
        state.q = inputEl.value.trim();
        run();
        return;
      }
      var link = e.target.closest ? e.target.closest('.gresult') : null;
      if (link) closeModal();
    });
    modal.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.q = String(inputEl.value || '').trim();
      run();
    });
    inputEl.addEventListener('input', function () {
      state.q = String(inputEl.value || '').trim();
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(run, 110);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) { e.preventDefault(); closeModal(); }
    });
    return modal;
  }

  function syncChips() {
    if (!chipsEl) return;
    Array.prototype.forEach.call(chipsEl.querySelectorAll('.gchip'), function (c) {
      var on = c.getAttribute('data-gc') === state.corner;
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function normalize(json) {
    var out = [];
    var items = (json && Array.isArray(json.items)) ? json.items : [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.t || !it.u) continue;
      out.push({
        t: String(it.t), s: String(it.s || ''), c: String(it.c || 'event'), u: String(it.u), x: it.x ? 1 : 0,
        d: String(it.d || ''), e: it.e ? 1 : 0,
        cvs: 0
      });
    }
    var cvs = (json && Array.isArray(json.cvs)) ? json.cvs : [];
    for (var j = 0; j < cvs.length; j++) {
      var a = cvs[j];
      if (!a || !a[0]) continue;
      var brand = String(a[1] || 'cu');
      var promo = String(a[2] || '');
      var unit = Number(a[3]) || 0;
      var sub = (BRAND_LABEL[brand] || brand) + (promo ? ' · ' + promo : '') + (unit ? ' · 개당 ' + unit.toLocaleString('ko-KR') + '원' : '');
      out.push({
        t: String(a[0]), s: sub, c: 'cvs', u: '/cvs/?q=' + encodeURIComponent(a[0]) + '#' + brand, x: 0,
        cvs: 1
      });
    }
    for (var k = 0; k < out.length; k++) {
      out[k]._tl = out[k].t.toLowerCase();
      out[k]._h = (out[k].t + ' ' + out[k].s).toLowerCase();
      out[k]._i = k;
    }
    return out;
  }

  function loadIndex() {
    if (state.loaded || state.loading) return;
    state.loading = true;
    if (statusEl) statusEl.textContent = '검색 목록을 불러오는 중…';
    fetch(INDEX_URL + '?v=' + todayStamp(), { cache: 'force-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (json) {
        state.items = normalize(json);
        state.loaded = true;
        state.loading = false;
        run();
      })
      .catch(function () {
        state.loading = false;
        if (statusEl) statusEl.textContent = '검색 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      });
  }

  function todayStamp() {
    return todayKstYmd().replace(/-/g, '');
  }

  /* KST 오늘 YYYY-MM-DD — 검색 결과에서도 마감일이 지난 항목은 실시간으로 뺀다(당일은 유지). */
  function todayKstYmd() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      var pick = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ''; };
      return pick('year') + '-' + pick('month') + '-' + pick('day');
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function scoreItem(it, terms) {
    var score = 0;
    for (var i = 0; i < terms.length; i++) {
      var term = terms[i];
      var inT = it._tl.indexOf(term);
      if (inT === -1) {
        if (it._h.indexOf(term) === -1) return -1;
        score += 3;
      } else {
        score += 10;
        if (inT === 0) score += 4;
      }
    }
    return score;
  }

  function renderEmpty(query) {
    if (!listEl) return;
    var quick = QUICK.map(function (q) {
      return '<button type="button" data-gquick="' + esc(q) + '">' + esc(q) + '</button>';
    }).join('');
    if (query) {
      listEl.innerHTML = '<li><div class="gsearch-empty"><strong>‘' + esc(query) + '’ 검색 결과가 없어요</strong>다른 검색어나 코너를 골라 보세요.<div class="gsearch-quick">' + quick + '</div></div></li>';
    } else {
      listEl.innerHTML = '<li><div class="gsearch-empty"><strong>무엇을 찾고 계신가요?</strong>이벤트·핫딜·세일·편의점 1+1·재테크·꿀팁을 한 번에 찾아드려요.<div class="gsearch-quick">' + quick + '</div></div></li>';
    }
  }

  function run() {
    if (!modal || modal.hidden) return;
    var query = String(state.q || '').trim().toLowerCase();
    if (!state.loaded) {
      if (state.q) loadIndex();
      else { renderEmpty(''); if (statusEl) statusEl.textContent = ''; }
      return;
    }
    if (!query) {
      if (statusEl) statusEl.textContent = '추천 검색어를 눌러 바로 찾아보세요';
      renderEmpty('');
      return;
    }
    var terms = query.split(/\s+/).filter(Boolean);
    var scored = [];
    var items = state.items || [];
    var todayKst = todayKstYmd();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (state.corner !== '전체' && it.c !== state.corner) continue;
      if (it.e) continue;
      if (it.d && it.d < todayKst) continue;
      var sc = scoreItem(it, terms);
      if (sc >= 0) scored.push({ it: it, sc: sc, i: it._i });
    }
    scored.sort(function (a, b) { if (b.sc !== a.sc) return b.sc - a.sc; return a.i - b.i; });
    var out = [];
    var per = {};
    for (var j = 0; j < scored.length && out.length < LIMIT; j++) {
      var item = scored[j].it;
      if (state.corner === '전체') {
        per[item.c] = (per[item.c] || 0) + 1;
        if (per[item.c] > PER_CORNER_CAP) continue;
      }
      out.push(item);
    }
    var cornerLabel = state.corner === '전체' ? '' : ((CORNER_MAP[state.corner] || {}).label || '');
    if (statusEl) {
      statusEl.textContent = (cornerLabel ? cornerLabel + ' · ' : '') + '‘' + state.q + '’ 결과 ' +
        scored.length.toLocaleString('ko-KR') + '건' + (scored.length > out.length ? ' · 상위 ' + out.length + '건 표시' : '');
    }
    if (!out.length) { renderEmpty(state.q); return; }
    listEl.innerHTML = out.map(function (it) {
      var cm = CORNER_MAP[it.c] || { cls: 'ev', label: '정보' };
      return '<li><a class="gresult" href="' + esc(it.u) + '"' + (it.x ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
        '<span class="gresult-badge is-' + cm.cls + '">' + esc(cm.label) + '</span>' +
        '<span class="gresult-main"><span class="gresult-title">' + highlight(it.t, terms) + '</span>' +
        (it.s ? '<span class="gresult-sub">' + esc(it.s) + '</span>' : '') + '</span>' +
        '<span class="gresult-go" aria-hidden="true">' + (it.x ? '↗' : '→') + '</span>' +
      '</a></li>';
    }).join('');
  }

  function openModal() {
    buildModal();
    state.lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.classList.add('gsearch-open');
    syncChips();
    try { inputEl.focus(); inputEl.select(); } catch (e) {}
    if (!state.loaded) loadIndex();
    run();
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.documentElement.classList.remove('gsearch-open');
    try { if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus(); } catch (e) {}
  }

  function bind() {
    var btn = document.getElementById(TRIGGER_ID);
    if (btn) btn.addEventListener('click', function (e) { e.preventDefault(); openModal(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  window.DonjupSearch = { open: openModal, close: closeModal };
})();
