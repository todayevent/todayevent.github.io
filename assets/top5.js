/* 📋 오늘 TOP 5 복사 — /hotdeal/ · /sale/ · /bank/ (assets/top5.css와 한 쌍)
   - 라이브 JSON에서 '진행 중' 항목 5개를 골라 카톡용 5줄 요약을 만든다. 지어낸 추천 0건, 있는 데이터만 그대로.
   - hotdeal: HOT → NEW → 최신 확인순 / bank: HOT → NEW → 최고금리순 / sale: 마감 임박(진행 중)순.
   - 클릭할 때만 JSON을 읽고, 복사가 끝나면 '복사됨!' 토스트를 1.8초 보여 준다. 개인정보 0. */
(function () {
  'use strict';
  var SITE = 'https://todayevent.github.io';
  var toastEl = null;
  var toastTimer = null;

  function esc(s) { return s; }
  function seoulToday() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      var pick = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ''; };
      return pick('year') + '-' + pick('month') + '-' + pick('day');
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function stamp() {
    try {
      var d = new Date();
      return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
    } catch (e) { return '1'; }
  }
  function clip(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if (s.length <= n) return s;
    return s.slice(0, n - 1).trim() + '…';
  }
  function getToast() {
    if (toastEl && document.body.contains(toastEl)) return toastEl;
    toastEl = document.createElement('div');
    toastEl.className = 'top5-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
    return toastEl;
  }
  function showToast(msg) {
    var el = getToast();
    el.textContent = msg;
    el.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 1900);
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text, btn) {
    function done() {
      if (btn) { btn.classList.add('is-copied'); setTimeout(function () { btn.classList.remove('is-copied'); }, 1900); }
      showToast('복사됨! 카톡방에 붙여넣기 하세요');
    }
    function fail() {
      if (fallbackCopy(text)) done();
      else showToast('복사가 안 됐어요. 다시 한 번 눌러 주세요');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else {
      fail();
    }
  }
  function fetchJson(url) {
    return fetch(url + '?v=' + stamp(), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function fmtDate(dl) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dl || ''));
    if (!m) return '';
    return m[1] + '.' + m[2] + '.' + m[3];
  }

  /* ===== /hotdeal/ ===== */
  function buildHotdeal() {
    return fetchJson('/hotdeal/deals.json').then(function (data) {
      var list = Array.isArray(data) ? data : (data && Array.isArray(data.deals) ? data.deals : []);
      var today = seoulToday();
      var active = list.map(function (d, i) { return { d: d, i: i }; }).filter(function (x) {
        var d = x.d;
        if (!d || !d.title) return false;
        if (String(d.status || '').toLowerCase() === 'ended') return false;
        if (d.deadline && String(d.deadline) < today) return false;
        return true;
      });
      active.sort(function (a, b) {
        var ha = a.d.isHot ? 1 : 0, hb = b.d.isHot ? 1 : 0;
        if (ha !== hb) return hb - ha;
        var na = a.d.isNew ? 1 : 0, nb = b.d.isNew ? 1 : 0;
        if (na !== nb) return nb - na;
        var va = String(a.d.verifiedAt || ''), vb = String(b.d.verifiedAt || '');
        if (va !== vb) return va < vb ? 1 : -1;
        return a.i - b.i;
      });
      var top = active.slice(0, 5).map(function (x) { return x.d; });
      var lines = ['🔥 돈줍는날 오늘의 핫딜 TOP ' + top.length];
      top.forEach(function (d, n) {
        var bits = [];
        if (d.discount) bits.push(d.discount);
        if (d.price) bits.push(d.price);
        else if (d.priceText) bits.push(d.priceText);
        lines.push((n + 1) + ') ' + clip(d.title, 42) + (bits.length ? ' — ' + bits.join(' ') : ''));
      });
      lines.push('👉 오늘 안 챙기면 손해! ' + SITE + '/hotdeal/');
      lines.push('✱ 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.');
      return lines.join('\n');
    });
  }

  /* ===== /sale/ ===== */
  function buildSale() {
    return fetchJson('/sales.json').then(function (list) {
      if (!Array.isArray(list)) list = [];
      var today = seoulToday();
      var active = list.map(function (s, i) { return { s: s, i: i }; }).filter(function (x) {
        var s = x.s;
        if (!s || !s.title) return false;
        if (String(s.status || '').toLowerCase() === 'ended') return false;
        if (s.deadline && String(s.deadline) < today) return false;
        return true;
      });
      active.sort(function (a, b) {
        var da = a.s.deadline || '9999-99-99', db = b.s.deadline || '9999-99-99';
        if (da !== db) return da < db ? -1 : 1;
        return a.i - b.i;
      });
      var top = active.slice(0, 5).map(function (x) { return x.s; });
      var lines = ['🏷️ 돈줍는날 오늘의 브랜드 세일 TOP ' + top.length];
      top.forEach(function (s, n) {
        var when = s.deadline ? fmtDate(s.deadline).slice(5).replace(/^0/, '').replace(/\.0?/, '/') + ' 마감' : (s.periodLabel || '진행 중');
        lines.push((n + 1) + ') ' + clip(s.brand + ' ' + s.title, 46) + ' — ' + when);
      });
      lines.push('👉 오늘 안 챙기면 손해! ' + SITE + '/sale/');
      return lines.join('\n');
    });
  }

  /* ===== /bank/ ===== */
  function buildBank() {
    return fetchJson('/bank/rates.json').then(function (list) {
      if (!Array.isArray(list)) list = [];
      var active = list.map(function (r, i) { return { r: r, i: i }; }).filter(function (x) {
        var r = x.r;
        if (!r || !r.name) return false;
        if (String(r.status || '').toLowerCase() === 'ended') return false;
        var today = seoulToday();
        if (r.deadline && String(r.deadline) < today) return false;
        if (r.eventEnd && String(r.eventEnd) < today) return false;
        return Number(r.maxRate) > 0;
      });
      active.sort(function (a, b) {
        var ha = a.r.isHot ? 1 : 0, hb = b.r.isHot ? 1 : 0;
        if (ha !== hb) return hb - ha;
        var na = a.r.isNew ? 1 : 0, nb = b.r.isNew ? 1 : 0;
        if (na !== nb) return nb - na;
        var d = Number(b.r.maxRate) - Number(a.r.maxRate);
        if (d !== 0) return d;
        return a.i - b.i;
      });
      var top = active.slice(0, 5).map(function (x) { return x.r; });
      var lines = ['💰 돈줍는날 오늘의 재테크 TOP ' + top.length];
      top.forEach(function (r, n) {
        var tail = r.type || '';
        if (r.deadline) tail += (tail ? ' · ' : '') + '~' + fmtDate(r.deadline);
        lines.push((n + 1) + ') ' + clip(r.bank + ' ' + r.name, 40) + ' — 최고 연 ' + Number(r.maxRate).toFixed(2) + '%' + (tail ? ' (' + tail + ')' : ''));
      });
      lines.push('👉 공식 공지 기준 단순 정보(가입 권유 아님) · ' + SITE + '/bank/');
      return lines.join('\n');
    });
  }

  var BUILDERS = { hotdeal: buildHotdeal, sale: buildSale, bank: buildBank };

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.top5-btn[data-top5]') : null;
    if (!btn) return;
    e.preventDefault();
    var kind = btn.getAttribute('data-top5');
    var builder = BUILDERS[kind];
    if (!builder || btn.disabled) return;
    btn.disabled = true;
    builder().then(function (text) {
      btn.disabled = false;
      copyText(text, btn);
    }).catch(function () {
      btn.disabled = false;
      showToast('목록을 불러오지 못했어요. 잠시 후 다시 눌러 주세요');
    });
  });
})();
