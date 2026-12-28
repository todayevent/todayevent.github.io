/* 공유하기 · 링크 복사 (전 페이지 공통). 마크업의 [data-share-bar] 안에서만 동작한다. */
(function () {
  var bar = document.querySelector('[data-share-bar]');
  if (!bar) return;

  var toastEl = bar.querySelector('.share-toast');
  var toastTimer = null;
  var toastClearTimer = null;
  var COPY_MSG = '복사됐어요! 카톡방에 붙여넣기 하세요';
  var COPY_FAIL = '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요';

  function cleanUrl() {
    try {
      var u = new URL(window.location.href);
      u.hash = '';
      var drop = [];
      u.searchParams.forEach(function (value, key) {
        if (/^(utm_|fbclid$|gclid$|igshid$|naver_bbs_cd$|ref$|ref_src$|spm$)/i.test(key)) drop.push(key);
      });
      for (var i = 0; i < drop.length; i++) u.searchParams.delete(drop[i]);
      return u.toString();
    } catch (e) {
      return window.location.href.split('#')[0];
    }
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    if (toastClearTimer) clearTimeout(toastClearTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-show');
      toastClearTimer = setTimeout(function () {
        if (!toastEl.classList.contains('is-show')) toastEl.textContent = '';
      }, 240);
    }, 2000);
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
    } catch (e) {
      return false;
    }
  }

  function copyLink() {
    var url = cleanUrl();
    var done = function () { showToast(COPY_MSG); };
    var fail = function () {
      if (fallbackCopy(url)) done();
      else showToast(COPY_FAIL);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(fail);
    } else {
      fail();
    }
  }

  function shareLink() {
    var url = cleanUrl();
    var title = document.title;
    var desc = '';
    var meta = document.querySelector('meta[name="description"]');
    if (meta) desc = meta.getAttribute('content') || '';
    if (navigator.share) {
      try {
        navigator.share({ title: title, text: desc || title, url: url }).then(function () {
          showToast('공유 완료!');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyLink();
        });
      } catch (e) {
        copyLink();
      }
    } else {
      copyLink();
    }
  }

  bar.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-share-action]') : null;
    if (!btn || !bar.contains(btn)) return;
    var action = btn.getAttribute('data-share-action');
    if (action === 'share') shareLink();
    else if (action === 'copy') copyLink();
  });
})();
