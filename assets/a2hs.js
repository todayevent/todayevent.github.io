/* 📌 홈 화면 추가 안내 모달 (전 8개 코너 공통 · assets/a2hs.css와 한 쌍)
   - 자동 팝업·플로팅 배너 없음: 사용자가 #pinHomeBtn(.pin-btn)을 눌렀을 때만 모달이 열린다.
   - 모달 마크업은 이 파일에서 한 번만 정의해 모든 페이지가 같은 내용을 쓴다(중복 0).
   - UA를 감지해 해당 기기 안내를 맨 위로 옮기고 강조("이 기기")한다.
   - 🔗 주소 복사는 어느 코너에서 눌러도 메인 주소 https://todayevent.github.io/ 를 복사한다.
   - beforeinstallprompt가 오면 "📲 홈 화면에 바로 추가" 버튼을 노출한다. API 호출·외부 스크립트 없음. */
(function () {
  var openBtn = document.getElementById('pinHomeBtn');
  if (!openBtn) return;

  var MODAL_HTML = [
    '<!-- 📌 홈 화면 추가 안내 모달 (버튼을 누를 때만 열림 · 자동 팝업 아님) -->',
    '<div class="pin-modal" id="pinModal" hidden>',
    '  <div class="pin-backdrop" data-pin-close aria-hidden="true"></div>',
    '  <div class="pin-sheet" role="dialog" aria-modal="true" aria-labelledby="pinTitle" aria-describedby="pinDesc" tabindex="-1">',
    '    <button type="button" class="pin-close" id="pinClose" aria-label="닫기">✕</button>',
    '    <h2 class="pin-title" id="pinTitle">📌 홈 화면에 추가</h2>',
    '    <p class="pin-desc" id="pinDesc">한 번 추가하면 다음부터 앱처럼 바로 열 수 있어요.</p>',
    '    <button type="button" class="pin-install" id="pinInstallBtn" hidden>📲 홈 화면에 바로 추가</button>',
    '    <ul class="pin-guide" id="pinGuide">',
    '      <li class="pin-guide-item" data-pin-device="android">',
    '        <span class="pin-guide-badge">Android<span class="pin-here">이 기기</span></span>',
    '        <span class="pin-guide-text">Chrome·Samsung Internet에서 우측 상단 <b>⋮</b> 또는 하단 <b>≡</b> → <b>홈 화면에 추가</b></span>',
    '      </li>',
    '      <li class="pin-guide-item" data-pin-device="iphone">',
    '        <span class="pin-guide-badge">iPhone<span class="pin-here">이 기기</span></span>',
    '        <span class="pin-guide-text">Safari 하단 공유 <b>⬆️</b> 버튼 → <b>홈 화면에 추가</b></span>',
    '      </li>',
    '      <li class="pin-guide-item" data-pin-device="kakao">',
    '        <span class="pin-guide-badge">카카오톡<span class="pin-here">이 기기</span></span>',
    '        <span class="pin-guide-text">우측 하단 <b>⋮</b> → <b>다른 브라우저로 열기</b> 후 홈 화면에 추가</span>',
    '      </li>',
    '      <li class="pin-guide-item" data-pin-device="pc">',
    '        <span class="pin-guide-badge">PC<span class="pin-here">이 기기</span></span>',
    '        <span class="pin-guide-text"><b>Ctrl + D</b> (Mac: <b>⌘ + D</b>) 로 즐겨찾기·북마크</span>',
    '      </li>',
    '    </ul>',
    '    <button type="button" class="pin-copy" id="pinCopyBtn">🔗 주소 복사</button>',
    '    <p class="pin-foot">매일 새로운 무로그인 이벤트·쿠폰·핫딜을 바로 확인하세요.</p>',
    '  </div>',
    '</div>'
  ].join('\n');

  var modal = document.getElementById('pinModal');
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend', MODAL_HTML);
    modal = document.getElementById('pinModal');
  }
  if (!modal) return;

  var sheet = modal.querySelector('.pin-sheet');
  var closeBtn = document.getElementById('pinClose');
  var guideEl = document.getElementById('pinGuide');
  var copyBtn = document.getElementById('pinCopyBtn');
  var installBtn = document.getElementById('pinInstallBtn');
  var SITE_URL = 'https://todayevent.github.io/';
  var deferredPrompt = null;
  var lastFocus = null;
  var copyTimer = null;

  function detectDevice() {
    var ua = navigator.userAgent || '';
    var touchMac = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    if (/KAKAOTALK/i.test(ua)) return 'kakao';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || touchMac) return 'iphone';
    return 'pc';
  }

  function highlightDevice() {
    if (!guideEl) return;
    var items = guideEl.querySelectorAll('.pin-guide-item');
    var device = detectDevice();
    var match = null;
    for (var i = 0; i < items.length; i++) {
      var on = items[i].getAttribute('data-pin-device') === device;
      items[i].classList.toggle('is-primary', on);
      if (on) match = items[i];
    }
    if (match && guideEl.firstElementChild !== match) guideEl.insertBefore(match, guideEl.firstElementChild);
  }

  function openModal() {
    lastFocus = document.activeElement;
    highlightDevice();
    modal.hidden = false;
    document.documentElement.classList.add('pin-open');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.documentElement.classList.remove('pin-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  openBtn.addEventListener('click', openModal);
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) {
    if (e.target === modal || (e.target.classList && e.target.classList.contains('pin-backdrop'))) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (modal.hidden) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key === 'Tab' && sheet) {
      var focusable = sheet.querySelectorAll('button:not([hidden]), [href], [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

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
    } catch (err) {
      return false;
    }
  }

  function showCopied() {
    if (!copyBtn) return;
    copyBtn.classList.add('is-copied');
    copyBtn.textContent = '✅ 복사됐어요!';
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(function () {
      copyBtn.classList.remove('is-copied');
      copyBtn.textContent = '🔗 주소 복사';
    }, 2000);
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SITE_URL).then(showCopied).catch(function () {
          if (fallbackCopy(SITE_URL)) showCopied();
          else {
            copyBtn.textContent = '복사가 안 됐어요. 주소창 링크를 길게 눌러 복사해 주세요';
          }
        });
      } else if (fallbackCopy(SITE_URL)) {
        showCopied();
      } else {
        copyBtn.textContent = '복사가 안 됐어요. 주소창 링크를 길게 눌러 복사해 주세요';
      }
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    if (installBtn) installBtn.hidden = true;
  });

  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      try {
        promptEvent.prompt();
        if (promptEvent.userChoice && promptEvent.userChoice.then) {
          promptEvent.userChoice.then(function (choice) {
            installBtn.hidden = true;
            if (choice && choice.outcome === 'accepted') closeModal();
          }).catch(function () {});
        }
      } catch (err) {
        installBtn.hidden = true;
      }
    });
  }
})();
