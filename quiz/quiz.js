/* 오늘의 줍줍노트 /quiz/ — 소비 성향 16유형 테스트 · 짠테크 등급 테스트 · 오늘의 생활 상식 10문제
   로그인·API 호출 없이 브라우저 안에서만 동작한다.
   소비 성향 16유형은 오늘의 줍줍노트가 자체 설계한 독창 4축(P/F · D/T · S/E · A/G) 체계다. */
(function () {
  'use strict';

  var QUIZ_URL = 'https://todayevent.github.io/quiz/';
  var PROMO_LINE = '무로그인 이벤트·최저가 핫딜·생활 계산기 👉 https://todayevent.github.io/';
  var TOAST_COPY = '복사됐어요! 카톡방에 붙여넣고 친구 등급도 확인해 보세요';
  var TOAST_FAIL = '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요';
  var TOAST_SHARED = '공유 완료! 친구 등급도 확인해 보세요';
  var TOAST_TYPE_COPY = '복사됐어요! 카톡방에 붙여넣고 친구 유형도 확인해 보세요';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var TOAST_TIMER = null;


  /* ---------------- 탭 1: 나의 소비 성향 16유형 테스트 (자체 제작 4축 · 12문항) ---------------- */
  var TYPE_AXES = [
    {
      a: { code: 'P', name: '계획형', desc: '사기 전 계획표부터' },
      b: { code: 'F', name: '즉흥 감각형', desc: '꽂히면 바로' }
    },
    {
      a: { code: 'D', name: '할인·가성비 집착형', desc: '최저가·단가 비교' },
      b: { code: 'T', name: '시간·편의 우선형', desc: '귀찮음은 돈으로' }
    },
    {
      a: { code: 'S', name: '저축·방어형', desc: '통장 지키기' },
      b: { code: 'E', name: '경험·투자형', desc: '써서 얻는 만족' }
    },
    {
      a: { code: 'A', name: '혼자 똑똑하게', desc: '조용히 줍줍' },
      b: { code: 'G', name: '같이 나누는', desc: '공유·같이 사기' }
    }
  ];

  /* 각 문항은 두 선택지(0 = 축의 왼쪽 글자, 1 = 오른쪽 글자). 축당 3문항씩 12문항. */
  var TYPE_QUESTIONS = [
    {
      axis: 0,
      q: '쇼핑할 게 생기면 가장 먼저 하는 건?',
      o: [
        { t: '장바구니에 담고 가격표·후기를 며칠 비교한다', p: 0 },
        { t: '꽂히면 그 자리에서 바로 결제 버튼을 누른다', p: 1 }
      ]
    },
    {
      axis: 1,
      q: '같은 물건이 A몰 12,000원(3일 배송), B몰 13,500원(내일 도착)이라면?',
      o: [
        { t: '3일 기다려도 1,500원 아끼는 A몰로 간다', p: 0 },
        { t: '1,500원 더 내고 내일 바로 받는 B몰로 간다', p: 1 }
      ]
    },
    {
      axis: 2,
      q: '월급이 들어오면 내 통장에 가장 먼저 하는 일은?',
      o: [
        { t: '쓸 돈을 정하고 나머지는 저축·적금으로 묶어 둔다', p: 0 },
        { t: '이번 달에 해 볼 새로운 경험이나 배움에 먼저 쓴다', p: 1 }
      ]
    },
    {
      axis: 3,
      q: '좋은 핫딜을 발견하면?',
      o: [
        { t: '조용히 사고 나만 안다 — 품절되면 손해', p: 0 },
        { t: '단톡방에 바로 공유하고 같이 지른다', p: 1 }
      ]
    },
    {
      axis: 0,
      q: '여행이나 나들이 계획을 세울 때 나는?',
      o: [
        { t: '예산표·일정표를 미리 짜 두고 움직인다', p: 0 },
        { t: '발 떼는 순간 마음 가는 대로 정한다', p: 1 }
      ]
    },
    {
      axis: 1,
      q: '장 볼 때 100g당 가격 같은 단위가격을 따져 보는 편인가?',
      o: [
        { t: '늘 따진다 — 숨은 가성비가 진짜다', p: 0 },
        { t: '대충 집어 담는다 — 그 시간이 더 아깝다', p: 1 }
      ]
    },
    {
      axis: 2,
      q: '여윳돈 50만 원이 생기면?',
      o: [
        { t: '비상금·적금 통장으로 옮겨 안전하게 지킨다', p: 0 },
        { t: '여행·클래스·전시 같은 경험이나 공부에 투자한다', p: 1 }
      ]
    },
    {
      axis: 3,
      q: '공동구매나 같이 사기 제안을 보면?',
      o: [
        { t: '혼자 사는 게 편하고 계산도 단순하다', p: 0 },
        { t: '같이 사면 더 싸고 나누는 재미가 있다', p: 1 }
      ]
    },
    {
      axis: 0,
      q: '세일 기간이 시작되기 전에 나는?',
      o: [
        { t: '미리 위시리스트와 살 것 목록을 적어 둔다', p: 0 },
        { t: '세일 알림이 오면 그때 처음 본다', p: 1 }
      ]
    },
    {
      axis: 1,
      q: '한 끼 배달비 3,000원이 붙는다면?',
      o: [
        { t: '배달비 아까워서 다른 쿠폰·가게를 더 검색한다', p: 0 },
        { t: '3,000원 내고 바로 주문한다 — 귀찮음이 더 비싸다', p: 1 }
      ]
    },
    {
      axis: 2,
      q: '옷 한 벌을 살 때 나의 기준은?',
      o: [
        { t: '오래 입을 수 있는 것, 안 쓰면 환불되는 것', p: 0 },
        { t: '새로운 스타일과 경험을 위한 옷', p: 1 }
      ]
    },
    {
      axis: 3,
      q: '쇼핑하고 난 뒤 솔직한 내 모습은?',
      o: [
        { t: '후기는 안 쓰고 혼자 만족하고 끝낸다', p: 0 },
        { t: '산 것 후기·꿀팁을 어딘가에 공유한다', p: 1 }
      ]
    }
  ];

  /* 16유형: 코드(축1·축2·축3·축4) → 별명·팩폭·강점·주의·환상/파국 짝꿍·추천 코너 */
  var TYPES = {
    PDSA: {
      emoji: '🧱', name: '철벽 가계부 수호자',
      fact: '영수증 한 장도 그냥 안 넘긴다. 최저가를 찾느라 10분, 아끼는 데는 1원도 안 양보한다.',
      strong: '계획·비교·절약 3박자가 맞아떨어져 충동구매가 거의 없어요.',
      caution: '아끼는 데만 익숙해 정작 나를 위한 지출에도 죄책감부터 들어요.',
      mate: { code: 'PTSG', line: '당신이 최저가를 찾으면 상대는 시간을 아껴 줘요. 혼자 vs 같이의 균형도 딱.' },
      rival: { code: 'FDSA', line: '알림이 울릴 때마다 상대는 바로 지르고, 당신의 계획표는 그때마다 흔들려요. 그래도 둘 다 싸게는 사요.' },
      rec: { label: '🔥 핫딜', desc: '직접 검증한 최저가 핫딜만 골라 담았어요. 당신의 비교 본능이 좋아할 목록.', href: '/hotdeal/', cta: '오늘의 핫딜 보러 가기' },
      more: [{ t: '🧮 계산기', href: '/calc/' }, { t: '🎁 간편 응모', href: '/' }]
    },
    PDSG: {
      emoji: '🧾', name: '동네 공구단 총무',
      fact: '최저가를 찾으면 사는 걸로 끝나지 않고 공구 링크부터 만든다. 총무는 늘 나다.',
      strong: '계획과 절약을 사람들과 나눠서, 같이 아낄수록 더 뿌듯해요.',
      caution: '남 챙기다 정작 내 필요는 뒤로 밀리고, 공구방 알림에 시간을 다 써요.',
      mate: { code: 'PTSA', line: '당신이 최저가로 쟁여 오면 상대는 시간을 아끼는 쪽. 서로 부족한 걸 정확히 채워요.' },
      rival: { code: 'FDSG', line: '상대는 특가만 보면 바로 뿌리고, 당신은 그걸 쫓아다니다 공구방이 세 개로 늘어요.' },
      rec: { label: '🎁 간편 응모', desc: '로그인 없이 간단하게 참여하는 이벤트를 골라 가족·친구와 같이 나눠 보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '🧮 계산기', href: '/calc/' }]
    },
    PDEA: {
      emoji: '🧳', name: '혼자 떠나는 가성비 여행 설계사',
      fact: '혼자 가는 여행도 예약표·환전표·맛집표가 다 있다. 싸게, 그리고 제대로.',
      strong: '계획과 경험을 동시에 잡는 여행 설계자 — 혼자서도 알차게 즐겨요.',
      caution: '준비에 너무 진심이라 정작 떠나서 즉흥이 잘 안 돼요.',
      mate: { code: 'PTEG', line: '당신이 동선과 가격을 짜면, 상대는 시간을 아끼는 법을 아니까 여행이 거침없이 굴러가요.' },
      rival: { code: 'FDEA', line: '상대는 꽂히면 당일 결제부터 눌러요. 예약표는 둘째 치고 일정이 먼저 날아가요.' },
      rec: { label: '🧮 계산기', desc: '할인 실구매가·단가 비교·예적금 이자까지 입력하는 즉시 계산해요.', href: '/calc/', cta: '생활 계산기 써 보기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '💡 꿀팁', href: '/guide/' }]
    },
    PDEG: {
      emoji: '📝', name: '단톡방 가성비 브리핑러',
      fact: '좋은 신제품·맛집·세일을 발견하면 메모하고 단톡방에 정리해서 뿌린다.',
      strong: '계획적인 눈으로 고른 경험을 사람들과 나눠 정보력이 반짝여요.',
      caution: '남한테 좋은 건 잘 주는데, 정작 내 지출은 브리핑처럼 정리되지 않아요.',
      mate: { code: 'PTEA', line: '당신이 가성비를 찾아 주면 상대는 편하게 즐기는 법을 알려 줘요.' },
      rival: { code: 'FDEG', line: '상대는 세일 알림만 울리면 여행을 떠나요. 당신의 계획표가 반나절 만에 바뀌어요.' },
      rec: { label: '💡 꿀팁', desc: '어디서 돈이 새는지, 2026·2027 기준으로 정리한 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '🧮 계산기', href: '/calc/' }]
    },
    PTSA: {
      emoji: '🐷', name: '무소음 적금 머신',
      fact: '편리함에는 돈을 쓰지만 저축은 반대로 꼬박꼬박. 조용히 통장만 두둑해진다.',
      strong: '필요한 건 편하게 사고, 저축은 계획대로 지키는 밸런스가 좋아요.',
      caution: '귀찮음을 돈으로 해결하다 보니 새는 구독료·수수료를 놓쳐요.',
      mate: { code: 'PDSG', line: '상대가 최저가를 챙겨 오고 당신은 시간을 아껴요. 같은 계획형이라 속도도 맞아요.' },
      rival: { code: 'FTSA', line: '상대는 즉흥 배달을 시키고, 당신은 그 배달비를 보며 적금을 다시 계산해요.' },
      rec: { label: '🧮 계산기', desc: '예·적금 세후 이자부터 단가 비교까지, 당신의 저축을 계산해 드려요.', href: '/calc/', cta: '생활 계산기 써 보기' },
      more: [{ t: '💡 카드 포인트 현금화', href: '/guide/card-point-cashout.html' }, { t: '🎁 간편 응모', href: '/' }]
    },
    PTSG: {
      emoji: '🏠', name: '똑똑한 살림 공유러',
      fact: '가족·친구 장보기 목록을 대신 짜 주고, 좋은 제품은 다 같이 편하게 산다.',
      strong: '계획적으로 편리함을 고르고, 그 혜택을 사람들과 나눠요.',
      caution: '남의 살림까지 챙기다 내 시간이 훅훅 사라져요.',
      mate: { code: 'PDSA', line: '한 명은 최저가, 한 명은 시간. 같은 계획형이라 부딪힐 일 없이 완벽해요.' },
      rival: { code: 'FTSG', line: "'아까우니까 같이 쓰자'가 둘 다 통해서, 계산서가 두 배로 나와요." },
      rec: { label: '🎁 간편 응모', desc: '로그인 없이 1분, 가족·친구에게도 공유할 무료 이벤트를 골라 보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '💡 구독 점검 꿀팁', href: '/guide/subscription-autopay-check.html' }]
    },
    PTEA: {
      emoji: '☕', name: '구독형 미식 탐험가',
      fact: '맛있는 건 귀찮지 않게, 새로운 경험은 정가와 구독으로 즐긴다.',
      strong: '편의와 경험에 과감히 투자해 삶의 만족도를 높여요.',
      caution: '구독·배달·체험이 조용히 겹치면 월말에 합계를 보고 놀라요.',
      mate: { code: 'PDEA', line: '당신이 즐김을 고르면 상대가 가성비로 받쳐 줘요. 계산대에서 균형이 맞아요.' },
      rival: { code: 'FTEA', line: '상대는 느낌대로 구독하고 당신은 계획대로 구독해요. 합치면 구독 서비스가 두 배예요.' },
      rec: { label: '🔥 핫딜', desc: '가성비 좋은 핫딜을 발견해 조금 더 편하게 즐겨 보세요.', href: '/hotdeal/', cta: '오늘의 핫딜 보러 가기' },
      more: [{ t: '🧮 계산기', href: '/calc/' }, { t: '💡 꿀팁', href: '/guide/' }]
    },
    PTEG: {
      emoji: '⚡', name: '효율 만렙 팀플레이어',
      fact: '계획은 세우되 귀찮은 건 돈으로 해결. 같이 하면 더 빨라진다.',
      strong: '시간·편의·경험·공유 4박자로 팀에서 가장 잘 굴러가는 사람이에요.',
      caution: '효율만 쫓다 보면 비싼 선택을 싸다고 착각할 수 있어요.',
      mate: { code: 'PDEA', line: '한 명이 가성비를 챙기고 한 명이 시간을 아끼니 여행·모임 준비가 완벽해요.' },
      rival: { code: 'FTEG', line: "'일단 가자!' 두 글자에 당신이 짜 둔 예약·계획이 통째로 날아가요." },
      rec: { label: '💡 꿀팁', desc: '시간도 돈도 아끼는 2026·2027 기준 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '🧮 계산기', href: '/calc/' }, { t: '🎁 간편 응모', href: '/' }]
    },
    FDSA: {
      emoji: '🎯', name: '즉흥 최저가 저격수',
      fact: '꽂히는 순간 결제하지만 가격표는 반드시 확인한다. 즉흥인데 최저가.',
      strong: '감각과 알뜰함을 동시에 챙기는 반전 매력 — 세일 자리에서 누구보다 빨라요.',
      caution: '세일이라는 말에 일단 사고, 안 쓰는 물건이 서랍에 쌓여요.',
      mate: { code: 'FTSG', line: '당신은 최저가로, 상대는 편하게. 즉흥 여행의 속도도 잘 맞아요.' },
      rival: { code: 'PDSA', line: '알림이 울릴 때마다 당신은 지르고, 상대의 계획표는 그때마다 흔들려요. 그래도 둘 다 싸게는 사요.' },
      rec: { label: '🔥 핫딜', desc: '최저가 검증까지 끝낸 오늘의 핫딜이에요. 빠른 손가락은 덤.', href: '/hotdeal/', cta: '오늘의 핫딜 보러 가기' },
      more: [{ t: '🎁 간편 응모', href: '/' }, { t: '🧮 계산기', href: '/calc/' }]
    },
    FDSG: {
      emoji: '🧚', name: '단톡방 특가 요정',
      fact: '꽂히면 일단 사고, 특가를 보면 단톡방에 바로 뿌린다. 덕분에 다 같이 지른다.',
      strong: '정보력과 실행력이 만나서 주변 사람들도 덩달아 이득을 봐요.',
      caution: '남도 산다니까 정작 내 통장도 가벼워져요.',
      mate: { code: 'FTSA', line: '당신이 단톡방에 뿌리면 상대는 편하게만 사요. 즉흥의 속도가 잘 맞아요.' },
      rival: { code: 'PDSG', line: '당신은 특가만 보면 뿌리고, 상대는 그걸 쫓아다니다 공구방이 세 개로 늘어요.' },
      rec: { label: '🎁 간편 응모', desc: '로그인 없이 1분, 친구에게 공유하기 좋은 무료 이벤트를 골라 보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }]
    },
    FDEA: {
      emoji: '🎢', name: '꽂히면 지르는 체험 수집가',
      fact: '새로운 건 일단 해 봐야 안다. 꽂히면 가격표도 잊는다.',
      strong: '즉흥적인 감각으로 새로운 경험을 누구보다 빨리 찾아요.',
      caution: '지른 뒤 후회는 3일, 그 사이 카드값이 웃어요.',
      mate: { code: 'FTEG', line: '당신이 찾아낸 체험을 상대는 더 빠르게 실현해요. 날개 달린 조합.' },
      rival: { code: 'PDEA', line: '당신은 당일 결제부터 누르고, 상대가 짜 둔 예약표는 일정보다 먼저 날아가요.' },
      rec: { label: '💡 꿀팁', desc: '지르기 전에 꼭 보면 좋은 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '🧮 계산기', href: '/calc/' }]
    },
    FDEG: {
      emoji: '🏖️', name: '세일 따라가는 여행 메이트',
      fact: '세일 알림이 울리면 여행이 시작된다. 가격도 싸게, 즉흥적으로, 같이!',
      strong: '발견 즉시 나누는 추진력으로 기회를 놓치지 않아요.',
      caution: "'같이 가자'는 말에 '이거 어디 쓸까' 고민은 0초예요.",
      mate: { code: 'FTEA', line: '당신이 같이 갈 사람을 모으면 상대는 혼자서도 신나게 즐겨요.' },
      rival: { code: 'PDEG', line: '당신이 세일 알림에 여행을 떠나면, 상대의 계획표가 반나절 만에 바뀌어요.' },
      rec: { label: '🔥 핫딜', desc: '오늘 바로 떠날 수 있는 최저가 핫딜을 확인해 보세요.', href: '/hotdeal/', cta: '오늘의 핫딜 보러 가기' },
      more: [{ t: '🎁 간편 응모', href: '/' }, { t: '💡 꿀팁', href: '/guide/' }]
    },
    FTSA: {
      emoji: '🍱', name: '편의 우선 알뜰러',
      fact: '즉흥적으로 지르긴 해도 통장 사정은 잊지 않는다. 편하게, 하지만 알뜰하게.',
      strong: '편리함과 저축 사이를 귀신같이 조절해요.',
      caution: '혼자 편하게 챙기다 보면 같이 나눌 재미는 조금 아쉬워요.',
      mate: { code: 'FDSG', line: '당신이 편하게 사면 상대가 단톡방에서 특가를 찾아 줘요.' },
      rival: { code: 'PTSA', line: '당신은 즉흥 배달을 시키고, 상대는 그 배달비를 보며 적금을 다시 계산해요.' },
      rec: { label: '🧮 계산기', desc: '배달비·단가까지 계산해 편하게, 알뜰하게 쓸 수 있어요.', href: '/calc/', cta: '생활 계산기 써 보기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '💡 통신비 절약 꿀팁', href: '/guide/telecom-bill-savings.html' }]
    },
    FTSG: {
      emoji: '🎁', name: '편리한 나눔 실천가',
      fact: '귀찮으면 돈으로 해결하지만, 좋은 건 같이 나눠야 직성이 풀린다.',
      strong: '편하게 챙긴 걸 나누는 데 거침이 없어 주변이 같이 편해져요.',
      caution: "'아까우니까 같이 쓰자'가 내 지갑을 두 배로 써요.",
      mate: { code: 'FDSA', line: '당신이 편하게 사면 상대가 최저가로 받쳐 줘요. 속도도 잘 맞아요.' },
      rival: { code: 'PTSG', line: "'아까우니까 같이 쓰자'가 둘 다 통해서, 계산서가 두 배로 나와요." },
      rec: { label: '🎁 간편 응모', desc: '로그인 없이 1분, 같이 나눌 무료 이벤트를 골라 보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '🧮 계산기', href: '/calc/' }]
    },
    FTEA: {
      emoji: '📦', name: '느낌대로 구독하는 경험 수집가',
      fact: '느낌이 오면 결제하고, 새로운 경험엔 진심. 구독 목록이 내 삶의 기록이다.',
      strong: '감각과 경험에 투자해 트렌드를 가장 먼저 만나요.',
      caution: '구독 서비스가 쌓이고, 월말에야 합계를 봐요.',
      mate: { code: 'FDEG', line: '당신이 혼자서도 신나게 즐기면, 상대가 같이 할 사람을 불러와요.' },
      rival: { code: 'PTEA', line: '당신은 느낌대로 구독하고 상대는 계획대로 구독해요. 합치면 구독 서비스가 두 배예요.' },
      rec: { label: '💡 꿀팁', desc: '구독료 점검부터 돈 새는 구멍 막기까지, 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '🧮 계산기', href: '/calc/' }, { t: '🔥 핫딜', href: '/hotdeal/' }]
    },
    FTEG: {
      emoji: '🚀', name: '즉흥 여행 발사대',
      fact: "'일단 가자!'가 입버릇. 편하게, 새로운 경험을, 같이. 계획표는 도착 후에 쓴다.",
      strong: '원하는 순간 바로 행동에 옮기는 추진력 — 같이 있는 사람도 즐거워져요.',
      caution: '발사는 빠른데 착륙(계산)은 늦어요.',
      mate: { code: 'FDEA', line: '당신이 사람을 모으면 상대가 체험을 찾아요. 즉흥 여행의 최강 조합.' },
      rival: { code: 'PTEG', line: "당신의 '일단 가자!' 두 글자에 상대가 짜 둔 예약·계획이 통째로 날아가요." },
      rec: { label: '🎁 간편 응모', desc: '무료로 체험하고 같이 나눌 수 있는 이벤트를 찾아보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '💡 꿀팁', href: '/guide/' }]
    }
  };
  var TYPE_CODES = Object.keys(TYPES);

  /* ---------------- 탭 2: 2027년 나의 짠테크 등급 테스트 (8문항) ---------------- */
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
        label: '🎁 간편 응모',
        desc: '로그인 없이 간단하게 참여하는 이벤트만 골라 매일 챙겨 보세요.',
        href: '/',
        cta: '간편 응모 보러 가기'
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

  /* ---------------- 탭 3: 오늘의 생활 상식 10문제 ---------------- */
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
  var activeTab = 'type';
  var type = { idx: 0, scores: [[0, 0], [0, 0], [0, 0], [0, 0]], lock: false, code: null, own: false };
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
    if (activeTab === 'type') show = !$('typeResult').hidden;
    else if (activeTab === 'grade') show = !$('gradeResult').hidden;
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


  /* ---------------- 탭 1 로직: 소비 성향 16유형 ---------------- */
  function clearTypeQuery() {
    try {
      if (location.search) history.replaceState(null, '', location.pathname + '#type');
    } catch (e) { /* ignore */ }
  }

  function startType() {
    clearTypeQuery();
    type.idx = 0;
    type.scores = [[0, 0], [0, 0], [0, 0], [0, 0]];
    type.lock = false;
    type.code = null;
    type.own = false;
    $('typeIntro').hidden = true;
    $('typeResult').hidden = true;
    $('typePlay').hidden = false;
    renderTypeQuestion();
    syncAffiliates();
    scrollToPanel('panel-type');
  }

  function renderTypeQuestion() {
    var q = TYPE_QUESTIONS[type.idx];
    var total = TYPE_QUESTIONS.length;
    setText($('typeStep'), (type.idx + 1) + ' / ' + total);
    $('typeBar').style.width = Math.round(((type.idx + 1) / total) * 100) + '%';
    var prog = $('typeProgress');
    prog.setAttribute('aria-valuenow', String(type.idx + 1));
    prog.setAttribute('aria-valuemax', String(total));
    setText($('typeQ'), (type.idx + 1) + '. ' + q.q);

    var box = $('typeOptions');
    resetChildren(box);
    q.o.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.setAttribute('data-pole', opt.p === 0 ? TYPE_AXES[q.axis].a.code : TYPE_AXES[q.axis].b.code);
      var key = document.createElement('span');
      key.className = 'opt-key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = LETTERS[i];
      var label = document.createElement('span');
      label.className = 'opt-text';
      label.textContent = opt.t;
      btn.appendChild(key);
      btn.appendChild(label);
      btn.addEventListener('click', function () { pickType(i, btn); });
      box.appendChild(btn);
    });
  }

  function pickType(i, btn) {
    if (type.lock) return;
    type.lock = true;
    var q = TYPE_QUESTIONS[type.idx];
    type.scores[q.axis][q.o[i].p] += 1;
    btn.classList.add('is-picked');
    var buttons = $('typeOptions').querySelectorAll('.opt-btn');
    for (var k = 0; k < buttons.length; k++) buttons[k].disabled = true;
    setTimeout(function () {
      type.lock = false;
      type.idx += 1;
      if (type.idx >= TYPE_QUESTIONS.length) finishType();
      else renderTypeQuestion();
    }, 170);
  }

  function buildTypeCode(scores) {
    var code = '';
    for (var i = 0; i < TYPE_AXES.length; i++) {
      code += scores[i][0] >= scores[i][1] ? TYPE_AXES[i].a.code : TYPE_AXES[i].b.code;
    }
    return code;
  }

  function finishType() {
    var code = buildTypeCode(type.scores);
    type.code = code;
    type.own = true;
    $('typePlay').hidden = true;
    $('typeResult').hidden = false;
    renderTypeResult(code, true);
    syncAffiliates();
    scrollToPanel('panel-type');
  }

  function axisChartHtml(scores) {
    var html = '';
    for (var i = 0; i < TYPE_AXES.length; i++) {
      var ax = TYPE_AXES[i];
      var left = scores[i][0];
      var right = scores[i][1];
      var total = left + right || 1;
      var pct = Math.round((left / total) * 100);
      var leftOn = left >= right;
      html += '<div class="axis-row">'
        + '<div class="axis-head">'
        + '<span class="axis-side' + (leftOn ? ' is-on' : '') + '">' + ax.a.code + ' ' + ax.a.name + ' <b>' + pct + '%</b></span>'
        + '<span class="axis-side' + (leftOn ? '' : ' is-on') + '">' + ax.b.code + ' ' + ax.b.name + ' <b>' + (100 - pct) + '%</b></span>'
        + '</div>'
        + '<div class="axis-bar" role="img" aria-label="' + ax.a.code + ' ' + ax.a.name + ' ' + pct + '퍼센트, ' + ax.b.code + ' ' + ax.b.name + ' ' + (100 - pct) + '퍼센트"><span style="width:' + pct + '%"></span></div>'
        + '</div>';
    }
    return html;
  }

  function profileHtml(code) {
    var html = '';
    for (var i = 0; i < TYPE_AXES.length; i++) {
      var ax = TYPE_AXES[i];
      var side = code.charAt(i) === ax.a.code ? ax.a : ax.b;
      html += '<span><b>' + side.code + '</b>' + side.name + ' · ' + side.desc + '</span>';
    }
    return html;
  }

  function setPair(elId, nameId, lineId, pair) {
    var target = TYPES[pair.code];
    var el = $(elId);
    el.setAttribute('href', '?type=' + pair.code);
    el.setAttribute('aria-label', target.name + ' (' + pair.code + ') 유형 보기');
    var nameEl = $(nameId);
    resetChildren(nameEl);
    nameEl.appendChild(document.createTextNode(target.name));
    var small = document.createElement('small');
    small.textContent = pair.code;
    nameEl.appendChild(small);
    setText($(lineId), pair.line);
  }

  function renderTypeResult(code, isOwn) {
    var t = TYPES[code];
    if (!t) return;
    setText($('typeKicker'), isOwn ? '🛍️ 나의 소비 성향 16유형 결과' : '🔗 이 링크의 소비 성향 유형');
    setText($('typeEmoji'), t.emoji);
    setText($('typeCode'), code);
    setText($('typeName'), t.name);
    setText($('typeFact'), t.fact);
    setText($('typeStrong'), t.strong);
    setText($('typeCaution'), t.caution);

    var axesBox = $('typeAxes');
    var profileBox = $('typeProfile');
    if (isOwn) {
      axesBox.innerHTML = axisChartHtml(type.scores);
      axesBox.hidden = false;
      profileBox.hidden = true;
      resetChildren(profileBox);
    } else {
      axesBox.hidden = true;
      resetChildren(axesBox);
      profileBox.innerHTML = profileHtml(code);
      profileBox.hidden = false;
    }

    setPair('typeMate', 'typeMateName', 'typeMateLine', t.mate);
    setPair('typeRival', 'typeRivalName', 'typeRivalLine', t.rival);

    setText($('typeRecLabel'), t.rec.label);
    setText($('typeRecDesc'), t.rec.desc);
    var recLink = $('typeRecLink');
    recLink.setAttribute('href', t.rec.href);
    setText(recLink, t.rec.cta + ' →');
    var moreBox = $('typeRecMore');
    resetChildren(moreBox);
    (t.more || []).forEach(function (m) {
      var a = document.createElement('a');
      a.setAttribute('href', m.href);
      a.textContent = m.t;
      moreBox.appendChild(a);
    });

    $('typeActions').hidden = !isOwn;
    $('typeShareHint').hidden = !isOwn;
    $('typeTakeAgain').hidden = isOwn;

    var cells = $('typeGrid').querySelectorAll('.type-cell');
    for (var i = 0; i < cells.length; i++) {
      cells[i].setAttribute('aria-current', cells[i].getAttribute('data-code') === code ? 'true' : 'false');
    }
  }

  function showSharedType(code) {
    if (!TYPES[code]) return;
    type.code = code;
    type.own = false;
    $('typeIntro').hidden = true;
    $('typePlay').hidden = true;
    $('typeResult').hidden = false;
    renderTypeResult(code, false);
  }

  function buildTypeShareText() {
    var t = TYPES[type.code];
    if (!t) return '';
    return [
      '나의 소비 성향 유형은 [' + t.name + ']! 너는 뭐 나와? 👉 ' + QUIZ_URL + '?type=' + type.code,
      '',
      PROMO_LINE
    ].join('\n');
  }

  function buildTypeGrid() {
    var grid = $('typeGrid');
    resetChildren(grid);
    TYPE_CODES.forEach(function (code) {
      var t = TYPES[code];
      var a = document.createElement('a');
      a.className = 'type-cell';
      a.setAttribute('href', '?type=' + code);
      a.setAttribute('data-code', code);
      a.setAttribute('aria-current', 'false');
      var c = document.createElement('span');
      c.className = 'tc-code';
      c.textContent = code;
      var n = document.createElement('span');
      n.className = 'tc-name';
      n.textContent = t.name;
      a.appendChild(c);
      a.appendChild(n);
      grid.appendChild(a);
    });
  }

  /* ---------------- 탭 2 로직 ---------------- */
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

  /* ---------------- 탭 3 로직 ---------------- */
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
  var TAB_NAMES = ['type', 'grade', 'common'];

  function selectTab(name, updateHash) {
    if (TAB_NAMES.indexOf(name) < 0) name = 'type';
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
    buildTypeGrid();
    $('typeStart').addEventListener('click', startType);
    $('typeRetry').addEventListener('click', startType);
    $('typeTakeAgain').addEventListener('click', startType);
    $('typeShare').addEventListener('click', function () {
      var text = buildTypeShareText();
      if (!text) return;
      copyText(text).then(function (ok) {
        showToast(ok ? TOAST_TYPE_COPY : TOAST_FAIL);
      });
    });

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

    var initial = 'type';
    var sharedType = null;
    try {
      var typeParam = '';
      if (window.URLSearchParams) {
        typeParam = (new URLSearchParams(location.search).get('type') || '').toUpperCase();
      } else if (/[?&]type=([A-Za-z]{4})/.test(location.search)) {
        typeParam = RegExp.$1.toUpperCase();
      }
      if (TYPES[typeParam]) sharedType = typeParam;
      if (location.hash === '#grade') initial = 'grade';
      else if (location.hash === '#common' || location.hash === '#quiz') initial = 'common';
    } catch (e) { /* ignore */ }
    selectTab(initial, false);
    if (sharedType) showSharedType(sharedType);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
