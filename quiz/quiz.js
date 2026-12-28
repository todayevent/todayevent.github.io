/* 오늘의 줍줍노트 /quiz/ — 짠테크 등급 테스트 & 오늘의 생활 상식 10문제
   로그인·API 호출 없이 브라우저 안에서만 동작한다. */
(function () {
  'use strict';

  var QUIZ_URL = 'https://todayevent.github.io/quiz/';
  var PROMO_LINE = '무로그인 이벤트·최저가 핫딜·생활 계산기 👉 https://todayevent.github.io/';
  var TOAST_COPY = '복사됐어요! 카톡방에 붙여넣고 친구 등급도 확인해 보세요';
  var TOAST_FAIL = '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요';
  var TOAST_SHARED = '공유 완료! 친구 등급도 확인해 보세요';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var TOAST_TIMER = null;

  /* ---------------- 탭 1: 2027년 나의 짠테크 등급 테스트 (8문항) ---------------- */
  var GRADE_QUESTIONS = [
    {
      q: '새해 첫 월급날, 내가 가장 먼저 하는 일은?',
      o: [
        { t: '통장 잔고부터 확인한다', p: 2 },
        { t: '고정지출·구독료부터 점검한다', p: 4 },
        { t: '적금·청약 자동이체부터 확인한다', p: 3 },
        { t: '일단 맛있는 거 먹고 시작한다', p: 1 }
      ]
    },
    {
      q: '마트에서 ‘1+1’ 행사를 보면 나는?',
      o: [
        { t: '세일이니까 일단 집는다', p: 2 },
        { t: '100g당 단가를 계산해 비교한다', p: 4 },
        { t: '원래 살 것만, 1+1이면 산다', p: 3 },
        { t: '눈에 띄는 대로 다 담는다', p: 1 }
      ]
    },
    {
      q: '안 쓰는 물건이 서랍에 쌓였을 때?',
      o: [
        { t: '그냥 버린다', p: 1 },
        { t: '일단 서랍에 더 넣어 둔다', p: 2 },
        { t: '중고거래로 판다', p: 4 },
        { t: '지인에게 나눔한다', p: 3 }
      ]
    },
    {
      q: '휴대폰 약정이 끝난 지 1년이 넘었다. 나는?',
      o: [
        { t: '가끔 비교해 보지만 그대로 쓴다', p: 3 },
        { t: '약정 끝난 날 알림을 맞춰 요금제를 점검한다', p: 4 },
        { t: '귀찮아서 그냥 쓴다', p: 2 },
        { t: '내 요금이 얼마인지 잘 모른다', p: 1 }
      ]
    },
    {
      q: '카드 포인트·마일리지가 쌓여 있으면?',
      o: [
        { t: '있는 줄은 아는데 잘 안 쓴다', p: 2 },
        { t: '소멸 전에 계좌 입금·사용한다', p: 4 },
        { t: '가끔 확인하고 쓴다', p: 3 },
        { t: '어디에 있는지도 모른다', p: 1 }
      ]
    },
    {
      q: '‘진짜 최저가인가?’ 싶은 상품을 보면?',
      o: [
        { t: '리뷰만 보고 산다', p: 2 },
        { t: '최근 30일 가격 이력·최저가를 비교한다', p: 4 },
        { t: '눈에 띄면 바로 결제한다', p: 1 },
        { t: '몇 군데 가격을 비교해 본다', p: 3 }
      ]
    },
    {
      q: '무료 이벤트·응모를 보면 나는?',
      o: [
        { t: '당첨 잘 안 될 것 같아 넘긴다', p: 2 },
        { t: '조건 확인 후 마감일을 챙겨 응모한다', p: 4 },
        { t: '간단한 것만 가끔 응모한다', p: 3 },
        { t: '시간 아까워서 안 한다', p: 1 }
      ]
    },
    {
      q: '연말정산 시즌이 다가오면?',
      o: [
        { t: '회사가 알아서 해 주겠지 한다', p: 2 },
        { t: '공제 항목·서류를 미리 챙긴다', p: 4 },
        { t: '간소화 서비스가 열리면 확인한다', p: 3 },
        { t: '그런 게 있는지도 까먹고 산다', p: 1 }
      ]
    }
  ];
  var MAX_GRADE = GRADE_QUESTIONS.length * 4; /* 32점 */

  var GRADES = [
    {
      min: 29, key: 'master', emoji: '🏆', name: '상위 1% 줍줍 마스터',
      summary: '새는 돈 제로! 알뜰함이 몸에 밴 진짜 고수예요.',
      desc: '고정지출·포인트·최저가까지 알아서 챙기는 타입이에요. 2027년에는 아낀 돈을 굴려 볼 차례예요.',
      rec: {
        label: '🎁 1분컷 이벤트',
        desc: '무로그인으로 1분 만에 끝나는 이벤트만 골라 매일 챙겨 보세요.',
        href: '/',
        cta: '1분컷 이벤트 보러 가기'
      }
    },
    {
      min: 24, key: 'level2', emoji: '🥇', name: '알뜰 만렙',
      summary: '쓸 곳은 아끼고, 알뜰함은 만렙 직전!',
      desc: '필요한 것만 알뜰하게 사는 감각이 있어요. 최저가 핫딜만 쏙쏙 골라 담으면 마스터 자리도 노려볼 만해요.',
      rec: {
        label: '🔥 핫딜',
        desc: '검증된 최저가 핫딜만 골라 담은 오늘의 특가를 확인해 보세요.',
        href: '/hotdeal/',
        cta: '오늘의 핫딜 보러 가기'
      }
    },
    {
      min: 18, key: 'level3', emoji: '🎯', name: '평타 생활러',
      summary: '딱 평균만큼 아끼는 무난한 생활러예요.',
      desc: '기본은 하는데 딱 한 끗이 아쉬워요. 실구매가 계산기로 할인·포인트를 계산하면 바로 등급이 올라가요.',
      rec: {
        label: '🧮 계산기',
        desc: '할인 실구매가·단가 비교·예적금 이자까지 입력하는 즉시 계산해요.',
        href: '/calc/',
        cta: '생활 계산기 써 보기'
      }
    },
    {
      min: 13, key: 'level4', emoji: '🚨', name: '새는 돈 주의보',
      summary: '모르는 사이에 새는 돈이 꽤 있어요.',
      desc: '구독료·카드 포인트·통신비부터 점검해 보세요. 연말정산 공제 하나만 챙겨도 환급금이 달라져요.',
      rec: {
        label: '🧾 연말정산 꿀팁',
        desc: '2027년 연말정산 간소화 서비스 1월 15일 개통! 조회 순서와 누락 의료비 대처법을 정리했어요.',
        href: '/guide/year-end-tax-simplified-2027.html',
        cta: '연말정산 꿀팁 보기'
      }
    },
    {
      min: 0, key: 'level5', emoji: '💸', name: '통장 다이어트 시급',
      summary: '통장에 머무는 시간이 너무 짧아요.',
      desc: '작은 습관 하나면 충분해요. 12월 31일 전에 챙겨야 할 연말 생활 점검표부터 함께 확인해 보세요.',
      rec: {
        label: '🧾 연말정산 꿀팁',
        desc: '국가건강검진·연금저축·자동차세·카드 포인트까지, 12월 31일 전에 챙길 항목을 한 장으로 모았어요.',
        href: '/guide/year-end-checklist-2026.html',
        cta: '연말 생활 점검표 보기'
      }
    }
  ];

  /* ---------------- 탭 2: 오늘의 생활 상식 10문제 ---------------- */
  var COMMON_QUESTIONS = [
    {
      q: '2026년 귀속 연말정산 간소화 서비스가 2027년에 문을 여는 날은?',
      options: ['1월 1일', '1월 15일', '1월 5일', '2월 1일'],
      answer: 1,
      explain: '국세청은 2027년 1월 15일(금) 개통 예정이라고 밝혔어요. 회사가 일괄제공 서비스를 쓰면 근로자는 1월 19일까지 동의하면 됩니다.'
    },
    {
      q: '연말정산 소득공제 때 신용카드(15%)보다 공제율이 2배 높은 결제 수단은?',
      options: ['체크카드·현금영수증 (30%)', '신용카드', '상품권', '계좌이체'],
      answer: 0,
      explain: '총급여의 25%를 넘는 사용액부터 신용카드는 15%, 체크카드·현금영수증은 30%를 소득공제 받아요.'
    },
    {
      q: '카드 포인트를 한 번에 조회하고 본인 계좌로 받을 수 있는 공식 사이트는?',
      options: ['국세청 홈택스', '우체국', '여신금융협회 카드포인트 통합조회 (cardpoint.or.kr)', '국민건강보험공단'],
      answer: 2,
      explain: '카드포인트 통합조회(cardpoint.or.kr)에서 카드사별 잔액과 소멸예정 월을 확인하고, 1포인트부터 본인 명의 계좌로 받을 수 있어요.'
    },
    {
      q: '카드 포인트는 보통 언제 소멸할까요?',
      options: ['매년 12월 31일에 한꺼번에', '1년이 지나면 바로', '소멸되지 않는다', '적립일로부터 5년이 지나면 오래된 것부터'],
      answer: 3,
      explain: '보통 적립일로부터 5년이 지나면 먼저 쌓인 것부터 소멸해요. 통합조회에서 ‘소멸예정 월’을 확인해 두세요.'
    },
    {
      q: '‘13월의 월급’이라고 불리는 것은?',
      options: ['연말정산 뒤 돌려받는 환급금', '설·추석 상여금', '연차수당', '청약 당첨금'],
      answer: 0,
      explain: '1~2월 연말정산에서 과납한 세금을 돌려받는 환급금을 흔히 ‘13월의 월급’이라고 불러요.'
    },
    {
      q: '2026년 귀속 연금저축·IRP 세액공제를 받으려면 납입은 언제까지 해야 할까요?',
      options: ['2027년 1월 15일까지', '2027년 2월 말까지', '2026년 12월 31일까지', '2027년 4월 30일까지'],
      answer: 2,
      explain: '2026년 귀속 세액공제는 2026년 12월 31일까지 입금돼야 해요. 연금저축·IRP 합산 공제 한도는 연 900만원(연금저축 600만원)입니다.'
    },
    {
      q: '번호이동·해지 뒤 남은 통신 미환급금을 조회할 수 있는 곳은?',
      options: ['위택스', '스마트초이스 (smartchoice.or.kr)', '홈택스', '휴면예금 찾아줌'],
      answer: 1,
      explain: '통신 미환급액은 한국통신사업자연합회 스마트초이스에서 조회해요. 조회 시간은 오전 9시~오후 8시, 공휴일은 쉬어요.'
    },
    {
      q: '무로그인 이벤트에 참여할 때 가장 안전한 방법은?',
      options: [
        '당첨 확률이 높아지니 주민등록번호부터 입력한다',
        '문자로 온 단축 링크에 비밀번호를 입력한다',
        '상품권을 받으려면 OTP 번호를 알려준다',
        '공식 홈페이지·기관 계정인지 확인하고, 계좌 비밀번호·인증번호는 절대 입력하지 않는다'
      ],
      answer: 3,
      explain: '응모 전 운영 주체와 개인정보 요구 범위를 확인하고, 계좌 비밀번호·OTP·인증번호는 어디에도 입력하지 마세요. 공식 주소를 직접 입력해 들어가는 게 안전해요.'
    },
    {
      q: '성인이 심정지로 쓰러졌을 때 심폐소생술(CPR) 가슴압박의 속도와 깊이는?',
      options: ['분당 100~120회, 약 5cm', '분당 30~40회, 약 1cm', '분당 200회 이상, 약 10cm', '3초에 한 번, 깊이는 상관없다'],
      answer: 0,
      explain: '2025 한국 심폐소생술 지침은 성인 가슴압박을 분당 100~120회, 약 5cm 깊이로 권장해요. 먼저 119에 신고부터!'
    },
    {
      q: '질병관리청이 권장하는 올바른 손 씻기 방법은?',
      options: ['물에 손끝만 3초 담그기', '손수건으로 닦기만 하기', '흐르는 물에 비누로 30초 이상 꼼꼼하게', '손소독제를 1초 문지르기'],
      answer: 2,
      explain: '질병관리청은 물과 비누를 이용해 30초 이상 꼼꼼하게 손을 씻을 것을 권장해요. 손을 씻은 뒤에는 물기를 잘 말려 주세요.'
    }
  ];

  /* ---------------- 상태 ---------------- */
  var activeTab = 'grade';
  var grade = { idx: 0, score: 0, lock: false, result: null };
  var common = { idx: 0, score: 0, wrong: [], answered: false };

  function $(id) { return document.getElementById(id); }

  function setText(el, text) { if (el) el.textContent = text; }

  function resetChildren(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  function showToast(msg) {
    var toast = $('quizToast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-show');
    if (TOAST_TIMER) clearTimeout(TOAST_TIMER);
    TOAST_TIMER = setTimeout(function () {
      toast.classList.remove('is-show');
    }, 2600);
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

  function copyText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          resolve(true);
        }).catch(function () {
          resolve(fallbackCopy(text));
        });
      } else {
        resolve(fallbackCopy(text));
      }
    });
  }

  function shareOrCopy(text) {
    if (navigator.share) {
      try {
        navigator.share({ title: '오늘의 줍줍노트 짠테크 테스트·상식 퀴즈', text: text }).then(function () {
          showToast(TOAST_SHARED);
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyText(text).then(function (ok) {
            showToast(ok ? TOAST_COPY : TOAST_FAIL);
          });
        });
        return;
      } catch (e) {
        /* fall through to clipboard */
      }
    }
    copyText(text).then(function (ok) {
      showToast(ok ? TOAST_COPY : TOAST_FAIL);
    });
  }

  function syncAffiliates() {
    var box = $('affiliates');
    if (!box) return;
    var show = false;
    if (activeTab === 'grade') show = !$('gradeResult').hidden;
    else show = !$('commonResult').hidden;
    box.hidden = !show;
  }

  function scrollToPanel(id) {
    var el = $(id);
    if (!el || !el.scrollIntoView) return;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      el.scrollIntoView();
    }
  }

  /* ---------------- 탭 1 로직 ---------------- */
  function startGrade() {
    grade.idx = 0;
    grade.score = 0;
    grade.lock = false;
    grade.result = null;
    $('gradeIntro').hidden = true;
    $('gradeResult').hidden = true;
    $('gradePlay').hidden = false;
    renderGradeQuestion();
    syncAffiliates();
    scrollToPanel('panel-grade');
  }

  function renderGradeQuestion() {
    var q = GRADE_QUESTIONS[grade.idx];
    var total = GRADE_QUESTIONS.length;
    setText($('gradeStep'), (grade.idx + 1) + ' / ' + total);
    $('gradeBar').style.width = Math.round(((grade.idx + 1) / total) * 100) + '%';
    var prog = $('gradeProgress');
    prog.setAttribute('aria-valuenow', String(grade.idx + 1));
    prog.setAttribute('aria-valuemax', String(total));
    setText($('gradeQ'), (grade.idx + 1) + '. ' + q.q);

    var box = $('gradeOptions');
    resetChildren(box);
    q.o.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      var key = document.createElement('span');
      key.className = 'opt-key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = LETTERS[i];
      var label = document.createElement('span');
      label.className = 'opt-text';
      label.textContent = opt.t;
      btn.appendChild(key);
      btn.appendChild(label);
      btn.addEventListener('click', function () { pickGrade(i, btn); });
      box.appendChild(btn);
    });
  }

  function pickGrade(i, btn) {
    if (grade.lock) return;
    grade.lock = true;
    var q = GRADE_QUESTIONS[grade.idx];
    grade.score += q.o[i].p;
    btn.classList.add('is-picked');
    var buttons = $('gradeOptions').querySelectorAll('.opt-btn');
    for (var k = 0; k < buttons.length; k++) buttons[k].disabled = true;
    setTimeout(function () {
      grade.lock = false;
      grade.idx += 1;
      if (grade.idx >= GRADE_QUESTIONS.length) finishGrade();
      else renderGradeQuestion();
    }, 200);
  }

  function gradeForScore(score) {
    for (var i = 0; i < GRADES.length; i++) {
      if (score >= GRADES[i].min) return GRADES[i];
    }
    return GRADES[GRADES.length - 1];
  }

  function finishGrade() {
    var res = gradeForScore(grade.score);
    grade.result = res;
    $('gradePlay').hidden = true;
    $('gradeResult').hidden = false;

    var badge = $('gradeEmoji');
    badge.textContent = res.emoji;
    badge.setAttribute('data-grade', res.key);
    setText($('gradeName'), res.name);
    setText($('gradeScore'), grade.score + ' / ' + MAX_GRADE + '점');
    setText($('gradeSummary'), res.summary);
    setText($('gradeDesc'), res.desc);

    setText($('recLabel'), res.rec.label);
    setText($('recDesc'), res.rec.desc);
    var link = $('recLink');
    link.setAttribute('href', res.rec.href);
    setText(link, res.rec.cta + ' →');

    syncAffiliates();
    scrollToPanel('panel-grade');
  }

  function buildGradeShareText() {
    var res = grade.result;
    if (!res) return '';
    return [
      '🎯 2027년 나의 짠테크 등급: ' + res.name + ' (' + grade.score + '/' + MAX_GRADE + '점)',
      res.summary,
      '👉 나도 테스트하기: ' + QUIZ_URL,
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 2 로직 ---------------- */
  function startCommon() {
    common.idx = 0;
    common.score = 0;
    common.wrong = [];
    common.answered = false;
    $('commonIntro').hidden = true;
    $('commonResult').hidden = true;
    $('commonPlay').hidden = false;
    renderCommonQuestion();
    syncAffiliates();
    scrollToPanel('panel-common');
  }

  function renderCommonQuestion() {
    common.answered = false;
    var q = COMMON_QUESTIONS[common.idx];
    var total = COMMON_QUESTIONS.length;
    setText($('commonStep'), (common.idx + 1) + ' / ' + total);
    $('commonBar').style.width = Math.round(((common.idx + 1) / total) * 100) + '%';
    var prog = $('commonProgress');
    prog.setAttribute('aria-valuenow', String(common.idx + 1));
    prog.setAttribute('aria-valuemax', String(total));
    setText($('commonQ'), (common.idx + 1) + '. ' + q.q);

    var fb = $('commonFeedback');
    fb.hidden = true;
    fb.className = 'q-feedback';
    setText($('commonFbTitle'), '');
    setText($('commonFbExplain'), '');
    $('commonNext').hidden = true;

    var box = $('commonOptions');
    resetChildren(box);
    q.options.forEach(function (optText, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      var key = document.createElement('span');
      key.className = 'opt-key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = LETTERS[i];
      var label = document.createElement('span');
      label.className = 'opt-text';
      label.textContent = optText;
      btn.appendChild(key);
      btn.appendChild(label);
      btn.addEventListener('click', function () { answerCommon(i); });
      box.appendChild(btn);
    });
  }

  function answerCommon(i) {
    if (common.answered) return;
    common.answered = true;
    var q = COMMON_QUESTIONS[common.idx];
    var ok = i === q.answer;
    if (ok) {
      common.score += 1;
    } else {
      common.wrong.push({ q: q.q, answer: q.options[q.answer] });
    }

    var buttons = $('commonOptions').querySelectorAll('.opt-btn');
    for (var k = 0; k < buttons.length; k++) {
      buttons[k].disabled = true;
      if (k === q.answer) buttons[k].classList.add('is-correct');
      else if (k === i) buttons[k].classList.add('is-wrong');
    }

    var fb = $('commonFeedback');
    fb.hidden = false;
    fb.className = 'q-feedback ' + (ok ? 'is-ok' : 'is-no');
    setText($('commonFbTitle'), ok ? '⭕ 정답이에요!' : '❌ 아쉬워요! 정답은 ' + q.options[q.answer]);
    setText($('commonFbExplain'), q.explain);

    var next = $('commonNext');
    next.hidden = false;
    setText(next, common.idx === COMMON_QUESTIONS.length - 1 ? '점수 확인하기 →' : '다음 문제 →');
    try { next.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }

  function nextCommon() {
    if (!common.answered) return;
    common.idx += 1;
    if (common.idx >= COMMON_QUESTIONS.length) finishCommon();
    else renderCommonQuestion();
  }

  function commonTier(score) {
    if (score >= 10) return { title: '🏆 만점! 오늘의 상식왕', summary: '10문제 전부 정답! 오늘의 상식은 완벽해요.' };
    if (score >= 8) return { title: '🌟 훌륭해요! 상식 부자', summary: '거의 다 맞혔어요. 아쉬운 문제 해설만 챙기면 완벽해요.' };
    if (score >= 6) return { title: '👍 평균 이상! 조금만 더', summary: '기본기는 탄탄해요. 틀린 문제 하나만 복습해 보세요.' };
    return { title: '📚 복습하면 바로 늘어요', summary: '오늘 알게 된 것만 기억해도 내일 생활이 달라져요.' };
  }

  function finishCommon() {
    var total = COMMON_QUESTIONS.length;
    var tier = commonTier(common.score);
    $('commonPlay').hidden = true;
    $('commonResult').hidden = false;

    setText($('commonScore'), String(common.score));
    setText($('commonScoreMax'), '/ ' + total + '점');
    setText($('commonTitle'), tier.title);
    setText($('commonSummary'), tier.summary);

    var review = $('commonReview');
    var list = $('commonWrongList');
    resetChildren(list);
    if (common.wrong.length > 0) {
      review.hidden = false;
      common.wrong.forEach(function (item) {
        var li = document.createElement('li');
        var qEl = document.createElement('strong');
        qEl.textContent = item.q;
        li.appendChild(qEl);
        li.appendChild(document.createTextNode(' → 정답: ' + item.answer));
        list.appendChild(li);
      });
    } else {
      review.hidden = true;
    }

    syncAffiliates();
    scrollToPanel('panel-common');
  }

  function buildCommonShareText() {
    var total = COMMON_QUESTIONS.length;
    var tier = commonTier(common.score);
    var titlePlain = tier.title.replace(/^\S+\s+/, '');
    return [
      '🧠 오늘의 생활 상식 퀴즈 ' + common.score + '/' + total + '점 — ' + titlePlain,
      tier.summary,
      '👉 나도 풀어보기: ' + QUIZ_URL,
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 전환 ---------------- */
  var TAB_NAMES = ['grade', 'common'];

  function selectTab(name, updateHash) {
    if (TAB_NAMES.indexOf(name) < 0) name = 'grade';
    activeTab = name;
    TAB_NAMES.forEach(function (t) {
      var tab = $('tab-' + t);
      var panel = $('panel-' + t);
      var on = t === name;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
      panel.hidden = !on;
    });
    syncAffiliates();
    if (updateHash) {
      try {
        history.replaceState(null, '', '#' + name);
      } catch (e) { /* file:// or sandboxed */ }
    }
  }

  function init() {
    $('gradeStart').addEventListener('click', startGrade);
    $('gradeRetry').addEventListener('click', startGrade);
    $('gradeShare').addEventListener('click', function () {
      var text = buildGradeShareText();
      if (text) shareOrCopy(text);
    });

    $('commonStart').addEventListener('click', startCommon);
    $('commonRetry').addEventListener('click', startCommon);
    $('commonNext').addEventListener('click', nextCommon);
    $('commonShare').addEventListener('click', function () {
      shareOrCopy(buildCommonShareText());
    });

    var tabButtons = document.querySelectorAll('.quiz-tab');
    for (var i = 0; i < tabButtons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          selectTab(btn.getAttribute('data-quiz-tab'), true);
        });
        btn.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          var idx = TAB_NAMES.indexOf(btn.getAttribute('data-quiz-tab'));
          var nextIdx = e.key === 'ArrowRight' ? (idx + 1) % TAB_NAMES.length : (idx + TAB_NAMES.length - 1) % TAB_NAMES.length;
          var nextName = TAB_NAMES[nextIdx];
          selectTab(nextName, true);
          $('tab-' + nextName).focus();
        });
      })(tabButtons[i]);
    }

    var initial = 'grade';
    try {
      if (location.hash === '#common' || location.hash === '#quiz') initial = 'common';
    } catch (e) { /* ignore */ }
    selectTab(initial, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
