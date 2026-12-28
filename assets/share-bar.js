/* 개별 이벤트·핫딜 카드 공유 버튼 (전 페이지 공통).
   [data-share-url] 버튼을 누르면 navigator.share()(모바일) 또는 클립보드 복사(PC·폴백) 후
   하단 토스트를 2초 표시한다. 상단 공유 바([data-share-bar])는 더 이상 사용하지 않는다. */
(function () {
  var toastEl = null;
  var toastTimer = null;
  var toastClearTimer = null;
  var COPY_MSG = '복사됐어요! 카톡방에 붙여넣기 하세요';
  var COPY_FAIL = '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요';
  var SHARE_DONE = '공유 완료!';

  function getToast() {
    if (toastEl && document.body.contains(toastEl)) return toastEl;
    toastEl = document.querySelector('[data-share-toast]');
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'share-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      toastEl.setAttribute('data-share-toast', '');
      document.body.appendChild(toastEl);
    }
    return toastEl;
  }

  function showToast(msg) {
    var el = getToast();
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    if (toastClearTimer) clearTimeout(toastClearTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
      toastClearTimer = setTimeout(function () {
        if (!el.classList.contains('is-show')) el.textContent = '';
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

  function buildShare(btn) {
    var title = btn.getAttribute('data-share-title') || document.title;
    var meta = btn.getAttribute('data-share-meta') || '';
    var url = btn.getAttribute('data-share-url') || '';
    var note = btn.getAttribute('data-share-note') || '';
    var lines = [title];
    if (meta) lines.push(meta);
    if (url) lines.push(url);
    if (note) lines.push(note);
    return { title: title, text: lines.join('\n') };
  }

  function copyText(text) {
    var done = function () { showToast(COPY_MSG); };
    var fail = function () {
      if (fallbackCopy(text)) done();
      else showToast(COPY_FAIL);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fail);
    } else {
      fail();
    }
  }

  function shareButton(btn) {
    var data = buildShare(btn);
    if (navigator.share) {
      try {
        navigator.share({ title: data.title, text: data.text }).then(function () {
          showToast(SHARE_DONE);
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyText(data.text);
        });
      } catch (e) {
        copyText(data.text);
      }
    } else {
      copyText(data.text);
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-share-url]') : null;
    if (!btn) return;
    e.preventDefault();
    shareButton(btn);
  });
})();
