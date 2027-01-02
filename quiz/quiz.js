/* 돈줍는날 /quiz/ — 소비 성향 16유형 테스트 · 짠테크 등급 테스트 · 오늘의 생활 상식 10문제
   로그인·API 호출 없이 브라우저 안에서만 동작한다.
   소비 성향 16유형은 돈줍는날이 자체 설계한 독창 4축(P/F · D/T · S/E · A/G) 체계다. */
(function () {
  'use strict';

  var QUIZ_URL = 'https://todayevent.github.io/quiz/';
  var PROMO_LINE = '돈줍는날 — 오늘 안 챙기면 손해! 이벤트·핫딜·생활 계산기 👉 https://todayevent.github.io/';
  var TOAST_COPY = '복사됐어요! 카톡방에 붙여넣어 공유해 보세요';
  var TOAST_FAIL = '복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요';
  var TOAST_SHARED = '공유 완료! 친구도 함께 즐겨 보세요';
  var TOAST_TYPE_COPY = '복사됐어요! 카톡방에 붙여넣고 친구 유형도 확인해 보세요';
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];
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
      more: [{ t: '계산기', href: '/calc/' }, { t: '🎁 간편 응모', href: '/' }]
    },
    PDSG: {
      emoji: '🧾', name: '동네 공구단 총무',
      fact: '최저가를 찾으면 사는 걸로 끝나지 않고 공구 링크부터 만든다. 총무는 늘 나다.',
      strong: '계획과 절약을 사람들과 나눠서, 같이 아낄수록 더 뿌듯해요.',
      caution: '남 챙기다 정작 내 필요는 뒤로 밀리고, 공구방 알림에 시간을 다 써요.',
      mate: { code: 'PTSA', line: '당신이 최저가로 쟁여 오면 상대는 시간을 아끼는 쪽. 서로 부족한 걸 정확히 채워요.' },
      rival: { code: 'FDSG', line: '상대는 특가만 보면 바로 뿌리고, 당신은 그걸 쫓아다니다 공구방이 세 개로 늘어요.' },
      rec: { label: '🎁 간편 응모', desc: '로그인 없이 간단하게 참여하는 이벤트를 골라 가족·친구와 같이 나눠 보세요.', href: '/', cta: '간편 응모 보러 가기' },
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '계산기', href: '/calc/' }]
    },
    PDEA: {
      emoji: '🧳', name: '혼자 떠나는 가성비 여행 설계사',
      fact: '혼자 가는 여행도 예약표·환전표·맛집표가 다 있다. 싸게, 그리고 제대로.',
      strong: '계획과 경험을 동시에 잡는 여행 설계자 — 혼자서도 알차게 즐겨요.',
      caution: '준비에 너무 진심이라 정작 떠나서 즉흥이 잘 안 돼요.',
      mate: { code: 'PTEG', line: '당신이 동선과 가격을 짜면, 상대는 시간을 아끼는 법을 아니까 여행이 거침없이 굴러가요.' },
      rival: { code: 'FDEA', line: '상대는 꽂히면 당일 결제부터 눌러요. 예약표는 둘째 치고 일정이 먼저 날아가요.' },
      rec: { label: '계산기', desc: '할인 실구매가·단가 비교·예적금 이자까지 입력하는 즉시 계산해요.', href: '/calc/', cta: '생활 계산기 써 보기' },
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
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '계산기', href: '/calc/' }]
    },
    PTSA: {
      emoji: '🐷', name: '무소음 적금 머신',
      fact: '편리함에는 돈을 쓰지만 저축은 반대로 꼬박꼬박. 조용히 통장만 두둑해진다.',
      strong: '필요한 건 편하게 사고, 저축은 계획대로 지키는 밸런스가 좋아요.',
      caution: '귀찮음을 돈으로 해결하다 보니 새는 구독료·수수료를 놓쳐요.',
      mate: { code: 'PDSG', line: '상대가 최저가를 챙겨 오고 당신은 시간을 아껴요. 같은 계획형이라 속도도 맞아요.' },
      rival: { code: 'FTSA', line: '상대는 즉흥 배달을 시키고, 당신은 그 배달비를 보며 적금을 다시 계산해요.' },
      rec: { label: '계산기', desc: '예·적금 세후 이자부터 단가 비교까지, 당신의 저축을 계산해 드려요.', href: '/calc/', cta: '생활 계산기 써 보기' },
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
      more: [{ t: '계산기', href: '/calc/' }, { t: '💡 꿀팁', href: '/guide/' }]
    },
    PTEG: {
      emoji: '⚡', name: '효율 만렙 팀플레이어',
      fact: '계획은 세우되 귀찮은 건 돈으로 해결. 같이 하면 더 빨라진다.',
      strong: '시간·편의·경험·공유 4박자로 팀에서 가장 잘 굴러가는 사람이에요.',
      caution: '효율만 쫓다 보면 비싼 선택을 싸다고 착각할 수 있어요.',
      mate: { code: 'PDEA', line: '한 명이 가성비를 챙기고 한 명이 시간을 아끼니 여행·모임 준비가 완벽해요.' },
      rival: { code: 'FTEG', line: "'일단 가자!' 두 글자에 당신이 짜 둔 예약·계획이 통째로 날아가요." },
      rec: { label: '💡 꿀팁', desc: '시간도 돈도 아끼는 2026·2027 기준 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '계산기', href: '/calc/' }, { t: '🎁 간편 응모', href: '/' }]
    },
    FDSA: {
      emoji: '🎯', name: '즉흥 최저가 저격수',
      fact: '꽂히는 순간 결제하지만 가격표는 반드시 확인한다. 즉흥인데 최저가.',
      strong: '감각과 알뜰함을 동시에 챙기는 반전 매력 — 세일 자리에서 누구보다 빨라요.',
      caution: '세일이라는 말에 일단 사고, 안 쓰는 물건이 서랍에 쌓여요.',
      mate: { code: 'FTSG', line: '당신은 최저가로, 상대는 편하게. 즉흥 여행의 속도도 잘 맞아요.' },
      rival: { code: 'PDSA', line: '알림이 울릴 때마다 당신은 지르고, 상대의 계획표는 그때마다 흔들려요. 그래도 둘 다 싸게는 사요.' },
      rec: { label: '🔥 핫딜', desc: '최저가 검증까지 끝낸 오늘의 핫딜이에요. 빠른 손가락은 덤.', href: '/hotdeal/', cta: '오늘의 핫딜 보러 가기' },
      more: [{ t: '🎁 간편 응모', href: '/' }, { t: '계산기', href: '/calc/' }]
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
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '계산기', href: '/calc/' }]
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
      rec: { label: '계산기', desc: '배달비·단가까지 계산해 편하게, 알뜰하게 쓸 수 있어요.', href: '/calc/', cta: '생활 계산기 써 보기' },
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
      more: [{ t: '🔥 핫딜', href: '/hotdeal/' }, { t: '계산기', href: '/calc/' }]
    },
    FTEA: {
      emoji: '📦', name: '느낌대로 구독하는 경험 수집가',
      fact: '느낌이 오면 결제하고, 새로운 경험엔 진심. 구독 목록이 내 삶의 기록이다.',
      strong: '감각과 경험에 투자해 트렌드를 가장 먼저 만나요.',
      caution: '구독 서비스가 쌓이고, 월말에야 합계를 봐요.',
      mate: { code: 'FDEG', line: '당신이 혼자서도 신나게 즐기면, 상대가 같이 할 사람을 불러와요.' },
      rival: { code: 'PTEA', line: '당신은 느낌대로 구독하고 상대는 계획대로 구독해요. 합치면 구독 서비스가 두 배예요.' },
      rec: { label: '💡 꿀팁', desc: '구독료 점검부터 돈 새는 구멍 막기까지, 생활 꿀팁을 모았어요.', href: '/guide/', cta: '꿀팁 가이드 보러 가기' },
      more: [{ t: '계산기', href: '/calc/' }, { t: '🔥 핫딜', href: '/hotdeal/' }]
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
        label: '계산기',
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
        navigator.share({ title: '돈줍는날 게임·테스트', text: text }).then(function () {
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

  var RESULT_PANELS = {
    type: 'typeResult', grade: 'gradeResult', common: 'commonResult', color: 'colorResult',
    psych: 'psychResult', abscolor: 'mcResult', reaction: 'rxResult', timer10: 'tmResult',
    num25: 'numResult', nummem: 'memResult', 'coin-bear': 'cbResult', 'spot-cafe': 'scResult', 'escape-bear': 'ebResult'
  };

  function syncAffiliates() {
    var box = $('affiliates');
    if (!box) return;
    var resId = RESULT_PANELS[activeTab];
    box.hidden = !(resId && $(resId) && !$(resId).hidden);
  }

  function scrollToPanel(id) {
    var el = $(id);
    if (!el || !el.scrollIntoView) return;
    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* ignore */ }
    function run() {
      try {
        el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      } catch (e) {
        el.scrollIntoView();
      }
    }
    /* 뷰 전환(hidden 토글) 뒤 레이아웃이 잡힌 다음 프레임에 스크롤한다 */
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () { window.requestAnimationFrame(run); });
    } else {
      run();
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
    saveRecent('type', TYPES[code].name);
    renderRecordBoard();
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

    saveRecent('grade', res.name + ' · ' + grade.score + '/' + MAX_GRADE + '점');
    renderRecordBoard();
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

    saveRecent('common', common.score + '/' + total + '점');
    renderRecordBoard();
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

  /* ---------------- 공통: 내 최고 기록 · 최근 결과 (localStorage 전용, 서버 전송 0건) ---------------- */
  var STORE_PREFIX = 'quiz:';
  var BEST_KEYS = {
    'coin-bear': 'quiz:coin-bear:best',
    color: 'quiz:color:best',
    abscolor: 'quiz:abscolor:best',
    reaction: 'quiz:reaction:best',
    timer10: 'quiz:timer10:best',
    num25: 'quiz:num25:best',
    nummem: 'quiz:nummem:best',
    'spot-cafe': 'quiz:spot-cafe:best',
    'escape-bear': 'quiz:escape-bear:best'
  };
  var RECENT_KEYS = {
    type: 'quiz:type:recent',
    grade: 'quiz:grade:recent',
    common: 'quiz:common:recent',
    psych: 'quiz:psych:recent'
  };
  var GAME_LABELS = [
    { key: 'escape-bear', icon: '🔐', label: '방탈출' },
    { key: 'coin-bear', icon: '🐻', label: '곰돌이' },
    { key: 'color', icon: '🎨', label: '다른 색 찾기' },
    { key: 'abscolor', icon: '🌈', label: '절대색감' },
    { key: 'reaction', icon: '⚡', label: '반응속도' },
    { key: 'timer10', icon: '⏱️', label: '10초 맞추기' },
    { key: 'num25', icon: '🎲', label: '1 to 25' },
    { key: 'nummem', icon: '🔢', label: '숫자 기억' },
    { key: 'spot-cafe', icon: '🔍', label: '틀린그림 찾기' }
  ];
  var RECENT_LABELS = [
    { key: 'type', icon: '🛍️', label: '소비 16유형' },
    { key: 'grade', icon: '🪙', label: '짠테크 등급' },
    { key: 'common', icon: '🧠', label: '생활 상식' },
    { key: 'psych', icon: '💭', label: '심리 테스트' }
  ];

  function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

  function readStore(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }

  function clearQuestionStore() {
    try {
      var del = [];
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf(STORE_PREFIX) === 0) del.push(k);
      }
      for (var j = 0; j < del.length; j++) window.localStorage.removeItem(del[j]);
    } catch (e) { /* 저장소를 못 쓰는 환경이면 그냥 넘어감 */ }
  }

  function saveRecent(name, text) {
    writeStore(RECENT_KEYS[name], { text: text });
  }

  function gameBestText(key) {
    var v = readStore(BEST_KEYS[key]);
    if (!v) return null;
    if (key === 'coin-bear') return (v.score || 0) + '점';
    if (key === 'color') return (v.hits || 0) + '단계';
    if (key === 'abscolor') return (v.avg || 0) + '%';
    if (key === 'reaction') return (v.ms || 0) + 'ms';
    if (key === 'timer10') return '±' + ((v.errMs || 0) / 1000).toFixed(2) + '초';
    if (key === 'num25') return Number(v.sec || 0).toFixed(2) + '초';
    if (key === 'nummem') return (v.digits || 0) + '자리';
    if (key === 'spot-cafe') return v.cleared ? ((v.stage || 1) + '단계') : null;
    if (key === 'escape-bear') return v.cleared ? ((v.stage || 1) + '단계') : null;
    return null;
  }

  function updateIntroBest() {
    var cbBest = readStore(BEST_KEYS['coin-bear']);
    setText($('cbBestIntro'), cbBest && cbBest.score
      ? '최고 기록: ' + cbBest.score + '점 · 재미로 즐기는 무료 웹게임이에요'
      : '최고 기록: 아직 없음 · 재미로 즐기는 무료 웹게임이에요');
    var c = readStore(BEST_KEYS.color);
    setText($('colorBestIntro'), c && c.hits
      ? '최고 기록: ' + c.score + '점 · ' + c.hits + '단계 · 재미로 보는 색감 게임이에요'
      : '최고 기록: 아직 없음 · 재미로 보는 색감 게임이에요');
    var a = readStore(BEST_KEYS.abscolor);
    setText($('mcBestIntro'), a && a.avg
      ? '최고 기록: 평균 일치율 ' + a.avg + '% · 재미로 보는 색감 테스트예요'
      : '최고 기록: 아직 없음 · 재미로 보는 색감 테스트예요');
    var r = readStore(BEST_KEYS.reaction);
    setText($('rxBestIntro'), r && r.ms
      ? '최고 기록: 평균 ' + r.ms + 'ms · 재미로 보는 반응속도 게임이에요'
      : '최고 기록: 아직 없음 · 재미로 보는 반응속도 게임이에요');
    var tm = readStore(BEST_KEYS.timer10);
    setText($('tmBestIntro'), tm && typeof tm.errMs === 'number'
      ? '최고 기록: 오차 ±' + (tm.errMs / 1000).toFixed(2) + '초 · 재미로 보는 시간 감각 게임이에요'
      : '최고 기록: 아직 없음 · 재미로 보는 시간 감각 게임이에요');
    var num = readStore(BEST_KEYS.num25);
    setText($('numBestIntro'), num && typeof num.sec === 'number'
      ? '최고 기록: ' + Number(num.sec).toFixed(2) + '초 · 재미로 보는 순발력 게임이에요'
      : '최고 기록: 아직 없음 · 재미로 보는 순발력 게임이에요');
    var mem = readStore(BEST_KEYS.nummem);
    setText($('memBestIntro'), mem && mem.digits
      ? '최고 기록: ' + mem.digits + '자리 · 재미로 보는 기억력 게임이에요'
      : '최고 기록: 아직 없음 · 재미로 보는 기억력 게임이에요');
    var scP = scProgress();
    setText($('scBestIntro'), scP.max > 0
      ? '최고 기록: ' + scP.max + '단계 클리어 · 1~10단계 중 오늘 3단계까지 열려 있어요'
      : '최고 기록: 아직 없음 · 1~10단계 중 1단계부터 도전해 보세요');
    var ebP = ebProgress();
    setText($('ebBestIntro'), ebP.max > 0
      ? '최고 기록: ' + ebP.max + '단계 클리어 · 1~10단계 중 오늘 3단계까지 열려 있어요'
      : '최고 기록: 아직 없음 · 1~10단계 중 1단계부터 도전해 보세요');
    scRenderStageMap();
    scUpdateHero();
    ebRenderStageMap();
    ebUpdateHero();
  }

  /* ---- 결과 축하 꽃가루 + 선택 타일 BEST 칩 (아케이드 폴리시) ---- */
  function celebrate(host, count) {
    if (!host) return;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    } catch (e) { /* ignore */ }
    var colors = ['#ffb347', '#ff7a59', '#ffd76a', '#5fd39b', '#6db6ff', '#c79bff'];
    var layer = document.createElement('div');
    layer.className = 'q-confetti';
    layer.setAttribute('aria-hidden', 'true');
    var n = count || 22;
    for (var i = 0; i < n; i++) {
      var bit = document.createElement('i');
      var left = Math.random() * 100;
      var delay = Math.random() * 0.24;
      var dur = 0.9 + Math.random() * 0.75;
      var rot = Math.round(Math.random() * 360);
      var size = 6 + Math.random() * 6;
      bit.style.cssText = 'left:' + left.toFixed(1) + '%;background:' + colors[i % colors.length]
        + ';width:' + size.toFixed(1) + 'px;height:' + (size * (0.5 + Math.random() * 0.9)).toFixed(1)
        + 'px;border-radius:' + (Math.random() < 0.35 ? '50%' : '2px')
        + ';animation-delay:' + delay.toFixed(2) + 's;animation-duration:' + dur.toFixed(2)
        + 's;--rot:' + rot + 'deg;--dx:' + Math.round((Math.random() - 0.5) * 130) + 'px';
      layer.appendChild(bit);
    }
    host.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 2200);
  }

  function initResultCelebration() {
    var ids = ['typeResult', 'gradeResult', 'commonResult', 'colorResult', 'psychResult', 'mcResult', 'rxResult', 'tmResult', 'numResult', 'memResult', 'cbResult', 'scResult', 'ebResult'];
    if (typeof MutationObserver === 'undefined') return;
    var obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var el = muts[i].target;
        if (!el || el.hidden) continue;
        if (el.getAttribute('data-celebrating') === '1') continue;
        el.setAttribute('data-celebrating', '1');
        celebrate(el, el.id === 'cbResult' ? 28 : 22);
        (function (node) { setTimeout(function () { node.removeAttribute('data-celebrating'); }, 600); })(el);
      }
    });
    for (var k = 0; k < ids.length; k++) {
      var v = $(ids[k]);
      if (v) obs.observe(v, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  function syncTabBestChips() {
    for (var i = 0; i < GAME_LABELS.length; i++) {
      var g = GAME_LABELS[i];
      var tab = $('tab-' + g.key);
      if (!tab) continue;
      var chip = tab.querySelector('.tab-best');
      if (!chip) continue;
      var text = gameBestText(g.key);
      if (text) {
        chip.textContent = 'BEST ' + text;
        chip.hidden = false;
        tab.classList.add('has-best');
      } else {
        chip.textContent = '';
        chip.hidden = true;
        tab.classList.remove('has-best');
      }
    }
  }

  function renderRecordBoard() {
    var games = $('recordGames');
    if (!games) return;
    resetChildren(games);
    var count = 0;
    GAME_LABELS.forEach(function (g) {
      var cell = document.createElement('div');
      var text = gameBestText(g.key);
      if (text) count++;
      cell.className = 'record-cell' + (text ? '' : ' is-empty');
      var lab = document.createElement('span');
      lab.textContent = g.icon + ' ' + g.label;
      var val = document.createElement('b');
      val.textContent = text || '—';
      cell.appendChild(lab);
      cell.appendChild(val);
      games.appendChild(cell);
    });
    var tests = $('recordTests');
    if (tests) {
      resetChildren(tests);
      var any = false;
      RECENT_LABELS.forEach(function (t) {
        var r = readStore(RECENT_KEYS[t.key]);
        if (!r || !r.text) return;
        any = true;
        count++;
        var li = document.createElement('li');
        li.appendChild(document.createTextNode(t.icon + ' ' + t.label + ' · '));
        var b = document.createElement('b');
        b.textContent = r.text;
        li.appendChild(b);
        tests.appendChild(li);
      });
      if (!any) {
        var li0 = document.createElement('li');
        li0.className = 'is-empty';
        li0.textContent = '아직 테스트 기록이 없어요 — 아래에서 하나 골라 시작해 보세요!';
        tests.appendChild(li0);
      }
    }
    updateIntroBest();
    syncTabBestChips();
    var sum = $('recordSummary');
    if (sum) sum.textContent = count ? '· ' + count + '개 기록됨' : '· 기록 없음';
  }

  /* ---- 내 최고 기록 보드 접기/펴기 (기본 접힘 · 상태는 이 기기에 저장) ---- */
  var RECORD_OPEN_KEY = 'donjup:quiz-record-open';
  function setRecordOpen(open) {
    var body = $('recordBody'), btn = $('recordToggle'), chev = $('recordChev'), board = $('recordBoard');
    if (!body || !btn) return;
    body.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (board) {
      board.classList.toggle('is-open', !!open);
      board.classList.toggle('is-collapsed', !open);
    }
    if (chev) chev.textContent = open ? '▴' : '▾';
  }
  function initRecordToggle() {
    var btn = $('recordToggle');
    if (!btn) return;
    var open = false;
    try { open = localStorage.getItem(RECORD_OPEN_KEY) === '1'; } catch (e) {}
    setRecordOpen(open);
    btn.addEventListener('click', function () {
      var next = !!($('recordBody') && $('recordBody').hidden);
      setRecordOpen(next);
      try { localStorage.setItem(RECORD_OPEN_KEY, next ? '1' : '0'); } catch (e) {}
    });
  }

  /* ---- 선택 화면 분류 칩: 전체 | 미니게임 | 심리·테스트 ---- */
  function initQuizCatChips() {
    var chips = document.querySelectorAll('#quizCatChips .quiz-cat-chip');
    var tabs = document.querySelectorAll('.quiz-picker .quiz-tab');
    if (!chips.length || !tabs.length) return;
    var counts = { all: tabs.length, game: 0, test: 0 };
    for (var i = 0; i < tabs.length; i++) {
      var kind = tabs[i].getAttribute('data-kind') || '';
      if (counts[kind] !== undefined) counts[kind]++;
    }
    for (var j = 0; j < chips.length; j++) {
      var key0 = chips[j].getAttribute('data-qcat') || 'all';
      var b = chips[j].querySelector('b');
      if (b) b.textContent = '(' + (counts[key0] || 0) + ')';
    }
    function apply(cat) {
      for (var k = 0; k < tabs.length; k++) {
        var kd = tabs[k].getAttribute('data-kind') || '';
        tabs[k].hidden = !(cat === 'all' || kd === cat);
      }
      for (var c = 0; c < chips.length; c++) {
        var on = (chips[c].getAttribute('data-qcat') || 'all') === cat;
        chips[c].classList.toggle('active', on);
        chips[c].setAttribute('aria-selected', on ? 'true' : 'false');
      }
    }
    for (var m = 0; m < chips.length; m++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          apply(chip.getAttribute('data-qcat') || 'all');
        });
      })(chips[m]);
    }
    apply('all');
  }

  /* ---------------- 탭 4 로직: 다른 색 찾기 (60초 색감 게임) ---------------- */
  var COLOR_TOTAL_MS = 60000;
  var COLOR_PENALTY_MS = 3000;
  var COLOR_SIZES = [2, 3, 4, 5, 6];
  var color = {
    playing: false, paused: false, level: 0, score: 0, hits: 0, misses: 0, best: 0,
    odd: -1, lock: false, deadline: 0, remaining: COLOR_TOTAL_MS, timer: null, lastSec: -1
  };

  function colorTier(hits) {
    if (hits >= 14) {
      return {
        emoji: '🏆', name: '절대색감',
        line: '60초 만에 ' + hits + '단계 돌파! 미묘한 색 차이를 척척 찾아냈어요.',
        desc: '작은 차이도 놓치지 않는 눈이에요. 6×6에서도 흔들림 없는 색감, 주변에서 색 고를 때 불러 주세요.'
      };
    }
    if (hits >= 9) {
      return {
        emoji: '🎨', name: '디자이너급',
        line: hits + '단계 돌파! 색의 미묘한 차이를 잘 구분하는 편이에요.',
        desc: '조금만 더 집중하면 절대색감 자리도 노려볼 만해요. 밝기뿐 아니라 채도·색조 차이도 눈여겨보세요.'
      };
    }
    if (hits >= 4) {
      return {
        emoji: '🦅', name: '매의 눈',
        line: hits + '단계 돌파! 비슷한 색 사이에서 다른 1칸을 잘 찾아냈어요.',
        desc: '기본 색감은 충분해요. 단계가 올라갈수록 차이가 작아지니 큰 칸부터 훑어보는 요령을 써 보세요.'
      };
    }
    return {
      emoji: '👀', name: '일반 눈',
      line: hits + '단계를 찾았어요. 아직 색 차이가 작게 느껴질 수 있어요.',
      desc: '처음엔 누구나 비슷해요. 타일을 네 칸씩 묶어 보며 비교하면 다른 색이 훨씬 잘 보여요.'
    };
  }

  function colorLevelSpec(level) {
    var size = COLOR_SIZES[Math.min(level, COLOR_SIZES.length - 1)];
    var t = Math.min(level, 30);
    var delta = Math.max(4, 20 - t * 0.75);
    return { size: size, delta: delta };
  }

  function setColorMsg(text, kind) {
    var el = $('colorMsg');
    if (!el) return;
    el.textContent = text;
    el.className = 'color-msg' + (kind ? ' is-' + kind : '');
  }

  function renderColorLevel() {
    var spec = colorLevelSpec(color.level);
    var n = spec.size * spec.size;
    var grid = $('colorGrid');
    grid.style.gridTemplateColumns = 'repeat(' + spec.size + ', minmax(0, 1fr))';
    grid.setAttribute('data-size', String(spec.size));
    resetChildren(grid);
    color.odd = randInt(0, n - 1);
    var h = randInt(0, 359);
    var s = randInt(58, 86);
    var l = randInt(42, 64);
    var mode = randInt(0, 2);
    var sign = Math.random() < 0.5 ? -1 : 1;
    var oddH = h, oddS = s, oddL = l;
    if (mode === 0) {
      var ldir = l > 53 ? -1 : 1;
      oddL = l + ldir * spec.delta;
    } else if (mode === 1) {
      oddH = (h + sign * spec.delta * 1.7 + 360) % 360;
    } else {
      var sdir = s > 72 ? -1 : 1;
      oddS = Math.max(25, Math.min(96, s + sdir * spec.delta * 1.35));
    }
    var baseCss = 'hsl(' + h + ', ' + s + '%, ' + l + '%)';
    var oddCss = 'hsl(' + oddH.toFixed(1) + ', ' + oddS.toFixed(1) + '%, ' + oddL.toFixed(1) + '%)';
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'color-tile';
        tile.setAttribute('aria-label', '색 타일 ' + (idx + 1));
        tile.style.background = idx === color.odd ? oddCss : baseCss;
        tile.addEventListener('click', function () { pickColorTile(idx, tile); });
        grid.appendChild(tile);
      })(i);
    }
    setText($('colorStep'), '레벨 ' + (color.level + 1) + ' · ' + spec.size + '×' + spec.size);
    setText($('colorScore'), String(color.score));
    setText($('colorBestPlay'), String(color.best));
  }

  function pickColorTile(idx, tile) {
    if (!color.playing || color.paused || color.lock) return;
    if (idx === color.odd) {
      color.lock = true;
      tile.classList.add('is-hit');
      var gain = 10 + color.level * 2;
      color.score += gain;
      color.hits += 1;
      setText($('colorScore'), String(color.score));
      setColorMsg('⭕ 정답! +' + gain + '점', 'hit');
      setTimeout(function () {
        color.lock = false;
        if (!color.playing) return;
        color.level += 1;
        renderColorLevel();
      }, 160);
    } else {
      color.misses += 1;
      tile.classList.add('is-miss');
      color.deadline -= COLOR_PENALTY_MS;
      setTimeout(function () { tile.classList.remove('is-miss'); }, 380);
      setColorMsg('❌ 다른 색이에요! −3초', 'miss');
    }
  }

  function renderColorClock(rem) {
    var sec = Math.max(0, Math.ceil(rem / 1000));
    if (sec !== color.lastSec) {
      color.lastSec = sec;
      setText($('colorTime'), '⏱ ' + sec + '초');
      $('colorProgress').setAttribute('aria-valuenow', String(sec));
    }
    $('colorTimeBar').style.width = Math.max(0, Math.min(100, (rem / COLOR_TOTAL_MS) * 100)).toFixed(1) + '%';
    var urgent = sec <= 10;
    $('colorTime').classList.toggle('is-urgent', urgent);
    $('colorProgress').classList.toggle('is-urgent', urgent);
  }

  function colorTick() {
    if (!color.playing || color.paused) return;
    var rem = color.deadline - Date.now();
    if (rem <= 0) { finishColor(); return; }
    renderColorClock(rem);
  }

  function pauseColor() {
    if (!color.playing || color.paused) return;
    color.paused = true;
    color.remaining = Math.max(0, color.deadline - Date.now());
    if (color.timer) { clearInterval(color.timer); color.timer = null; }
  }

  function resumeColorTimer() {
    if (!color.playing) return;
    if (color.timer) { clearInterval(color.timer); color.timer = null; }
    if (color.paused) {
      color.deadline = Date.now() + color.remaining;
      color.paused = false;
    }
    renderColorClock(Math.max(0, color.deadline - Date.now()));
    color.timer = setInterval(colorTick, 100);
  }

  function startColor() {
    color.playing = true;
    color.paused = false;
    color.level = 0;
    color.score = 0;
    color.hits = 0;
    color.misses = 0;
    color.lock = false;
    color.lastSec = -1;
    color.remaining = COLOR_TOTAL_MS;
    var best = readStore(BEST_KEYS.color);
    color.best = best && best.score ? best.score : 0;
    $('colorIntro').hidden = true;
    $('colorResult').hidden = true;
    $('colorPlay').hidden = false;
    setColorMsg('', '');
    renderColorLevel();
    color.deadline = Date.now() + COLOR_TOTAL_MS;
    resumeColorTimer();
    syncAffiliates();
    scrollToPanel('panel-color');
  }

  function finishColor() {
    if (!color.playing) return;
    color.playing = false;
    color.paused = false;
    if (color.timer) { clearInterval(color.timer); color.timer = null; }
    color.lock = true;
    $('colorPlay').hidden = true;
    $('colorResult').hidden = false;
    var tier = colorTier(color.hits);
    var prev = readStore(BEST_KEYS.color);
    var prevScore = prev && prev.score ? prev.score : 0;
    var isNew = color.score > prevScore;
    if (isNew) writeStore(BEST_KEYS.color, { score: color.score, hits: color.hits });
    var bestScore = Math.max(prevScore, color.score);
    setText($('colorEmoji'), tier.emoji);
    setText($('colorTier'), tier.name);
    setText($('colorResultScore'), color.score + '점 · ' + color.hits + '단계 돌파');
    setText($('colorTierLine'), tier.line);
    setText($('colorResultDesc'), tier.desc);
    setText($('colorStatLevel'), String(color.hits));
    setText($('colorStatScore'), String(color.score));
    setText($('colorStatBest'), String(bestScore));
    $('colorNewBest').hidden = !isNew;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-color');
  }

  function buildColorShareText() {
    var tier = colorTier(color.hits);
    return [
      '🎨 다른 색 찾기 60초 도전 — ' + color.score + '점 · ' + color.hits + '단계 · ' + tier.emoji + ' ' + tier.name,
      '비슷한 색 타일 속 다른 색 1칸을 찾아낸 기록이에요!',
      '👉 나도 도전하기: ' + QUIZ_URL + '#color',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 5 로직: 마음 속 작은 습관 심리 테스트 (자체 창작 7문항 · 5유형) ---------------- */
  var PSYCH_ORDER = ['obs', 'spark', 'plan', 'warm', 'quest'];
  var PSYCH_TYPES = {
    obs: {
      emoji: '🌱', name: '잔잔한 관찰자',
      summary: '조용히 잘 듣고, 필요한 순간에 정확히 한마디를 건네는 타입',
      traits: [
        '여럿이 떠드는 자리에서도 누가 기분이 안 좋은지 금방 알아채요',
        '새로운 것을 시작하기 전에 충분히 지켜보고, 확신이 들면 움직여요',
        '혼자만의 시간에 에너지를 채우고 그 시간에 생각이 정리돼요'
      ],
      advice: '오늘은 머릿속에만 담아 둔 생각 하나를 가까운 사람에게 말로 꺼내 보세요.'
    },
    spark: {
      emoji: '🔥', name: '즉흥 불꽃 메이커',
      summary: '생각보다 몸이 먼저 움직이는, 분위기를 데우는 타입',
      traits: [
        '마음에 드는 게 생기면 계획표보다 지금 이 순간을 택해요',
        '새로운 곳·새로운 사람에게서 에너지를 얻어요',
        '어색한 순간이 오면 분위기를 바꾸는 쪽은 먼저 나예요'
      ],
      advice: '설레는 선택 뒤에 5분만 시간·비용을 점검해 보면 결과가 훨씬 좋아져요.'
    },
    plan: {
      emoji: '🧩', name: '차근차근 설계자',
      summary: '미리 그려 두면 마음이 놓이는, 계획과 정리의 달인',
      traits: [
        '여행·모임을 앞두고 나도 모르게 목록을 적고 있어요',
        '물건이 제자리에 없으면 일단 정리부터 하고 봐요',
        '큰 결정을 내릴 때 장단점을 머릿속 표로 정리해요'
      ],
      advice: '계획에 없던 일이 생기면 "이건 보너스 이벤트"라고 한 번만 되뇌어 보세요.'
    },
    warm: {
      emoji: '🍀', name: '분위기 수호자',
      summary: '어색한 공기를 부드럽게 녹이는, 다정한 분위기 수호자',
      traits: [
        '싸늘해진 공기를 먼저 알아채고 말을 꺼내는 건 나예요',
        '누군가 어색해하면 자연스럽게 화제를 바꿔 줘요',
        '결정할 때 "다 같이 괜찮은가"를 자꾸 확인해요'
      ],
      advice: '"다 괜찮아"라고 말하기 전에, 내가 원하는 것도 한 번 물어봐 주세요.'
    },
    quest: {
      emoji: '🎈', name: '호기심 수집가',
      summary: '궁금한 건 끝까지 파고들어 새로 배우는 걸 좋아하는 타입',
      traits: [
        '궁금한 게 생기면 검색하고 영상으로 이어서 파고들어요',
        '새로 알게 된 사실을 누군가에게 설명해 주고 싶어져요',
        '여행을 가면 유명한 곳보다 숨은 이야기·명소가 더 끌려요'
      ],
      advice: '오늘 궁금했던 것 하나를 10분만 더 찾아보고, 배운 걸 한 줄로 메모해 보세요.'
    }
  };
  var PSYCH_QUESTIONS = [
    {
      q: '주말 아침, 갑자기 하루가 통째로 비었다!',
      o: [
        { t: '일단 나가서 가 본 적 없는 골목을 걸어 본다', p: 'quest', s: 'spark' },
        { t: '밀린 서랍 정리와 할 일 목록부터 끝낸다', p: 'plan', s: 'obs' },
        { t: '친구에게 연락해 약속을 잡는다', p: 'warm', s: 'spark' },
        { t: '집에서 아무것도 안 하고 푹 쉬며 에너지를 채운다', p: 'obs', s: 'plan' },
        { t: '어디든 일단 나가고, 갈 곳은 가서 정한다', p: 'spark', s: 'quest' }
      ]
    },
    {
      q: '단체 모임에서 나는?',
      o: [
        { t: '재밌는 이야깃거리를 먼저 던져 분위기를 띄운다', p: 'spark', s: 'warm' },
        { t: '사람들 표정을 살피며 어색한 곳을 챙긴다', p: 'warm', s: 'obs' },
        { t: '조용히 듣다가 핵심을 한마디 덧붙인다', p: 'obs', s: 'plan' },
        { t: '궁금한 게 생기면 끝까지 질문하며 파고든다', p: 'quest', s: 'obs' },
        { t: '누가 뭘 좋아하는지 머릿속으로 정리해 둔다', p: 'plan', s: 'warm' }
      ]
    },
    {
      q: '쇼핑할 때 나를 멈추게 하는 한마디는?',
      o: [
        { t: '"이거 살아? 목록에 있던 거야?"', p: 'plan', s: 'obs' },
        { t: '"눈에 번쩍 띄었으니 일단 담아 두자"', p: 'spark', s: 'quest' },
        { t: '"리뷰랑 스펙을 끝까지 읽어 보자"', p: 'quest', s: 'plan' },
        { t: '"같이 볼 사람들은 뭐가 좋을까?"', p: 'warm', s: 'quest' },
        { t: '"정말 쓸 데가 있나 잠깐 멈춰서 생각해 보자"', p: 'obs', s: 'plan' }
      ]
    },
    {
      q: '새 모임·새 프로젝트를 시작할 때 나는?',
      o: [
        { t: '일단 부딪혀 보고 하다 보면 되지!', p: 'spark', s: 'warm' },
        { t: '역할과 순서를 표로 정리해 둬야 마음이 편하다', p: 'plan', s: 'obs' },
        { t: '먼저 어색한 사람이 없게 분위기를 살핀다', p: 'warm', s: 'spark' },
        { t: '누구 어떤 모임인지 한참 지켜본 다음에 움직인다', p: 'obs', s: 'plan' },
        { t: '이 일에 대해 아는 게 없어서 먼저 찾아본다', p: 'quest', s: 'plan' }
      ]
    },
    {
      q: '기분이 가라앉는 날, 나를 회복시키는 건?',
      o: [
        { t: '좋아하는 음악을 들으며 혼자 조용히 생각을 정리한다', p: 'obs', s: 'plan' },
        { t: '밖으로 나가 바람을 쐬며 새로운 곳을 걸어 본다', p: 'spark', s: 'quest' },
        { t: '궁금했던 것을 검색하고 영상으로 파고든다', p: 'quest', s: 'obs' },
        { t: '웃고 떠드는 사람들을 만나 수다를 떤다', p: 'warm', s: 'spark' },
        { t: '방 한쪽을 정리하고 할 일을 하나씩 지운다', p: 'plan', s: 'obs' }
      ]
    },
    {
      q: '여행 계획을 세울 때 나는?',
      o: [
        { t: '꽂히는 곳이 생기면 거기부터 찍고 나머지는 가서 정한다', p: 'spark', s: 'quest' },
        { t: '동선·예산·맛집을 표로 차곡차곡 정리한다', p: 'plan', s: 'obs' },
        { t: '함께 가는 사람이 좋아할 곳을 먼저 찾는다', p: 'warm', s: 'plan' },
        { t: '그 동네 역사·문화·숨은 명소를 찾아보는 게 제일 재밌다', p: 'quest', s: 'obs' },
        { t: '일단 가만히 있고, 가서 천천히 둘러보며 고른다', p: 'obs', s: 'warm' }
      ]
    },
    {
      q: '지금의 나를 한마디로 하면?',
      o: [
        { t: '궁금한 건 못 참는 탐험가', p: 'quest', s: 'spark' },
        { t: '분위기는 내가 살려야 직성이 풀린다', p: 'warm', s: 'spark' },
        { t: '계획이 있으면 마음이 놓인다', p: 'plan', s: 'obs' },
        { t: '생각보다 발이 먼저 나가는 불꽃', p: 'spark', s: 'quest' },
        { t: '말보다 눈이 먼저 움직이는 관찰자', p: 'obs', s: 'warm' }
      ]
    }
  ];
  var psych = { idx: 0, scores: {}, lock: false, result: null };

  function psychResetScores() {
    psych.scores = {};
    PSYCH_ORDER.forEach(function (k) { psych.scores[k] = 0; });
  }

  function startPsych() {
    psych.idx = 0;
    psych.lock = false;
    psych.result = null;
    psychResetScores();
    $('psychIntro').hidden = true;
    $('psychResult').hidden = true;
    $('psychPlay').hidden = false;
    renderPsychQuestion();
    syncAffiliates();
    scrollToPanel('panel-psych');
  }

  function renderPsychQuestion() {
    var q = PSYCH_QUESTIONS[psych.idx];
    var total = PSYCH_QUESTIONS.length;
    setText($('psychStep'), (psych.idx + 1) + ' / ' + total);
    $('psychBar').style.width = Math.round(((psych.idx + 1) / total) * 100) + '%';
    var prog = $('psychProgress');
    prog.setAttribute('aria-valuenow', String(psych.idx + 1));
    prog.setAttribute('aria-valuemax', String(total));
    setText($('psychQ'), (psych.idx + 1) + '. ' + q.q);

    var box = $('psychOptions');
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
      btn.addEventListener('click', function () { pickPsych(i, btn); });
      box.appendChild(btn);
    });
  }

  function pickPsych(i, btn) {
    if (psych.lock) return;
    psych.lock = true;
    var q = PSYCH_QUESTIONS[psych.idx];
    var opt = q.o[i];
    psych.scores[opt.p] += 2;
    psych.scores[opt.s] += 1;
    btn.classList.add('is-picked');
    var buttons = $('psychOptions').querySelectorAll('.opt-btn');
    for (var k = 0; k < buttons.length; k++) buttons[k].disabled = true;
    setTimeout(function () {
      psych.lock = false;
      psych.idx += 1;
      if (psych.idx >= PSYCH_QUESTIONS.length) finishPsych();
      else renderPsychQuestion();
    }, 180);
  }

  function psychTopType(scores) {
    var best = PSYCH_ORDER[0];
    for (var i = 1; i < PSYCH_ORDER.length; i++) {
      var k = PSYCH_ORDER[i];
      if (scores[k] > scores[best]) best = k;
    }
    return best;
  }

  function psychBarsHtml(scores, topKey) {
    var total = 0;
    PSYCH_ORDER.forEach(function (k) { total += scores[k]; });
    var arr = PSYCH_ORDER.map(function (k) { return { k: k, s: scores[k] }; }).sort(function (a, b) {
      return b.s - a.s || PSYCH_ORDER.indexOf(a.k) - PSYCH_ORDER.indexOf(b.k);
    });
    var html = '';
    arr.forEach(function (it) {
      var t = PSYCH_TYPES[it.k];
      var pct = total ? Math.round((it.s / total) * 100) : 0;
      html += '<div class="axis-row">'
        + '<div class="axis-head">'
        + '<span class="axis-side' + (it.k === topKey ? ' is-on' : '') + '">' + t.emoji + ' ' + t.name + '</span>'
        + '<span class="axis-side"><b>' + pct + '%</b></span>'
        + '</div>'
        + '<div class="axis-bar" role="img" aria-label="' + t.name + ' ' + pct + '퍼센트"><span style="width:' + pct + '%"></span></div>'
        + '</div>';
    });
    return html;
  }

  function finishPsych() {
    var topKey = psychTopType(psych.scores);
    psych.result = topKey;
    var t = PSYCH_TYPES[topKey];
    $('psychPlay').hidden = true;
    $('psychResult').hidden = false;
    setText($('psychEmoji'), t.emoji);
    setText($('psychName'), t.name);
    setText($('psychSummary'), t.summary);
    setText($('psychTraits'), t.traits.map(function (x) { return '• ' + x; }).join('\n'));
    setText($('psychAdvice'), t.advice);
    $('psychBars').innerHTML = psychBarsHtml(psych.scores, topKey);
    saveRecent('psych', t.name);
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-psych');
  }

  function buildPsychShareText() {
    var t = PSYCH_TYPES[psych.result];
    if (!t) return '';
    return [
      '💭 마음 속 작은 습관 심리 테스트 결과: [' + t.name + '] ' + t.emoji,
      t.summary,
      '👉 나도 테스트하기: ' + QUIZ_URL + '#psych',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 6 로직: 절대색감 테스트 (색 기억 맞추기 · 5라운드) ---------------- */
  var MC_ROUNDS = 5;
  var MC_SHOW_MS = 3000;
  var mc = { playing: false, round: 0, target: { r: 0, g: 0, b: 0 }, scores: [], phase: 'idle', timer: null };

  function hslToRgb(h, s, l) {
    var hn = ((h % 360) + 360) % 360 / 360;
    var sn = s / 100;
    var ln = l / 100;
    var r, g, b;
    if (sn === 0) {
      r = g = b = ln;
    } else {
      var hue2rgb = function (p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      var q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
      var p = 2 * ln - q;
      r = hue2rgb(p, q, hn + 1 / 3);
      g = hue2rgb(p, q, hn);
      b = hue2rgb(p, q, hn - 1 / 3);
    }
    return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
  }

  function rgbCss(c) { return 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')'; }

  function colorMatch(t, g) {
    var dr = t.r - g.r, dg = t.g - g.g, db = t.b - g.b;
    var d = Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
    return Math.max(0, Math.min(100, Math.round(100 * (1 - d / 255))));
  }

  function mcPctLine(pct) {
    if (pct >= 92) return '거의 똑같아요! 🎯';
    if (pct >= 82) return '꽤 비슷하게 맞췄어요!';
    if (pct >= 70) return '느낌이 상당히 가까워요';
    if (pct >= 55) return '조금 더 조절해 볼까요?';
    return '다음 라운드에 다시 도전!';
  }

  function mcTier(avg) {
    if (avg >= 90) {
      return {
        emoji: '🏆', name: '절대색감',
        summary: '평균 일치율 ' + avg + '%! 본 색을 거의 그대로 기억했어요.',
        desc: '색의 밝기와 농도를 놀랍도록 정확하게 기억하는 타입이에요. 주변에서 색 고를 때 불러 주세요.'
      };
    }
    if (avg >= 82) {
      return {
        emoji: '🎨', name: '디자이너급',
        summary: '평균 일치율 ' + avg + '%! 색의 느낌을 꽤 정확하게 붙잡았어요.',
        desc: '한 끗만 더 다듬으면 절대색감 자리도 노려볼 만해요. 보여 주는 3초 동안 RGB 중 어느 쪽이 강한지 기억해 보세요.'
      };
    }
    if (avg >= 72) {
      return {
        emoji: '🌈', name: '감각파',
        summary: '평균 일치율 ' + avg + '%! 색의 분위기는 잘 기억했어요.',
        desc: '밝기(전체 밝고 어두움)와 채도(선명함)를 나눠서 기억하면 일치율이 쑥 올라가요.'
      };
    }
    return {
      emoji: '👀', name: '일반 색감',
      summary: '평균 일치율 ' + avg + '%! 색 기억은 연습하면 금방 늘어요.',
      desc: '처음엔 누구나 어려워요. 색을 볼 때 "빨강이 강한지 파랑이 강한지" 한 가지만 먼저 정해 두면 훨씬 쉬워져요.'
    };
  }

  function currentMcGuess() {
    return {
      r: parseInt($('mcR').value, 10) || 0,
      g: parseInt($('mcG').value, 10) || 0,
      b: parseInt($('mcB').value, 10) || 0
    };
  }

  function updateMcPreview() {
    var g = currentMcGuess();
    setText($('mcRVal'), String(g.r));
    setText($('mcGVal'), String(g.g));
    setText($('mcBVal'), String(g.b));
    $('mcPreview').style.background = rgbCss(g);
  }

  function startMc() {
    mc.playing = true;
    mc.round = 0;
    mc.scores = [];
    mc.phase = 'show';
    if (mc.timer) { clearTimeout(mc.timer); mc.timer = null; }
    $('mcIntro').hidden = true;
    $('mcResult').hidden = true;
    $('mcPlay').hidden = false;
    syncAffiliates();
    scrollToPanel('panel-abscolor');
    showMcRound();
  }

  function showMcRound() {
    mc.phase = 'show';
    setText($('mcStep'), '라운드 ' + (mc.round + 1) + ' / ' + MC_ROUNDS);
    $('mcBar').style.width = Math.round(((mc.round + 1) / MC_ROUNDS) * 100) + '%';
    $('mcProgress').setAttribute('aria-valuenow', String(mc.round + 1));
    $('mcProgress').setAttribute('aria-valuemax', String(MC_ROUNDS));
    mc.target = hslToRgb(randInt(0, 359), randInt(55, 90), randInt(40, 66));
    $('mcSwatch').style.background = rgbCss(mc.target);
    $('mcStage').hidden = false;
    $('mcAdjust').hidden = true;
    $('mcFeedback').hidden = true;
    setText($('mcCount'), '이 색을 기억하세요… 3초 뒤 사라져요');
    if (mc.timer) clearTimeout(mc.timer);
    mc.timer = setTimeout(function () {
      mc.timer = null;
      if (!mc.playing) return;
      mc.phase = 'adjust';
      $('mcStage').hidden = true;
      $('mcAdjust').hidden = false;
      $('mcR').value = '128';
      $('mcG').value = '128';
      $('mcB').value = '128';
      updateMcPreview();
    }, MC_SHOW_MS);
  }

  function submitMc() {
    if (!mc.playing || mc.phase !== 'adjust') return;
    mc.phase = 'feedback';
    var g = currentMcGuess();
    var pct = colorMatch(mc.target, g);
    mc.scores.push(pct);
    $('mcAdjust').hidden = true;
    $('mcFeedback').hidden = false;
    $('mcTargetChip').style.background = rgbCss(mc.target);
    $('mcGuessChip').style.background = rgbCss(g);
    setText($('mcRoundPct'), (mc.round + 1) + '라운드 일치율 ' + pct + '% — ' + mcPctLine(pct));
    setText($('mcNext'), mc.round === MC_ROUNDS - 1 ? '결과 보기 →' : '다음 라운드 →');
  }

  function nextMc() {
    if (!mc.playing || mc.phase !== 'feedback') return;
    if (mc.round >= MC_ROUNDS - 1) { finishMc(); return; }
    mc.round += 1;
    showMcRound();
  }

  function finishMc() {
    mc.playing = false;
    mc.phase = 'idle';
    if (mc.timer) { clearTimeout(mc.timer); mc.timer = null; }
    $('mcPlay').hidden = true;
    $('mcResult').hidden = false;
    var sum = 0, bestRound = 0;
    mc.scores.forEach(function (v) { sum += v; if (v > bestRound) bestRound = v; });
    var avg = Math.round(sum / Math.max(1, mc.scores.length));
    var tier = mcTier(avg);
    var prev = readStore(BEST_KEYS.abscolor);
    var prevAvg = prev && prev.avg ? prev.avg : 0;
    var isNew = avg > prevAvg;
    if (isNew) writeStore(BEST_KEYS.abscolor, { avg: avg });
    setText($('mcEmoji'), tier.emoji);
    setText($('mcName'), tier.name);
    setText($('mcScore'), '평균 일치율 ' + avg + '%');
    setText($('mcSummary'), tier.summary);
    setText($('mcDesc'), tier.desc);
    setText($('mcStatAvg'), avg + '%');
    setText($('mcStatBest'), bestRound + '%');
    setText($('mcStatBestAvg'), Math.max(prevAvg, avg) + '%');
    $('mcNewBest').hidden = !isNew;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-abscolor');
  }

  function buildMcShareText() {
    var sum = 0, bestRound = 0;
    mc.scores.forEach(function (v) { sum += v; if (v > bestRound) bestRound = v; });
    var avg = Math.round(sum / Math.max(1, mc.scores.length));
    var tier = mcTier(avg);
    return [
      '🌈 절대색감 테스트 — 5라운드 평균 일치율 ' + avg + '% · ' + tier.emoji + ' ' + tier.name,
      '3초 동안 본 색을 기억해서 RGB 슬라이더로 재현한 기록이에요!',
      '👉 나도 도전하기: ' + QUIZ_URL + '#abscolor',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 7 로직: 반응속도 테스트 (3회 측정) ---------------- */
  var RX_ROUNDS = 3;
  var rx = { playing: false, round: 0, times: [], state: 'idle', timer: null, goAt: 0, early: 0 };

  function rxSetZone(state, big, small) {
    var zone = $('rxZone');
    if (!zone) return;
    zone.className = 'rx-zone is-' + state;
    setText($('rxBig'), big);
    setText($('rxSmall'), small);
  }

  function renderRxTimes() {
    var box = $('rxTimes');
    if (!box) return;
    resetChildren(box);
    if (!rx.times.length) return;
    var label = document.createElement('span');
    label.className = 'rx-times-k';
    label.textContent = '기록';
    box.appendChild(label);
    rx.times.forEach(function (ms, i) {
      var chip = document.createElement('span');
      chip.className = 'rx-time';
      chip.textContent = (i + 1) + '회 ' + ms + 'ms';
      box.appendChild(chip);
    });
  }

  function rxStateWait() {
    rx.state = 'wait';
    rxSetZone('wait', '기다리세요…', '초록불이 켜지면 바로 탭!');
    if (rx.timer) clearTimeout(rx.timer);
    var delay = randInt(1500, 4000);
    rx.timer = setTimeout(function () {
      rx.timer = null;
      if (!rx.playing || rx.state !== 'wait') return;
      rx.state = 'go';
      rx.goAt = performance.now();
      rxSetZone('go', '지금 탭!', '초록불이에요 — 바로 누르세요!');
    }, delay);
  }

  function renderRxRound() {
    setText($('rxStep'), (rx.round + 1) + ' / ' + RX_ROUNDS);
    renderRxTimes();
    rxStateWait();
  }

  function startRx() {
    rx.playing = true;
    rx.round = 0;
    rx.times = [];
    rx.early = 0;
    rx.state = 'idle';
    if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
    $('rxIntro').hidden = true;
    $('rxResult').hidden = true;
    $('rxPlay').hidden = false;
    syncAffiliates();
    scrollToPanel('panel-reaction');
    renderRxRound();
  }

  function rxTick() {
    if (!rx.playing) return;
    if (rx.state === 'wait') {
      if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
      rx.state = 'early';
      rx.early += 1;
      rxSetZone('early', '너무 빨라요!', '초록불이 켜질 때까지 기다렸다가 다시 도전');
      rx.timer = setTimeout(function () {
        rx.timer = null;
        if (!rx.playing || rx.state !== 'early') return;
        renderRxRound();
      }, 1100);
      return;
    }
    if (rx.state === 'go') {
      var ms = Math.max(1, Math.round(performance.now() - rx.goAt));
      rx.times.push(ms);
      rx.state = 'done';
      renderRxTimes();
      var line = ms <= 230 ? '⚡ 번개 같은 반응!' : ms <= 285 ? '빠릅니다!' : ms <= 360 ? '평균 정도예요' : '느긋하네요';
      rxSetZone('done', ms + 'ms', line);
      rx.timer = setTimeout(function () {
        rx.timer = null;
        if (!rx.playing) return;
        rx.round += 1;
        if (rx.round >= RX_ROUNDS) finishRx();
        else renderRxRound();
      }, 1000);
    }
  }

  function rxAbortWait() {
    if (!rx.playing) return;
    if (rx.state === 'done' || rx.state === 'idle') return;
    if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
    rx.state = 'idle';
    rxSetZone('wait', '기다리세요…', '초록불이 켜지면 바로 탭!');
  }

  function rxCancel() {
    rx.playing = false;
    rx.state = 'idle';
    if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
    $('rxPlay').hidden = true;
    $('rxIntro').hidden = false;
    syncAffiliates();
  }

  function rxTier(avg) {
    if (avg <= 230) {
      return {
        emoji: '⚡', name: '번개손',
        summary: '평균 ' + avg + 'ms! 초록불이 켜지자마자 반응했어요.',
        desc: '눈에서 손까지 전달되는 속도가 정말 빠릅니다. 게임할 때 이 손이면 남부럽지 않아요.'
      };
    }
    if (avg <= 285) {
      return {
        emoji: '🏎️', name: '프로급',
        summary: '평균 ' + avg + 'ms! 또렷하고 빠른 반응이에요.',
        desc: '평균보다 빠른 반응이에요. 손가락을 버튼 가까이에 두고 호흡을 고르면 번개손도 노려볼 만해요.'
      };
    }
    if (avg <= 360) {
      return {
        emoji: '🙂', name: '평균',
        summary: '평균 ' + avg + 'ms! 사람들의 보통 반응 속도예요.',
        desc: '충분히 정상적인 반응이에요. 화면 밝기와 손가락 위치만 바꿔도 기록이 좋아질 수 있어요.'
      };
    }
    return {
      emoji: '🐢', name: '느긋파',
      summary: '평균 ' + avg + 'ms! 여유 있는 반응이에요.',
      desc: '서두르지 않는 느긋함이 장점이에요. 초록불이 보이자마자 손가락을 떼 보는 연습을 하면 금방 빨라져요.'
    };
  }

  function finishRx() {
    rx.playing = false;
    rx.state = 'idle';
    if (rx.timer) { clearTimeout(rx.timer); rx.timer = null; }
    $('rxPlay').hidden = true;
    $('rxResult').hidden = false;
    var sum = 0;
    rx.times.forEach(function (v) { sum += v; });
    var avg = Math.round(sum / Math.max(1, rx.times.length));
    var tier = rxTier(avg);
    var prev = readStore(BEST_KEYS.reaction);
    var prevMs = prev && prev.ms ? prev.ms : 0;
    var isNew = !prevMs || avg < prevMs;
    if (isNew) writeStore(BEST_KEYS.reaction, { ms: avg });
    setText($('rxEmoji'), tier.emoji);
    setText($('rxName'), tier.name);
    setText($('rxScore'), '평균 ' + avg + 'ms');
    setText($('rxSummary'), tier.summary);
    setText($('rxDesc'), tier.desc);
    setText($('rxStat1'), rx.times[0] !== undefined ? rx.times[0] + 'ms' : '-');
    setText($('rxStat2'), rx.times[1] !== undefined ? rx.times[1] + 'ms' : '-');
    setText($('rxStat3'), rx.times[2] !== undefined ? rx.times[2] + 'ms' : '-');
    $('rxBestLine').textContent = isNew ? '🎉 최고 기록 갱신! 최고 ' + avg + 'ms' : '최고 기록: ' + prevMs + 'ms';
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-reaction');
  }

  function buildRxShareText() {
    var sum = 0;
    rx.times.forEach(function (v) { sum += v; });
    var avg = Math.round(sum / Math.max(1, rx.times.length));
    var tier = rxTier(avg);
    return [
      '⚡ 반응속도 테스트 — 3회 평균 ' + avg + 'ms (' + rx.times.join('ms · ') + 'ms) · ' + tier.emoji + ' ' + tier.name,
      '초록불이 켜지자마자 탭한 내 반응속도예요!',
      '👉 나도 해보기: ' + QUIZ_URL + '#reaction',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 8 로직: 딱 10초 맞추기 ---------------- */
  var TM_TARGET = 10000;
  var TM_HIDE_AT = 2000;
  var tm = { playing: false, running: false, startedAt: 0, hideTimer: null, raf: null, masked: false };

  function tmTick() {
    if (!tm.running) return;
    if (!tm.masked) setText($('tmClock'), ((performance.now() - tm.startedAt) / 1000).toFixed(2));
    tm.raf = requestAnimationFrame(tmTick);
  }

  function startTm() {
    tm.playing = true;
    tm.running = true;
    tm.masked = false;
    $('tmIntro').hidden = true;
    $('tmResult').hidden = true;
    $('tmPlay').hidden = false;
    var clock = $('tmClock');
    clock.textContent = '00.00';
    clock.classList.remove('is-masked');
    setText($('tmHint'), '먼저 2초 동안 숫자가 보이다 사라져요. 그다음은 체감으로 10.00초를 맞혀 보세요!');
    $('tmStop').disabled = false;
    tm.startedAt = performance.now();
    if (tm.hideTimer) clearTimeout(tm.hideTimer);
    tm.hideTimer = setTimeout(function () {
      tm.hideTimer = null;
      if (!tm.running) return;
      tm.masked = true;
      clock.textContent = '??.??';
      clock.classList.add('is-masked');
      setText($('tmHint'), '숫자가 사라졌어요! 느낌으로 딱 10.00초에 멈추세요.');
    }, TM_HIDE_AT);
    if (tm.raf) cancelAnimationFrame(tm.raf);
    tmTick();
    syncAffiliates();
    scrollToPanel('panel-timer10');
  }

  function tmCancel() {
    tm.playing = false;
    tm.running = false;
    if (tm.hideTimer) { clearTimeout(tm.hideTimer); tm.hideTimer = null; }
    if (tm.raf) { cancelAnimationFrame(tm.raf); tm.raf = null; }
    $('tmPlay').hidden = true;
    $('tmIntro').hidden = false;
    syncAffiliates();
  }

  function tmTier(absErr) {
    var e = (absErr / 1000).toFixed(2);
    if (absErr <= 200) {
      return {
        emoji: '🏆', name: '인간 시계',
        summary: '오차 ±' + e + '초! 놀랍도록 정확하게 10초를 맞혔어요.',
        desc: '숫자가 사라진 뒤에도 머릿속 시계가 정확하게 돌아갔어요. 이 정도면 시간 약속도 딱 맞출 수 있겠어요.'
      };
    }
    if (absErr <= 600) {
      return {
        emoji: '⏱️', name: '칼타이밍',
        summary: '오차 ±' + e + '초! 감각이 아주 좋아요.',
        desc: '한 끗 차이로 인간 시계 자리예요. 마음속으로 "하나, 둘…" 하고 세면 오차가 더 줄어들어요.'
      };
    }
    if (absErr <= 1500) {
      return {
        emoji: '🎯', name: '근접',
        summary: '오차 ±' + e + '초! 꽤 가깝게 10초를 맞혔어요.',
        desc: '1초 안팎이면 충분히 좋아요. 숨을 천천히 내쉬며 세면 체감이 훨씬 안정돼요.'
      };
    }
    return {
      emoji: '😅', name: '아쉽!',
      summary: '오차 ±' + e + '초! 이번엔 10초와 조금 멀리 갔어요.',
      desc: '숫자가 사라진 뒤에 천천히 세어 보거나, 다른 리듬으로 다시 도전해 보세요.'
    };
  }

  function stopTm() {
    if (!tm.playing || !tm.running) return;
    var elapsed = performance.now() - tm.startedAt;
    tm.running = false;
    tm.playing = false;
    if (tm.hideTimer) { clearTimeout(tm.hideTimer); tm.hideTimer = null; }
    if (tm.raf) { cancelAnimationFrame(tm.raf); tm.raf = null; }
    $('tmStop').disabled = true;
    $('tmPlay').hidden = true;
    $('tmResult').hidden = false;
    var err = elapsed - TM_TARGET;
    var absErr = Math.abs(err);
    tm.errorMs = err;
    tm.elapsedSec = (elapsed / 1000).toFixed(2);
    var sign = err >= 0 ? '+' : '−';
    var secText = (elapsed / 1000).toFixed(2) + '초';
    var errText = sign + (absErr / 1000).toFixed(2) + '초';
    var tier = tmTier(absErr);
    var prev = readStore(BEST_KEYS.timer10);
    var prevErr = prev && typeof prev.errMs === 'number' ? prev.errMs : null;
    var isNew = prevErr === null || absErr < prevErr;
    if (isNew) writeStore(BEST_KEYS.timer10, { errMs: absErr });
    var bestErr = isNew ? absErr : prevErr;
    setText($('tmEmoji'), tier.emoji);
    setText($('tmName'), tier.name);
    setText($('tmScore'), secText + ' · 오차 ' + errText);
    setText($('tmSummary'), tier.summary);
    setText($('tmDesc'), tier.desc);
    setText($('tmStatTime'), secText);
    setText($('tmStatErr'), '±' + (absErr / 1000).toFixed(2) + '초');
    setText($('tmStatBest'), '±' + (bestErr / 1000).toFixed(2) + '초');
    $('tmNewBest').hidden = !isNew;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-timer10');
  }

  function buildTmShareText() {
    var err = tm.errorMs || 0;
    var absErr = Math.abs(err);
    var tier = tmTier(absErr);
    var sign = err >= 0 ? '+' : '−';
    return [
      '⏱️ 딱 10초 맞추기 — 내 기록 ' + (tm.elapsedSec || '0.00') + '초 (오차 ' + sign + (absErr / 1000).toFixed(2) + '초) · ' + tier.emoji + ' ' + tier.name,
      '숫자가 사라진 뒤 체감으로 10.00초에 멈춘 기록이에요!',
      '👉 나도 도전하기: ' + QUIZ_URL + '#timer10',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 9 로직: 1 to 25 숫자 터치 ---------------- */
  var num = { playing: false, next: 1, misses: 0, startAt: 0, raf: null };

  function numTick() {
    if (!num.playing) return;
    setText($('numClock'), ((performance.now() - num.startAt) / 1000).toFixed(2) + '초');
    num.raf = requestAnimationFrame(numTick);
  }

  function renderNumBoard() {
    var cells = [];
    for (var i = 1; i <= 25; i++) cells.push(i);
    for (var j = cells.length - 1; j > 0; j--) {
      var k = randInt(0, j);
      var tmp = cells[j];
      cells[j] = cells[k];
      cells[k] = tmp;
    }
    var board = $('numBoard');
    resetChildren(board);
    cells.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'num-cell';
      b.textContent = String(n);
      b.setAttribute('aria-label', n + '번');
      b.addEventListener('click', function () { pickNum(n, b); });
      board.appendChild(b);
    });
  }

  function startNum() {
    num.playing = true;
    num.next = 1;
    num.misses = 0;
    $('numIntro').hidden = true;
    $('numResult').hidden = true;
    $('numPlay').hidden = false;
    setText($('numStep'), '다음 숫자 1');
    setText($('numMiss'), '실수 0');
    setText($('numMsg'), '');
    $('numMsg').className = 'color-msg';
    renderNumBoard();
    num.startAt = performance.now();
    if (num.raf) cancelAnimationFrame(num.raf);
    numTick();
    syncAffiliates();
    scrollToPanel('panel-num25');
  }

  function numCancel() {
    num.playing = false;
    if (num.raf) { cancelAnimationFrame(num.raf); num.raf = null; }
    $('numPlay').hidden = true;
    $('numIntro').hidden = false;
    syncAffiliates();
  }

  function pickNum(n, btn) {
    if (!num.playing) return;
    if (n === num.next) {
      btn.classList.add('is-done');
      btn.disabled = true;
      num.next += 1;
      if (num.next > 25) { finishNum(); return; }
      setText($('numStep'), '다음 숫자 ' + num.next);
      setText($('numMsg'), '');
      $('numMsg').className = 'color-msg';
    } else {
      num.misses += 1;
      setText($('numMiss'), '실수 ' + num.misses + ' (+1초)');
      btn.classList.add('is-miss');
      setTimeout(function () { btn.classList.remove('is-miss'); }, 300);
      setText($('numMsg'), '❌ ' + num.next + '부터 차례대로 눌러 주세요! (+1초)');
      $('numMsg').className = 'color-msg is-miss';
    }
  }

  function numTier(sec) {
    var t = sec.toFixed(2);
    if (sec <= 18) {
      return {
        emoji: '🏆', name: '신의 손',
        summary: t + '초! 1부터 25까지 눈 깜짝할 사이에 끝냈어요.',
        desc: '눈으로 찾고 손으로 누르는 속도가 환상적이에요. 순발력 테스트 상위권 실력이에요.'
      };
    }
    if (sec <= 26) {
      return {
        emoji: '⚡', name: '스피드',
        summary: t + '초! 빠르고 정확하게 1부터 25까지 눌렀어요.',
        desc: '충분히 빠른 기록이에요. 숫자를 찾을 때 보드 전체를 훑는 습관을 들이면 신의 손도 노려볼 만해요.'
      };
    }
    if (sec <= 38) {
      return {
        emoji: '🎯', name: '안정권',
        summary: t + '초! 차분하게 순서대로 잘 눌렀어요.',
        desc: '정확하게 끝까지 해내는 게 중요해요. 다음 숫자 주변부터 먼저 보면 시간이 줄어요.'
      };
    }
    return {
      emoji: '🐢', name: '차근차근',
      summary: t + '초! 천천히 하나씩 정확하게 끝냈어요.',
      desc: '한 줄씩 숫자를 훑어 미리 위치를 기억해 두면 속도가 금방 붙어요.'
    };
  }

  function finishNum() {
    num.playing = false;
    if (num.raf) { cancelAnimationFrame(num.raf); num.raf = null; }
    var raw = performance.now() - num.startAt;
    var totalSec = (raw + num.misses * 1000) / 1000;
    var sec = Math.round(totalSec * 100) / 100;
    num.finalSec = sec;
    var tier = numTier(sec);
    var prev = readStore(BEST_KEYS.num25);
    var prevSec = prev && typeof prev.sec === 'number' ? prev.sec : null;
    var isNew = prevSec === null || sec < prevSec;
    if (isNew) writeStore(BEST_KEYS.num25, { sec: sec });
    var bestSec = isNew ? sec : prevSec;
    $('numPlay').hidden = true;
    $('numResult').hidden = false;
    setText($('numEmoji'), tier.emoji);
    setText($('numName'), tier.name);
    setText($('numScore'), sec.toFixed(2) + '초');
    setText($('numSummary'), tier.summary);
    setText($('numDesc'), tier.desc);
    setText($('numStatTime'), sec.toFixed(2) + '초');
    setText($('numStatMiss'), String(num.misses));
    setText($('numStatBest'), bestSec.toFixed(2) + '초');
    $('numNewBest').hidden = !isNew;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-num25');
  }

  function buildNumShareText() {
    var sec = num.finalSec || 0;
    var tier = numTier(sec);
    return [
      '🎲 1 to 25 숫자 터치 — ' + sec.toFixed(2) + '초 · ' + tier.emoji + ' ' + tier.name,
      '1부터 25까지 순서대로 누른 내 기록이에요!',
      '👉 나도 도전하기: ' + QUIZ_URL + '#num25',
      PROMO_LINE
    ].join('\n');
  }

  /* ---------------- 탭 10 로직: 숫자 기억력 테스트 ---------------- */
  var MEM_SHOW_MS = 2000;
  var mem = { playing: false, len: 3, digits: '', cleared: 0, rounds: 0, typed: '', phase: 'idle', timer: null };

  function randDigits(n) {
    var out = '';
    for (var i = 0; i < n; i++) out += String(randInt(0, 9));
    return out;
  }

  function renderMemTyped() {
    var pad = mem.typed;
    var blanks = '';
    for (var i = pad.length; i < mem.len; i++) blanks += '·';
    setText($('memTyped'), (pad + blanks).split('').join(' '));
    $('memOk').disabled = mem.typed.length !== mem.len;
  }

  function startMem() {
    mem.playing = true;
    mem.len = 3;
    mem.cleared = 0;
    mem.rounds = 0;
    mem.typed = '';
    mem.phase = 'idle';
    if (mem.timer) { clearTimeout(mem.timer); mem.timer = null; }
    $('memIntro').hidden = true;
    $('memResult').hidden = true;
    $('memPlay').hidden = false;
    syncAffiliates();
    scrollToPanel('panel-nummem');
    showMemDigits();
  }

  function showMemDigits() {
    mem.phase = 'show';
    mem.typed = '';
    setText($('memStep'), mem.len + '자리 도전');
    $('memStage').hidden = false;
    $('memInputWrap').hidden = true;
    mem.digits = randDigits(mem.len);
    $('memDigits').textContent = mem.digits;
    setText($('memHint'), '잠깐! 2초 동안 숫자를 기억하세요…');
    if (mem.timer) clearTimeout(mem.timer);
    mem.timer = setTimeout(function () {
      mem.timer = null;
      if (!mem.playing) return;
      mem.phase = 'input';
      var mask = '';
      for (var i = 0; i < mem.len; i++) mask += '•';
      $('memDigits').textContent = mask;
      setText($('memHint'), '방금 본 숫자를 순서대로 입력하세요');
      $('memInputWrap').hidden = false;
      renderMemTyped();
    }, MEM_SHOW_MS);
  }

  function memKey(k) {
    if (!mem.playing || mem.phase !== 'input') return;
    if (k === 'del') {
      mem.typed = mem.typed.slice(0, -1);
      renderMemTyped();
      return;
    }
    if (k === 'ok') { submitMem(); return; }
    if (mem.typed.length >= mem.len) return;
    mem.typed += k;
    renderMemTyped();
  }

  function submitMem() {
    if (!mem.playing || mem.phase !== 'input' || mem.typed.length !== mem.len) return;
    if (mem.typed === mem.digits) {
      mem.cleared = mem.len;
      mem.rounds += 1;
      mem.phase = 'ok';
      $('memDigits').textContent = '정답! ⭕';
      setText($('memHint'), '정답! 다음은 ' + (mem.len + 1) + '자리예요');
      $('memInputWrap').hidden = true;
      if (mem.timer) clearTimeout(mem.timer);
      mem.timer = setTimeout(function () {
        mem.timer = null;
        if (!mem.playing) return;
        mem.len += 1;
        showMemDigits();
      }, 900);
    } else {
      mem.phase = 'fail';
      finishMem(true);
    }
  }

  function memCancel() {
    mem.playing = false;
    mem.phase = 'idle';
    if (mem.timer) { clearTimeout(mem.timer); mem.timer = null; }
    $('memPlay').hidden = true;
    $('memIntro').hidden = false;
    syncAffiliates();
  }

  function memTier(digits, reached) {
    if (digits >= 10) {
      return {
        emoji: '🏆', name: '절대 기억력',
        summary: digits + '자리까지 성공! 숫자를 통째로 사진처럼 담는 기억력이에요.',
        desc: '긴 숫자도 순서대로 착착 기억해 냈어요. 전화번호·비밀번호도 이 기억력이면 문제없겠어요.'
      };
    }
    if (digits >= 8) {
      return {
        emoji: '🧠', name: '기억 천재',
        summary: digits + '자리까지 성공! 기억력이 정말 좋아요.',
        desc: '숫자를 몇 자리씩 묶어서 기억하면 두 자리 더 늘릴 수 있어요. 예: 482 · 917처럼 끊어서 외우기.'
      };
    }
    if (digits >= 6) {
      return {
        emoji: '⚡', name: '좋은 기억력',
        summary: digits + '자리까지 성공! 평균보다 좋은 기억력이에요.',
        desc: '2~3자리씩 리듬을 붙여 외우면 더 긴 숫자도 기억할 수 있어요.'
      };
    }
    if (digits >= 3) {
      return {
        emoji: '🙂', name: '평범한 기억력',
        summary: digits + '자리까지 성공! 기본기는 충분해요.',
        desc: '숫자를 소리 내어 한 번 읽어 보면 기억이 오래가요. 다시 도전해 보세요.'
      };
    }
    return {
      emoji: '🐣', name: '이제 시작',
      summary: reached ? (reached + '자리에서 아쉽게 멈췄어요.') : '첫 3자리에서 아쉽게 멈췄어요.',
      desc: '숫자를 한 덩어리로 소리 내어 읽으면 기억하기 훨씬 쉬워져요. 다시 한 번 도전해 보세요.'
    };
  }

  function finishMem(failed) {
    if (!mem.playing) return;
    mem.playing = false;
    mem.phase = 'idle';
    if (mem.timer) { clearTimeout(mem.timer); mem.timer = null; }
    var digits = mem.cleared;
    var tier = memTier(digits, mem.len);
    var prev = readStore(BEST_KEYS.nummem);
    var prevDigits = prev && prev.digits ? prev.digits : 0;
    var isNew = digits > prevDigits;
    if (isNew) writeStore(BEST_KEYS.nummem, { digits: digits });
    var bestDigits = Math.max(prevDigits, digits);
    $('memPlay').hidden = true;
    $('memResult').hidden = false;
    setText($('memEmoji'), tier.emoji);
    setText($('memName'), tier.name);
    setText($('memScore'), digits > 0
      ? digits + '자리까지 성공!' + (failed ? ' (' + mem.len + '자리에서 멈춤)' : '')
      : mem.len + '자리에서 아쉽게 멈췄어요');
    setText($('memSummary'), tier.summary);
    setText($('memDesc'), tier.desc);
    setText($('memStatDigits'), digits + '자리');
    setText($('memStatRounds'), String(mem.rounds));
    setText($('memStatBest'), bestDigits + '자리');
    $('memNewBest').hidden = !isNew || digits === 0;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-nummem');
  }

  function buildMemShareText() {
    var digits = mem.cleared;
    var tier = memTier(digits, mem.len);
    var head = digits > 0
      ? '🔢 숫자 기억력 테스트 — ' + digits + '자리까지 성공! ' + tier.emoji + ' ' + tier.name
      : '🔢 숫자 기억력 테스트 — 3자리부터 도전! ' + tier.emoji + ' ' + tier.name;
    return [
      head,
      '2초 동안 숫자를 기억해서 맞히는 만큼 1자리씩 늘어나는 게임이에요!',
      '👉 나도 도전하기: ' + QUIZ_URL + '#nummem',
      PROMO_LINE
    ].join('\n');
  }


  /* ---------------- 탭 11 로직: 🐻 돈줍는 곰돌이 (45초 돈줍기 무료 웹게임 · 100% 자체 제작 Canvas) ---------------- */
  var CB_DURATION = 45;
  var CB_ASPECT = 440 / 360;
  var CB_BG_SRC = 'assets/bear-game-bg.png';
  var CB_SPRITE_SRC = 'assets/bear-sprite.png';
  var CB_SPRITE_RATIO = 629 / 500;
  var CB_EDGE = 38; /* 곰돌이 스프라이트 반폭(30% 축소 반영) — 화면 밖으로 잘리지 않게 */
  var CB_BEAR_W = 84; /* 곰돌이 스프라이트 표시 폭(기존 120 → 약 30% 축소) */
  var cbArt = { started: false, bg: null, sprite: null, bgOk: false, spriteOk: false, sprites: null };
  var cb = {
    playing: false, paused: false, raf: 0, lastT: 0, w: 360, h: 440, dpr: 1,
    bearX: 180, targetX: 180, bearVx: 0, keyLeft: false, keyRight: false, pointerDown: false,
    items: [], parts: [], floats: [],
    score: 0, hearts: 3, coins: 0, bills: 0, clovers: 0, bombsHit: 0,
    timeLeft: CB_DURATION, elapsed: 0, spawnTimer: 0.4, fever: 0, shake: 0, flash: 0,
    bearMood: 0, combo: 0, comboFlash: 0,
    squash: 0, squashV: 0, wobble: 0, wobbleV: 0, recoil: 0, hitDir: 1,
    soundOn: false, audio: null, best: 0, lastSec: -1, finishedBy: 'time', drawn: false
  };

  function cbTier(score) {
    if (score >= 1050) return { emoji: '👑', name: '전설의 돈줍 곰돌이', summary: '45초를 온통 돈비처럼 쏟아붓는 실력!', desc: '동전·지폐·클로버를 가리지 않고 척척 받아냈어요. 이 기록은 쉽게 깨지지 않을 거예요.' };
    if (score >= 750) return { emoji: '🏆', name: '돈비 장인', summary: '떨어지는 돈을 거의 다 주워 담았어요.', desc: '세금 고지서를 잘 피하면서 클로버 피버까지 챙겼어요. 조금만 더 집중하면 전설도 노려볼 수 있어요.' };
    if (score >= 450) return { emoji: '💰', name: '돈줍는 곰돌이', summary: '동전도 지폐도 알차게 주워 담았어요.', desc: '좌우 이동이 안정적이에요. 클로버가 나올 때 피버를 이어 가면 점수가 확 올라가요.' };
    if (score >= 200) return { emoji: '🐻', name: '알뜰 곰돌이', summary: '한 번 더 하면 기록이 훌쩍 오를 감각이에요.', desc: '동전만 받아도 점수가 차곡차곡 쌓여요. 빨간 세금 고지서가 보이면 과감히 피해 보세요.' };
    return { emoji: '🐣', name: '동전 줍기 새싹', summary: '이제 막 돈줍기를 시작한 곰돌이예요.', desc: '게임 화면을 좌우로 드래그하면 곰돌이가 손가락을 따라와요. 한 판 더 달려 볼까요?' };
  }

  /* ---- 아트 에셋(일러스트 배경·곰돌이 스프라이트) 로드 + 아이템 스프라이트 굽기 ---- */
  function cbLoadArt() {
    if (cbArt.started) return;
    cbArt.started = true;
    try {
      var bg = new Image();
      bg.onload = function () { cbArt.bg = bg; cbArt.bgOk = true; if (activeTab === 'coin-bear') cbRender(); };
      bg.onerror = function () { cbArt.bgOk = false; };
      bg.src = CB_BG_SRC;
      var sp = new Image();
      sp.onload = function () { cbArt.sprite = sp; cbArt.spriteOk = true; if (activeTab === 'coin-bear') cbRender(); };
      sp.onerror = function () { cbArt.spriteOk = false; };
      sp.src = CB_SPRITE_SRC;
    } catch (e) { /* 이미지를 못 읽으면 벡터 폴백으로 그린다 */ }
    cbArt.sprites = cbBuildItemSprites();
  }

  function cbMakeSprite(w, h, paint) {
    try {
      var c = document.createElement('canvas');
      var s = 3;
      c.width = Math.round(w * s);
      c.height = Math.round(h * s);
      var g = c.getContext('2d');
      if (!g) return null;
      g.scale(s, s);
      paint(g, w, h);
      return c;
    } catch (e) { return null; }
  }

  function cbBuildItemSprites() {
    var FONT = '"Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
    var coin = cbMakeSprite(36, 36, function (g, w, h) {
      var cx = w / 2, cy = h / 2, r = w / 2 - 1.4;
      var rim = g.createLinearGradient(0, 0, w, h);
      rim.addColorStop(0, '#ffe9a0'); rim.addColorStop(0.45, '#ffc63a'); rim.addColorStop(1, '#b96f08');
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = rim; g.fill();
      g.lineWidth = 1.1; g.strokeStyle = '#a86408'; g.stroke();
      g.save(); g.strokeStyle = 'rgba(140,80,5,.42)'; g.lineWidth = 0.9;
      for (var i = 0; i < 24; i++) {
        var a = i / 24 * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
        g.lineTo(cx + Math.cos(a) * r * 0.97, cy + Math.sin(a) * r * 0.97);
        g.stroke();
      }
      g.restore();
      var face = g.createLinearGradient(w * 0.15, h * 0.1, w * 0.85, h * 0.95);
      face.addColorStop(0, '#fff6bd'); face.addColorStop(0.5, '#ffd451'); face.addColorStop(1, '#e89a12');
      g.beginPath(); g.arc(cx, cy, r * 0.78, 0, Math.PI * 2); g.fillStyle = face; g.fill();
      g.lineWidth = 1; g.strokeStyle = 'rgba(160,95,8,.6)'; g.stroke();
      g.beginPath(); g.arc(cx, cy, r * 0.62, Math.PI * 1.08, Math.PI * 1.55);
      g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = 1.6; g.lineCap = 'round'; g.stroke();
      g.fillStyle = '#9c6208';
      g.font = '800 ' + (r * 1.2).toFixed(1) + 'px ' + FONT;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('₩', cx, cy + 0.8);
      g.beginPath(); g.ellipse(cx - r * 0.34, cy - r * 0.42, r * 0.2, r * 0.11, -0.6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
    });
    var bill = cbMakeSprite(48, 32, function (g, w, h) {
      var x = 2, y = 3, bw = w - 4, bh = h - 6, rd = 5;
      g.save();
      g.shadowColor = 'rgba(10,60,30,.28)'; g.shadowBlur = 3; g.shadowOffsetY = 1.3;
      cbRoundRect(g, x, y, bw, bh, rd);
      var bgGrad = g.createLinearGradient(x, y, x + bw, y + bh);
      bgGrad.addColorStop(0, '#9ce6bb'); bgGrad.addColorStop(0.5, '#57c184'); bgGrad.addColorStop(1, '#2f9a63');
      g.fillStyle = bgGrad; g.fill();
      g.restore();
      cbRoundRect(g, x, y, bw, bh, rd); g.lineWidth = 1.4; g.strokeStyle = '#1c7a4b'; g.stroke();
      cbRoundRect(g, x + 3, y + 3, bw - 6, bh - 6, rd - 2); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.65)'; g.stroke();
      g.beginPath(); g.moveTo(w * 0.5, y + 1); g.lineTo(w * 0.5, y + bh - 1); g.strokeStyle = 'rgba(20,90,55,.35)'; g.lineWidth = 1; g.stroke();
      g.beginPath(); g.moveTo(w * 0.5 + 1.2, y + 1); g.lineTo(w * 0.5 + 1.2, y + bh - 1); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 0.8; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.beginPath(); g.arc(x + 5.6, y + 5.6, 1.8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + bw - 5.6, y + 5.6, 1.8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 5.6, y + bh - 5.6, 1.8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + bw - 5.6, y + bh - 5.6, 1.8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(w * 0.5, h * 0.5, 5.8, 0, Math.PI * 2);
      g.fillStyle = '#e9fbf1'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#1c7a4b'; g.stroke();
      g.fillStyle = '#1c7a4b'; g.font = '800 8px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('₩', w * 0.5, h * 0.5 + 0.5);
      g.save(); cbRoundRect(g, x, y, bw, bh, rd); g.clip();
      g.beginPath(); g.moveTo(-2, y + bh + 1); g.lineTo(w * 0.3, y - 1); g.lineTo(w * 0.44, y - 1); g.lineTo(-2 + w * 0.14, y + bh + 1); g.closePath();
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.restore();
    });
    var clover = cbMakeSprite(42, 42, function (g, w, h) {
      var cx = w / 2, cy = h / 2 - 1.5;
      var rad = g.createRadialGradient(cx, cy, 1, cx, cy, w * 0.5);
      rad.addColorStop(0, 'rgba(255,240,150,.95)'); rad.addColorStop(0.45, 'rgba(180,240,120,.4)'); rad.addColorStop(1, 'rgba(150,230,110,0)');
      g.fillStyle = rad; g.beginPath(); g.arc(cx, cy, w * 0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(cx, cy + 5); g.quadraticCurveTo(cx + 2.5, cy + 12.5, cx + 8.5, cy + 16.5);
      g.strokeStyle = '#1f7a3d'; g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke();
      for (var k = 0; k < 4; k++) {
        g.save(); g.translate(cx, cy); g.rotate(k * Math.PI / 2);
        g.beginPath();
        g.moveTo(0, -1.5);
        g.bezierCurveTo(-9.5, -6, -9, -15, -3.4, -14.2);
        g.bezierCurveTo(-1.5, -13.9, 0, -12.3, 0, -10.5);
        g.bezierCurveTo(0, -12.3, 1.5, -13.9, 3.4, -14.2);
        g.bezierCurveTo(9, -15, 9.5, -6, 0, -1.5);
        g.closePath();
        var lg = g.createLinearGradient(0, -1.5, 0, -14.5);
        lg.addColorStop(0, '#2f9a52'); lg.addColorStop(1, '#83e38c');
        g.fillStyle = lg; g.fill();
        g.lineWidth = 1.1; g.strokeStyle = '#176b32'; g.stroke();
        g.beginPath(); g.moveTo(0, -3); g.lineTo(0, -10); g.strokeStyle = 'rgba(220,255,210,.7)'; g.lineWidth = 0.9; g.stroke();
        g.restore();
      }
      g.beginPath(); g.arc(cx, cy, 2.7, 0, Math.PI * 2); g.fillStyle = '#ffe27a'; g.fill();
      g.lineWidth = 0.9; g.strokeStyle = '#c99a15'; g.stroke();
    });
    var tax = cbMakeSprite(48, 46, function (g, w, h) {
      var x = 3, y = 9, bw = w - 6, bh = h - 16, cx = w / 2;
      g.save();
      g.shadowColor = 'rgba(120,10,10,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 1.6;
      cbRoundRect(g, x, y, bw, bh, 5.5);
      var gg = g.createLinearGradient(x, y, x + bw, y + bh);
      gg.addColorStop(0, '#ff7a6e'); gg.addColorStop(0.5, '#e63b3b'); gg.addColorStop(1, '#b8131c');
      g.fillStyle = gg; g.fill(); g.restore();
      cbRoundRect(g, x, y, bw, bh, 5.5); g.lineWidth = 1.8; g.strokeStyle = '#7e1014'; g.stroke();
      /* 봉투 접힌 윗면 */
      g.beginPath(); g.moveTo(x + 2.5, y + 2); g.lineTo(cx, y + bh * 0.36); g.lineTo(x + bw - 2.5, y + 2);
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke();
      /* 화난 눈썹 + 눈 */
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 11, y + bh * 0.4); g.lineTo(cx - 3.4, y + bh * 0.52); g.stroke();
      g.beginPath(); g.moveTo(cx + 11, y + bh * 0.4); g.lineTo(cx + 3.4, y + bh * 0.52); g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(cx - 6, y + bh * 0.62, 2.7, 3.1, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(cx + 6, y + bh * 0.62, 2.7, 3.1, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7e1014';
      g.beginPath(); g.arc(cx - 5.2, y + bh * 0.64, 1.3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx + 6.8, y + bh * 0.64, 1.3, 0, Math.PI * 2); g.fill();
      /* 세금 라벨 띠 */
      g.save();
      cbRoundRect(g, x + 5, y + bh - 12.6, bw - 10, 10, 3.2);
      g.fillStyle = 'rgba(255,255,255,.94)'; g.fill();
      g.restore();
      g.fillStyle = '#b8131c';
      g.font = '800 7.4px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('세금', cx, y + bh - 7.3);
      /* 경고 배지 */
      g.beginPath(); g.arc(w - 9.4, 9, 6.8, 0, Math.PI * 2); g.fillStyle = '#ffd33c'; g.fill();
      g.lineWidth = 1.3; g.strokeStyle = '#8a5a00'; g.stroke();
      g.fillStyle = '#7a3b00'; g.font = '900 9.5px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('!', w - 9.4, 9.6);
    });
    return { coin: coin, bill: bill, clover: clover, tax: tax };
  }

  function cbSyncHud() {
    setText($('cbScore'), String(cb.score));
    var heartsTxt = cb.hearts >= 3 ? '❤❤❤' : cb.hearts === 2 ? '❤❤' : cb.hearts === 1 ? '❤' : '—';
    setText($('cbHearts'), heartsTxt);
    var hEl = $('cbHearts');
    if (hEl) hEl.setAttribute('aria-label', '남은 하트 ' + Math.max(0, cb.hearts) + '개');
    setText($('cbStep'), '점수 ' + cb.score + (cb.fever > 0 ? ' · 🔥 FEVER ×2' : '') + (cb.combo >= 2 ? ' · ' + cb.combo + '연속' : ''));
    var sec = Math.max(0, Math.ceil(cb.timeLeft));
    setText($('cbTime'), '⏱ ' + sec + '초');
    var pct = Math.max(0, Math.min(100, cb.timeLeft / CB_DURATION * 100));
    var bar = $('cbTimeBar');
    if (bar) bar.style.width = pct + '%';
    var prog = $('cbProgress');
    if (prog) prog.setAttribute('aria-valuenow', String(sec));
    var feverEl = $('cbFever');
    if (feverEl) feverEl.hidden = !(cb.fever > 0);
    var clock = $('cbTime');
    if (clock) clock.classList.toggle('is-urgent', cb.timeLeft <= 10);
    var timeBox = $('cbProgress');
    if (timeBox) timeBox.classList.toggle('is-urgent', cb.timeLeft <= 10);
  }

  function cbResize() {
    var canvas = $('cbCanvas');
    if (!canvas) return;
    cbLoadArt();
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width > 0 ? rect.width : 340;
    var cssH = rect.height > 0 ? rect.height : cssW * CB_ASPECT;
    cb.w = Math.max(220, Math.round(cssW));
    cb.h = Math.max(260, Math.round(cssH));
    cb.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cb.w * cb.dpr);
    canvas.height = Math.round(cb.h * cb.dpr);
    if (!cb.bearX || !cb.drawn) { cb.bearX = cb.w / 2; cb.targetX = cb.w / 2; }
    cb.targetX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, cb.targetX));
    cb.bearX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, cb.bearX));
    cbRender();
  }

  function cbResetPreview() {
    /* 결과·진행 중이 아닐 때 인트로 탭으로 돌아왔을 때 캔버스 미리보기를 그려 둔다 */
    if (cb.playing) return;
    var intro = $('cbIntro');
    if (intro && !intro.hidden) { cbResize(); }
  }

  function cbEnsureAudio() {
    if (cb.audio) return cb.audio;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      cb.audio = new AC();
    } catch (e) { cb.audio = null; }
    return cb.audio;
  }

  function cbBeep(freq, dur, type, vol, delay) {
    if (!cb.soundOn) return;
    var ac = cbEnsureAudio();
    if (!ac) return;
    try {
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      var t0 = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator();
      var g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(vol || 0.05, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (e) { /* 오디오를 못 쓰는 환경이면 조용히 넘어감 */ }
  }

  function cbToggleSound() {
    cb.soundOn = !cb.soundOn;
    var btn = $('cbSound');
    if (btn) {
      btn.setAttribute('aria-pressed', cb.soundOn ? 'true' : 'false');
      btn.textContent = cb.soundOn ? '🔊 소리 끄기' : '🔇 소리 켜기';
    }
    if (cb.soundOn) {
      cbEnsureAudio();
      cbBeep(880, 0.09, 'triangle', 0.05, 0);
      cbBeep(1320, 0.1, 'triangle', 0.04, 0.07);
      showToast('효과음을 켰어요');
    } else {
      showToast('효과음을 껐어요');
    }
  }

  function cbBindCanvas() {
    var canvas = $('cbCanvas');
    if (!canvas) return;
    function pointerTo(e) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      var x = (e.clientX - rect.left) / rect.width * cb.w;
      cb.targetX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, x));
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (!cb.playing) return;
      cb.pointerDown = true;
      pointerTo(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!cb.playing || !cb.pointerDown) return;
      pointerTo(e);
      e.preventDefault();
    });
    function release(e) {
      cb.pointerDown = false;
      if (e && e.pointerId !== undefined) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', function () { cb.pointerDown = false; });
    canvas.addEventListener('touchstart', function (e) {
      if (!cb.playing || !e.touches || !e.touches.length) return;
      var rect = canvas.getBoundingClientRect();
      var x = (e.touches[0].clientX - rect.left) / rect.width * cb.w;
      cb.targetX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, x));
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', function (e) {
      if (!cb.playing || !e.touches || !e.touches.length) return;
      var rect = canvas.getBoundingClientRect();
      var x = (e.touches[0].clientX - rect.left) / rect.width * cb.w;
      cb.targetX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, x));
      e.preventDefault();
    }, { passive: false });
  }

  function cbKeyDown(e) {
    if (activeTab !== 'coin-bear' || !cb.playing || cb.paused) return;
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { cb.keyLeft = true; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { cb.keyRight = true; e.preventDefault(); }
  }

  function cbKeyUp(e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') cb.keyLeft = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') cb.keyRight = false;
  }

  function cbSpawn() {
    var ratio = Math.min(1, cb.elapsed / CB_DURATION);
    var r = Math.random();
    var bombP = 0.13 + ratio * 0.06;
    var cloverP = 0.055;
    var billP = 0.16;
    var type;
    if (r < bombP) type = 'bomb';
    else if (r < bombP + cloverP) type = 'clover';
    else if (r < bombP + cloverP + billP) type = 'bill';
    else type = 'coin';
    var margin = 30;
    var startX = margin + Math.random() * (cb.w - margin * 2);
    cb.items.push({
      type: type,
      x: startX, bx: startX,
      y: -30,
      vy: (148 + Math.random() * 55) + ratio * 172,
      rot: (Math.random() - 0.5) * 0.7,
      vrot: (Math.random() - 0.5) * 1.8,
      spin: Math.random() * Math.PI * 2,
      spinV: 2.1 + Math.random() * 1.7,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 7 + Math.random() * 9,
      trailT: 0,
      t: 0,
      dead: false
    });
  }

  function cbAddPart(p) { cb.parts.push(p); }

  function cbPopParts(x, y, color, n, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (44 + Math.random() * 128) * (power || 1);
      var star = i % 3 === 0;
      cbAddPart({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 46,
        life: 0.42 + Math.random() * 0.34, max: 0.76,
        r: star ? 4.5 + Math.random() * 3.5 : 2 + Math.random() * 3.2,
        color: color, shape: star ? 'star' : 'dot',
        rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 7,
        grav: 360
      });
    }
  }

  function cbFloat(x, y, text, color, big) {
    cb.floats.push({ x: x, y: y, text: text, color: color, big: !!big, life: 0.95, max: 0.95 });
  }

  function cbComboCheck(x, y) {
    var c = cb.combo;
    var bonus = 0;
    if (c === 3) bonus = 10;
    else if (c === 5) bonus = 20;
    else if (c === 10) bonus = 50;
    else if (c > 10 && c % 5 === 0) bonus = 20;
    if (bonus > 0) {
      cb.score += bonus;
      cb.comboFlash = 0.65;
      cbFloat(cb.bearX, cb.h - 194, c + '연속! +' + bonus, '#c2410c', true);
      for (var i = 0; i < 10; i++) {
        var a = (i / 10) * Math.PI * 2;
        cbAddPart({
          x: cb.bearX + Math.cos(a) * 14, y: cb.h - 86 + Math.sin(a) * 10,
          vx: Math.cos(a) * (90 + Math.random() * 60), vy: Math.sin(a) * 70 - 60,
          life: 0.6, max: 0.6, r: 5 + Math.random() * 3, color: '#ffd54a', shape: 'star',
          rot: Math.random() * Math.PI, vrot: 5, grav: 120
        });
      }
      cbBeep(1020 + Math.min(c, 20) * 20, 0.09, 'triangle', 0.05, 0.05);
      cbBeep(1500 + Math.min(c, 20) * 22, 0.13, 'triangle', 0.04, 0.13);
    }
  }

  function cbBreakCombo() {
    if (cb.combo >= 3) cbFloat(cb.bearX, cb.h - 178, '콤보 끊김', '#8a6a44', false);
    cb.combo = 0;
  }

  function cbCatch(item, mult) {
    if (item.type === 'coin') {
      var g1 = 10 * mult;
      cb.score += g1; cb.coins++; cb.bearMood = 0.22; cb.combo++;
      cb.squashV += 2.5;
      cbFloat(item.x, item.y - 24, '+' + g1, '#b45309', mult > 1);
      cbPopParts(item.x, item.y, '#f6c343', 8, 1);
      cbBeep(920, 0.07, 'triangle', 0.05, 0);
      cbBeep(1380, 0.06, 'triangle', 0.035, 0.04);
      cbComboCheck(item.x, item.y);
    } else if (item.type === 'bill') {
      var g2 = 30 * mult;
      cb.score += g2; cb.bills++; cb.bearMood = 0.3; cb.combo++;
      cb.squashV += 3.0;
      cbFloat(item.x, item.y - 24, '+' + g2, '#1c7a4b', mult > 1);
      cbPopParts(item.x, item.y, '#6cc596', 12, 1.15);
      cbBeep(620, 0.07, 'sine', 0.055, 0);
      cbBeep(930, 0.07, 'sine', 0.05, 0.055);
      cbBeep(1240, 0.09, 'sine', 0.04, 0.11);
      cbComboCheck(item.x, item.y);
    } else if (item.type === 'clover') {
      var g3 = 50 * mult;
      cb.score += g3; cb.clovers++; cb.combo++;
      var wasFever = cb.fever > 0;
      cb.fever = Math.max(cb.fever, 5); cb.bearMood = 0.42;
      cb.squashV += 3.5; cb.wobbleV += 1.3;
      cbFloat(item.x, item.y - 26, '+' + g3 + ' FEVER ×2!', '#166534', true);
      cbPopParts(item.x, item.y, '#4cc267', 18, 1.35);
      for (var h = 0; h < 8; h++) {
        var a = (h / 8) * Math.PI * 2;
        cbAddPart({
          x: item.x, y: item.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130,
          life: 0.55, max: 0.55, r: 6, color: '#ffe27a', shape: 'star', rot: a, vrot: 4, grav: 40
        });
      }
      cbBeep(660, 0.08, 'triangle', 0.05, 0);
      cbBeep(880, 0.08, 'triangle', 0.05, 0.07);
      cbBeep(1100, 0.08, 'triangle', 0.05, 0.14);
      cbBeep(1320, 0.14, 'triangle', 0.05, 0.21);
      cbComboCheck(item.x, item.y);
    } else if (item.type === 'bomb') {
      cb.hearts--; cb.bombsHit++;
      cb.combo = 0;
      cb.shake = 0.42; cb.flash = 0.4; cb.bearMood = -0.3;
      cb.recoil = 1;
      cb.hitDir = item.x < cb.bearX ? -1 : 1;
      cb.wobbleV += cb.hitDir * 5;
      cbFloat(item.x, item.y - 22, '하트 −1', '#b42318', true);
      cbPopParts(item.x, item.y, '#e5484d', 16, 1.25);
      cbBeep(190, 0.16, 'sawtooth', 0.07, 0);
      cbBeep(120, 0.26, 'sawtooth', 0.06, 0.09);
      if (cb.hearts <= 0) {
        cb.hearts = 0;
        cb.finishedBy = 'hearts';
        finishCb();
      }
    }
    item.dead = true;
    cbSyncHud();
  }

  function cbUpdate(dt) {
    cb.elapsed += dt;
    cb.timeLeft -= dt;
    if (cb.timeLeft <= 0) {
      cb.timeLeft = 0;
      cb.finishedBy = 'time';
      finishCb();
      return;
    }
    if (cb.fever > 0) cb.fever = Math.max(0, cb.fever - dt);
    if (cb.shake > 0) cb.shake = Math.max(0, cb.shake - dt);
    if (cb.flash > 0) cb.flash = Math.max(0, cb.flash - dt);
    if (cb.bearMood > 0) cb.bearMood = Math.max(0, cb.bearMood - dt);
    else if (cb.bearMood < 0) cb.bearMood = Math.min(0, cb.bearMood + dt);
    if (cb.comboFlash > 0) cb.comboFlash = Math.max(0, cb.comboFlash - dt);
    if (cb.recoil > 0) cb.recoil = Math.max(0, cb.recoil - dt * 2.8);

    /* 말랑말랑 스프링 (잡을 때 찌부러졌다 복원 · 맞으면 흔들림) */
    cb.squashV += (-cb.squash * 320 - cb.squashV * 16) * dt;
    cb.squash += cb.squashV * dt;
    cb.wobbleV += (-cb.wobble * 260 - cb.wobbleV * 14) * dt;
    cb.wobble += cb.wobbleV * dt;

    /* 곰돌이 좌우 이동 */
    if (cb.keyLeft) cb.targetX -= 384 * dt;
    if (cb.keyRight) cb.targetX += 384 * dt;
    cb.targetX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, cb.targetX));
    var prevX = cb.bearX;
    cb.bearX += (cb.targetX - cb.bearX) * Math.min(1, dt * 16);
    cb.bearX = Math.max(CB_EDGE, Math.min(cb.w - CB_EDGE, cb.bearX));
    cb.bearVx = dt > 0 ? (cb.bearX - prevX) / dt : 0;

    /* 떨어지는 돈 생성 — 시간이 지날수록 촘촘해진다 */
    cb.spawnTimer -= dt;
    if (cb.spawnTimer <= 0) {
      cbSpawn();
      var ratio = Math.min(1, cb.elapsed / CB_DURATION);
      var base = 0.62 - 0.34 * ratio;
      cb.spawnTimer = base * (0.82 + Math.random() * 0.36);
    }

    /* 아이템 이동 · 충돌 */
    var catchX = cb.bearX;
    var catchY = cb.h - 56;
    var mult = cb.fever > 0 ? 2 : 1;
    for (var i = 0; i < cb.items.length; i++) {
      var it = cb.items[i];
      if (it.dead) continue;
      it.t += dt;
      it.y += it.vy * dt;
      it.rot += it.vrot * dt;
      it.spin += it.spinV * dt;
      if (it.type === 'bill') {
        it.x = it.bx + Math.sin(it.t * 2.1 + it.swayPhase) * it.swayAmp * Math.min(1, it.t * 2.4);
      }
      if (it.type === 'clover') {
        it.trailT -= dt;
        if (it.trailT <= 0) {
          it.trailT = 0.05;
          cbAddPart({
            x: it.x + (Math.random() - 0.5) * 14, y: it.y + 8 + Math.random() * 8,
            vx: (Math.random() - 0.5) * 18, vy: 26 + Math.random() * 26,
            life: 0.5, max: 0.5, r: 3.5 + Math.random() * 2.8, color: '#ffe27a', shape: 'star',
            rot: Math.random() * Math.PI, vrot: 3, grav: -10
          });
        }
      }
      if (it.y > cb.h + 28) {
        it.dead = true;
        if (it.type !== 'bomb') cbBreakCombo();
        continue;
      }
      var dx = Math.abs(it.x - catchX);
      var dy = Math.abs(it.y - catchY);
      if (dx < 30 && dy < 28) {
        cbCatch(it, mult);
        if (!cb.playing) return;
      }
    }
    /* 정리 */
    for (var j = cb.items.length - 1; j >= 0; j--) { if (cb.items[j].dead) cb.items.splice(j, 1); }
    for (var k = cb.parts.length - 1; k >= 0; k--) {
      var pt = cb.parts[k];
      pt.life -= dt;
      if (pt.life <= 0) { cb.parts.splice(k, 1); continue; }
      pt.vy += (pt.grav || 360) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
    }
    for (var f = cb.floats.length - 1; f >= 0; f--) {
      var fl = cb.floats[f];
      fl.life -= dt;
      if (fl.life <= 0) { cb.floats.splice(f, 1); continue; }
      fl.y -= 48 * dt;
    }

    var sec = Math.ceil(cb.timeLeft);
    if (sec !== cb.lastSec) { cb.lastSec = sec; cbSyncHud(); }
  }

  function cbRoundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ---- 벡터 폴백(이미지를 못 불러온 환경) ---- */
  function cbDrawCoinVector(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f2b827'; ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = '#b97a0e'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe07a'; ctx.fill();
    ctx.strokeStyle = '#d99b1c'; ctx.lineWidth = Math.max(1, r * 0.09); ctx.stroke();
    ctx.fillStyle = '#a86b08';
    ctx.font = '800 ' + Math.round(r * 1.05) + 'px "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('₩', 0, r * 0.06);
    ctx.restore();
  }

  function cbDrawBearFallback(ctx) {
    var x = cb.bearX;
    var groundY = cb.h - 4;
    var mood = cb.bearMood;
    var bob = Math.sin(cb.elapsed * 7) * 1.6;
    var squash = 1 + Math.max(0, mood) * 0.5;
    var tilt = cb.keyLeft ? -0.06 : cb.keyRight ? 0.06 : 0;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, groundY - 4, 30, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120,80,20,.18)'; ctx.fill();
    ctx.translate(x, cb.h - 2 + bob);
    ctx.rotate(tilt);
    ctx.scale(0.7, 0.7);
    ctx.scale(1 + Math.max(0, mood) * 0.08, 1);
    var line = '#c08a4e';
    ctx.beginPath(); ctx.ellipse(0, -30, 27, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fff1d8'; ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = line; ctx.stroke();
    ctx.beginPath(); ctx.arc(-21, -86, 10.5, 0, Math.PI * 2); ctx.fillStyle = '#fbe6c8'; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(21, -86, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -70, 27 * squash, 0, Math.PI * 2); ctx.fillStyle = '#fbe6c8'; ctx.fill(); ctx.lineWidth = 2.8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -60, 12, 9, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff8ec'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -64, 4.6, 3.4, 0, 0, Math.PI * 2); ctx.fillStyle = '#5a3a14'; ctx.fill();
    ctx.beginPath(); ctx.arc(-10, -75, 3.8, 0, Math.PI * 2); ctx.fillStyle = '#3b2a17'; ctx.fill();
    ctx.beginPath(); ctx.arc(10, -75, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* ---- 배경 ---- */
  function cbDrawBackground(ctx) {
    var w = cb.w, h = cb.h, t = cb.elapsed;
    if (cbArt.bgOk && cbArt.bg && cbArt.bg.naturalWidth > 0) {
      var par = (cb.bearX - w / 2) / (w / 2); /* -1 .. 1 */
      var scale = Math.max(w / cbArt.bg.naturalWidth, h / cbArt.bg.naturalHeight) * 1.08;
      var dw = cbArt.bg.naturalWidth * scale, dh = cbArt.bg.naturalHeight * scale;
      var dx = (w - dw) / 2 - par * 7;
      var dy = (h - dh) / 2 + Math.sin(t * 0.5) * 2.2;
      ctx.drawImage(cbArt.bg, dx, dy, dw, dh);
      /* 햇살이 살랑살랑 흔들리는 오버레이 */
      var sh = 0.12 + Math.sin(t * 1.5) * 0.05;
      var sun = ctx.createLinearGradient(w, 0, w * 0.2, h * 0.85);
      sun.addColorStop(0, 'rgba(255,247,208,' + sh.toFixed(3) + ')');
      sun.addColorStop(0.5, 'rgba(255,232,170,0.02)');
      sun.addColorStop(1, 'rgba(255,232,170,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
    } else {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fff3d6');
      g.addColorStop(0.55, '#ffe9c0');
      g.addColorStop(1, '#f7dc9d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    /* 반짝이는 먼지·보케 (항상 은은하게) */
    ctx.save();
    for (var i = 0; i < 9; i++) {
      var seed = i * 91.37;
      var px = (Math.sin(seed * 1.7 + t * 0.22) * 0.5 + 0.5) * w;
      var py = (Math.sin(seed * 2.3 + t * 0.16 + i) * 0.5 + 0.5) * h * 0.72;
      var tw = 0.35 + 0.35 * Math.sin(t * 2.4 + seed);
      ctx.globalAlpha = Math.max(0, tw);
      cbDrawStarPath(ctx, px, py, 3 + (i % 3) * 1.4, t * 0.6 + i);
      ctx.fillStyle = '#fffbe6';
      ctx.fill();
    }
    ctx.restore();
    /* 피버: 황금빛 물결 + 금가루 비 */
    if (cb.fever > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,196,70,' + (0.10 + Math.sin(t * 9) * 0.03).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (var r = 0; r < 8; r++) {
        var rx = ((r + 0.5) / 8) * w + Math.sin(t * 0.8 + r * 1.9) * 16;
        var ry = ((t * 190 + r * 73) % (h + 130)) - 70;
        var grad = ctx.createLinearGradient(rx, ry - 42, rx - 9, ry + 26);
        grad.addColorStop(0, 'rgba(255,236,150,0)');
        grad.addColorStop(0.5, 'rgba(255,226,116,0.5)');
        grad.addColorStop(1, 'rgba(255,236,150,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(rx, ry - 24); ctx.lineTo(rx - 8, ry + 20); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function cbDrawStarPath(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (rot || 0) + i * Math.PI / 4;
      var rr = i % 2 ? r * 0.36 : r;
      var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /* ---- 떨어지는 아이템 ---- */
  function cbDrawItems(ctx) {
    var t = cb.elapsed;
    var S = cbArt.sprites || {};
    for (var i = 0; i < cb.items.length; i++) {
      var it = cb.items[i];
      if (it.dead) continue;
      if (it.type === 'coin') {
        var spin = Math.abs(Math.cos(it.spin));
        var sx = 0.3 + 0.7 * spin;
        var r = 16.5;
        ctx.save();
        ctx.translate(it.x, it.y);
        var gl = ctx.createRadialGradient(0, 0, 2, 0, 0, 25);
        gl.addColorStop(0, 'rgba(255,224,110,.55)');
        gl.addColorStop(1, 'rgba(255,224,110,0)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.fill();
        ctx.scale(sx, 1);
        if (S.coin) ctx.drawImage(S.coin, -r, -r, r * 2, r * 2);
        else cbDrawCoinVector(ctx, 0, 0, r, 0);
        ctx.restore();
        if (spin > 0.82) {
          var gr = 4 + 5 * spin + Math.sin(t * 22 + i) * 1.4;
          ctx.save();
          ctx.globalAlpha = 0.95;
          cbDrawStarPath(ctx, it.x - 7, it.y - 9, gr, t * 2);
          ctx.fillStyle = '#fffdf0';
          ctx.fill();
          ctx.restore();
        }
      } else if (it.type === 'bill') {
        var rot = Math.sin(it.t * 1.7 + it.swayPhase) * 0.3 + it.rot * 0.25;
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(rot);
        var bw = 44, bh = bw * 32 / 48;
        var soft = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
        soft.addColorStop(0, 'rgba(110,220,150,.32)');
        soft.addColorStop(1, 'rgba(110,220,150,0)');
        ctx.fillStyle = soft;
        ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();
        if (S.bill) ctx.drawImage(S.bill, -bw / 2, -bh / 2, bw, bh);
        ctx.restore();
        if (Math.abs(Math.sin(it.t * 3.2 + it.swayPhase)) > 0.93) {
          ctx.save();
          cbDrawStarPath(ctx, it.x + 11, it.y - 8, 4.5, t * 3);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.9;
          ctx.fill();
          ctx.restore();
        }
      } else if (it.type === 'clover') {
        var pulse = 1 + Math.sin(t * 5 + i) * 0.05;
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(Math.sin(it.t * 1.5 + it.swayPhase) * 0.18);
        ctx.scale(pulse, pulse);
        var cw = 46;
        if (S.clover) ctx.drawImage(S.clover, -cw / 2, -cw / 2, cw, cw);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.9;
        cbDrawStarPath(ctx, it.x - 12, it.y - 10, 4 + Math.sin(t * 9 + i) * 1.2, t * 2.4);
        ctx.fillStyle = '#fffde8';
        ctx.fill();
        ctx.restore();
      } else {
        /* 세금 고지서 — 경고 펄스 링 */
        var pl = 0.5 + 0.5 * Math.sin(t * 10 + i * 1.7);
        ctx.save();
        ctx.beginPath();
        ctx.arc(it.x, it.y, 23 + pl * 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(230,52,52,' + (0.62 - pl * 0.42).toFixed(3) + ')';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        var rg = ctx.createRadialGradient(it.x, it.y, 4, it.x, it.y, 34);
        rg.addColorStop(0, 'rgba(255,80,70,' + (0.22 + pl * 0.16).toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(255,80,70,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(it.x, it.y, 34, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(Math.sin(it.t * 6 + i) * 0.1 + it.rot * 0.15);
        var tw2 = 46, th2 = tw2 * 46 / 48;
        if (S.tax) ctx.drawImage(S.tax, -tw2 / 2, -th2 / 2, tw2, th2);
        ctx.restore();
      }
    }
  }

  /* ---- 돈비 곰돌이 (일러스트 스프라이트 + 스쿼시·스트레치·기울기·피버 오라·피격 리코일) ---- */
  function cbDrawBear(ctx) {
    if (!(cbArt.spriteOk && cbArt.sprite && cbArt.sprite.naturalWidth > 0)) {
      cbDrawBearFallback(ctx);
      return;
    }
    var x = cb.bearX;
    var groundY = cb.h - 1;
    var squash = Math.max(-0.26, Math.min(0.34, cb.squash));
    var sx = 1 + squash * 0.62;
    var sy = 1 - squash * 0.92;
    var tilt = Math.max(-0.2, Math.min(0.2, cb.bearVx * 0.0011)) + cb.wobble;
    var rec = Math.max(0, cb.recoil);
    var lift = rec > 0 ? Math.sin(rec * Math.PI) * 7 : 0;
    var bob = Math.sin(cb.elapsed * 3.4) * 1.5;
    var W = CB_BEAR_W, H = W * CB_SPRITE_RATIO;

    /* 그림자 */
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x - cb.hitDir * rec * 4, groundY - 4, 32 * (1 + squash * 0.5), 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(150,92,22,.22)';
    ctx.fill();
    ctx.restore();

    /* FEVER 황금 오라 */
    if (cb.fever > 0) {
      var pulse = 0.78 + Math.sin(cb.elapsed * 10) * 0.2;
      var ax = x, ay = groundY - H * 0.52;
      var aura = ctx.createRadialGradient(ax, ay, 10, ax, ay, 88);
      aura.addColorStop(0, 'rgba(255,228,120,' + (0.6 * pulse).toFixed(3) + ')');
      aura.addColorStop(0.5, 'rgba(255,196,70,' + (0.3 * pulse).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(255,196,70,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(ax, ay, 88, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      /* 도는 반짝이 4개 */
      for (var i = 0; i < 4; i++) {
        var a = cb.elapsed * 2.4 + i * Math.PI / 2;
        var ox = x + Math.cos(a) * 40;
        var oy = groundY - H * 0.55 + Math.sin(a) * 22;
        ctx.save();
        ctx.globalAlpha = 0.9;
        cbDrawStarPath(ctx, ox, oy, 5 + Math.sin(cb.elapsed * 8 + i) * 1.5, a);
        ctx.fillStyle = '#fff6c4';
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(x - cb.hitDir * rec * 7, groundY - lift);
    ctx.rotate(tilt);
    ctx.scale(sx, sy);
    ctx.drawImage(cbArt.sprite, -W / 2, -H + bob, W, H);
    ctx.restore();

    /* 잡았을 때 반짝 */
    if (cb.bearMood > 0.12) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, cb.bearMood * 3);
      cbDrawStarPath(ctx, x + 30, groundY - H * 0.86, 5, cb.elapsed * 3);
      ctx.fillStyle = '#fffbe0';
      ctx.fill();
      cbDrawStarPath(ctx, x - 32, groundY - H * 0.66, 4, -cb.elapsed * 2.4);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---- HUD 배지 (콤보·피버) ---- */
  function cbDrawBadges(ctx) {
    var w = cb.w;
    if (cb.combo >= 2) {
      var label = '🔥 ' + cb.combo + '연속';
      var flash = Math.max(0, cb.comboFlash);
      var scale = 1 + flash * 0.35;
      ctx.save();
      ctx.font = '800 12px "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
      var tw = ctx.measureText(label).width;
      var pw = tw + 22, ph = 24;
      ctx.translate(10 + pw / 2, 10 + ph / 2);
      ctx.scale(scale, scale);
      var g = ctx.createLinearGradient(0, -ph / 2, 0, ph / 2);
      g.addColorStop(0, '#ffe58a'); g.addColorStop(1, '#ffb020');
      ctx.shadowColor = 'rgba(150,90,0,.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      cbRoundRect(ctx, -pw / 2, -ph / 2, pw, ph, 12);
      ctx.fillStyle = g; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.4; ctx.strokeStyle = '#c47a08'; ctx.stroke();
      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = flash;
        cbRoundRect(ctx, -pw / 2 - 4, -ph / 2 - 4, pw + 8, ph + 8, 15);
        ctx.strokeStyle = '#fff8d0'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#5b3000';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.8);
      ctx.restore();
    }
    if (cb.fever > 0) {
      var flabel = 'FEVER ×2';
      var fp = 0.85 + Math.sin(cb.elapsed * 11) * 0.12;
      ctx.save();
      ctx.font = '800 12px "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
      var fw = ctx.measureText(flabel).width + 22, fh = 24;
      ctx.translate(w - 10 - fw / 2, 10 + fh / 2);
      ctx.scale(fp, fp);
      var fg = ctx.createLinearGradient(0, -fh / 2, 0, fh / 2);
      fg.addColorStop(0, '#ff8a4a'); fg.addColorStop(1, '#e0322a');
      ctx.shadowColor = 'rgba(180,40,10,.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
      cbRoundRect(ctx, -fw / 2, -fh / 2, fw, fh, 12);
      ctx.fillStyle = fg; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.4; ctx.strokeStyle = '#ffd979'; ctx.stroke();
      ctx.fillStyle = '#fffdf2';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(flabel, 0, 0.8);
      ctx.restore();
    }
  }

  function cbRender() {
    var canvas = $('cbCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    cb.drawn = true;
    var w = cb.w, h = cb.h;
    ctx.save();
    ctx.setTransform(cb.dpr, 0, 0, cb.dpr, 0, 0);
    /* 흔들림 */
    var sx = 0, sy = 0;
    if (cb.shake > 0) {
      var mag = cb.shake * 16;
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
    }
    ctx.translate(sx, sy);

    cbDrawBackground(ctx);
    cbDrawItems(ctx);
    cbDrawBear(ctx);

    /* 파티클 */
    for (var p = 0; p < cb.parts.length; p++) {
      var pt = cb.parts[p];
      var pa = Math.max(0, Math.min(1, pt.life / pt.max));
      ctx.globalAlpha = pa;
      ctx.fillStyle = pt.color;
      if (pt.shape === 'star') {
        cbDrawStarPath(ctx, pt.x, pt.y, pt.r * (0.6 + 0.4 * pa), pt.rot);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    /* 점수 팝업 */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var f = 0; f < cb.floats.length; f++) {
      var fl = cb.floats[f];
      var k = 1 - fl.life / fl.max;
      var alpha = fl.life < 0.3 ? fl.life / 0.3 : 1;
      var pop = 1 + 0.4 * Math.max(0, 1 - k * 7);
      var fsize = fl.big ? 21 : 16;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(fl.x, fl.y);
      ctx.scale(pop, pop);
      ctx.font = '800 ' + fsize + 'px "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
      ctx.lineWidth = fl.big ? 5 : 4;
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineJoin = 'round';
      ctx.strokeText(fl.text, 0, 0);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    cbDrawBadges(ctx);

    /* 피버 테두리 글로우 */
    if (cb.fever > 0) {
      var gl = 0.5 + Math.sin(cb.elapsed * 9) * 0.25;
      ctx.save();
      ctx.shadowColor = 'rgba(255,180,40,' + (0.8 * gl).toFixed(3) + ')';
      ctx.shadowBlur = 18;
      cbRoundRect(ctx, 3, 3, w - 6, h - 6, 14);
      ctx.strokeStyle = 'rgba(255,190,60,' + (0.55 + gl * 0.3).toFixed(3) + ')';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
    /* 피격 붉은 플래시 */
    if (cb.flash > 0) {
      var vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.72);
      vg.addColorStop(0, 'rgba(220,50,50,0)');
      vg.addColorStop(1, 'rgba(220,50,50,' + (cb.flash * 0.72).toFixed(3) + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }
    ctx.restore();
  }

  function cbFrame(ts) {
    if (!cb.playing || cb.paused) return;
    if (!cb.lastT) cb.lastT = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - cb.lastT) / 1000));
    cb.lastT = ts;
    cbUpdate(dt);
    if (!cb.playing) return;
    cbRender();
    cb.raf = requestAnimationFrame(cbFrame);
  }

  function startCb() {
    var canvas = $('cbCanvas');
    if (!canvas) return;
    cbLoadArt();
    cb.playing = true;
    cb.paused = false;
    cb.score = 0; cb.hearts = 3; cb.coins = 0; cb.bills = 0; cb.clovers = 0; cb.bombsHit = 0;
    cb.timeLeft = CB_DURATION; cb.elapsed = 0; cb.fever = 0; cb.shake = 0; cb.flash = 0; cb.bearMood = 0;
    cb.combo = 0; cb.comboFlash = 0; cb.squash = 0; cb.squashV = 0; cb.wobble = 0; cb.wobbleV = 0;
    cb.recoil = 0; cb.hitDir = 1;
    cb.items = []; cb.parts = []; cb.floats = [];
    cb.spawnTimer = 0.45; cb.lastSec = -1; cb.finishedBy = 'time';
    cb.keyLeft = false; cb.keyRight = false; cb.pointerDown = false;
    var best = readStore(BEST_KEYS['coin-bear']);
    cb.best = best && best.score ? best.score : 0;
    $('cbIntro').hidden = true;
    $('cbResult').hidden = true;
    $('cbPlay').hidden = false;
    setText($('cbBestPlay'), String(cb.best));
    cbSyncHud();
    syncAffiliates();
    scrollToPanel('panel-coin-bear');
    cbResize();
    cb.bearX = cb.w / 2;
    cb.targetX = cb.w / 2;
    if (cb.raf) { cancelAnimationFrame(cb.raf); cb.raf = 0; }
    cb.lastT = 0;
    cbRender();
    cb.raf = requestAnimationFrame(cbFrame);
    try { canvas.focus({ preventScroll: true }); } catch (e) { try { canvas.focus(); } catch (e2) { /* ignore */ } }
  }

  function cbPause() {
    if (!cb.playing || cb.paused) return;
    cb.paused = true;
    if (cb.raf) { cancelAnimationFrame(cb.raf); cb.raf = 0; }
    cb.keyLeft = false; cb.keyRight = false; cb.pointerDown = false;
  }

  function cbResume() {
    if (!cb.playing || !cb.paused) return;
    cb.paused = false;
    cb.lastT = 0;
    cb.raf = requestAnimationFrame(cbFrame);
  }

  function finishCb() {
    if (!cb.playing) return;
    cb.playing = false;
    cb.paused = false;
    if (cb.raf) { cancelAnimationFrame(cb.raf); cb.raf = 0; }
    cb.keyLeft = false; cb.keyRight = false; cb.pointerDown = false;
    $('cbPlay').hidden = true;
    $('cbResult').hidden = false;
    var tier = cbTier(cb.score);
    var prev = readStore(BEST_KEYS['coin-bear']);
    var prevScore = prev && prev.score ? prev.score : 0;
    var isNew = cb.score > prevScore;
    if (isNew) writeStore(BEST_KEYS['coin-bear'], { score: cb.score, coins: cb.coins, bills: cb.bills, clovers: cb.clovers });
    var bestScore = Math.max(prevScore, cb.score);
    setText($('cbEmoji'), tier.emoji);
    setText($('cbName'), tier.name);
    setText($('cbResultScore'), cb.score + '점 · ' + (cb.finishedBy === 'hearts' ? '하트 소진' : CB_DURATION + '초 완주'));
    setText($('cbSummary'), tier.summary);
    setText($('cbDesc'), tier.desc);
    setText($('cbStatMoney'), (cb.coins + cb.bills) + '개');
    setText($('cbStatClover'), String(cb.clovers));
    setText($('cbStatBest'), bestScore + '점');
    $('cbNewBest').hidden = !isNew;
    renderRecordBoard();
    syncAffiliates();
    scrollToPanel('panel-coin-bear');
  }

  function buildCbShareText() {
    var tier = cbTier(cb.score);
    return [
      '🐻 돈줍는 곰돌이 45초 도전 — ' + cb.score + '점 · ' + tier.emoji + ' ' + tier.name,
      '금화 ' + cb.coins + '개 · 지폐 ' + cb.bills + '장 · 클로버 ' + cb.clovers + '개 · 하트 ' + Math.max(0, cb.hearts) + '개 남음',
      '👉 나도 도전하기: ' + QUIZ_URL + '#coin-bear',
      PROMO_LINE
    ].join('\n');
  }


  /* ---------------- 탭 12: 🔍 곰돌이 틀린그림 찾기 — 1~10단계 스테이지 (1~3단계 플레이) ---------------- */
  var SC_STAGE_KEY = 'quiz:spot-cafe:stages';
  var SC_STAGES = [
    {
      id: 1, name: '곰돌이 카페', title: '곰돌이 카페의 아침', badge: '🔍 곰돌이 카페',
      diff: '쉬움', time: 90,
      imgA: 'assets/spot-cafe-a.jpg', imgB: 'assets/spot-cafe-b.jpg',
      altA: '곰돌이 카페 원본 그림 — 곰돌이 바리스타가 커피를 내리는 따뜻한 카페 안',
      altB: '곰돌이 카페 바뀐 그림 — 원본과 다른 5곳이 숨어 있어요',
      spots: [
        { x: 0.148, y: 0.172, r: 0.090, name: '벽시계' },
        { x: 0.435, y: 0.515, r: 0.090, name: '곰돌이 목도리' },
        { x: 0.750, y: 0.520, r: 0.080, name: '화분 꽃' },
        { x: 0.328, y: 0.813, r: 0.062, name: '쿠키 항아리' },
        { x: 0.610, y: 0.758, r: 0.060, name: '머그컵' }
      ],
      tiers: {
        fast: { emoji: '🏆', name: '번개 카페 탐정', summary: '5곳을 25초 안에 모두 찾았어요!', desc: '벽시계·목도리·꽃·쿠키·머그컵의 차이를 순식간에 잡아낸 눈썰미예요.' },
        mid: { emoji: '🥇', name: '곰돌이 카페 탐정', summary: '5곳을 모두 찾아냈어요!', desc: '차분히 비교하는 관찰력이 좋아요. 확대 보기와 힌트를 쓰면 더 빨라질 수 있어요.' },
        slow: { emoji: '😻', name: '카페 단골 탐정', summary: '5곳을 모두 찾아냈어요!', desc: '끝까지 집중해 5곳을 다 찾았어요. 다음엔 힌트 없이 도전해 보세요.' },
        fail: { emoji: '🐻', name: '아쉬운 한 끗', summary: '{n}곳을 찾았어요. {m}곳이 더 아쉬워요!', desc: '확대 보기(1.5x·2x)와 힌트를 활용해 다시 도전해 보세요. 벽시계·목도리·꽃·쿠키 항아리·머그컵을 유심히 비교해 보세요.' }
      }
    },
    {
      id: 2, name: '곰돌이 빵집', title: '곰돌이 빵집의 아침', badge: '🔍 곰돌이 빵집',
      diff: '보통', time: 85,
      imgA: 'assets/spot-bakery-a.jpg', imgB: 'assets/spot-bakery-b.jpg',
      altA: '곰돌이 빵집 원본 그림 — 곰돌이 제빵사가 갓 구운 빵을 오븐에서 꺼내는 따뜻한 빵집 안',
      altB: '곰돌이 빵집 바뀐 그림 — 원본과 다른 5곳이 숨어 있어요',
      spots: [
        { x: 0.186, y: 0.229, r: 0.070, name: '벽시계' },
        { x: 0.103, y: 0.642, r: 0.072, name: '주전자' },
        { x: 0.936, y: 0.486, r: 0.100, name: '창가 선인장' },
        { x: 0.758, y: 0.758, r: 0.058, name: '도넛' },
        { x: 0.884, y: 0.777, r: 0.070, name: '칠판 그림' }
      ],
      tiers: {
        fast: { emoji: '🏆', name: '번개 빵집 탐정', summary: '5곳을 24초 안에 모두 찾았어요!', desc: '벽시계·주전자·선인장·도넛·칠판 그림의 차이를 순식간에 잡아낸 눈썰미예요.' },
        mid: { emoji: '🥇', name: '곰돌이 빵집 탐정', summary: '5곳을 모두 찾아냈어요!', desc: '차분히 비교하는 관찰력이 좋아요. 확대 보기와 힌트를 쓰면 더 빨라질 수 있어요.' },
        slow: { emoji: '🥐', name: '빵집 단골 탐정', summary: '5곳을 모두 찾아냈어요!', desc: '끝까지 집중해 5곳을 다 찾았어요. 다음엔 힌트 없이 도전해 보세요.' },
        fail: { emoji: '🐻', name: '아쉬운 한 끗', summary: '{n}곳을 찾았어요. {m}곳이 더 아쉬워요!', desc: '확대 보기(1.5x·2x)와 힌트를 활용해 다시 도전해 보세요. 벽시계·주전자·창가 화분·진열장 도넛·칠판 그림을 유심히 비교해 보세요.' }
      }
    },
    {
      id: 3, name: '곰돌이 야시장', title: '곰돌이 야시장의 밤', badge: '🔍 곰돌이 야시장',
      diff: '어려움', time: 80,
      imgA: 'assets/spot-market-a.jpg', imgB: 'assets/spot-market-b.jpg',
      altA: '곰돌이 야시장 원본 그림 — 등불이 환한 밤 시장에서 곰돌이 상인이 꼬치를 굽는 풍경',
      altB: '곰돌이 야시장 바뀐 그림 — 원본과 다른 6곳이 숨어 있어요',
      spots: [
        { x: 0.625, y: 0.088, r: 0.082, name: '달' },
        { x: 0.795, y: 0.533, r: 0.078, name: '상인 머리띠' },
        { x: 0.494, y: 0.572, r: 0.060, name: '탕후루' },
        { x: 0.217, y: 0.812, r: 0.100, name: '고양이' },
        { x: 0.352, y: 0.922, r: 0.065, name: '바닥 등불' },
        { x: 0.939, y: 0.781, r: 0.062, name: '야채 상자' }
      ],
      tiers: {
        fast: { emoji: '🏆', name: '번개 야시장 탐정', summary: '6곳을 22초 안에 모두 찾았어요!', desc: '달·머리띠·탕후루·고양이·등불·채소 상자의 차이를 순식간에 잡아낸 눈썰미예요.' },
        mid: { emoji: '🥇', name: '곰돌이 야시장 탐정', summary: '6곳을 모두 찾아냈어요!', desc: '차분히 비교하는 관찰력이 좋아요. 확대 보기와 힌트를 쓰면 더 빨라질 수 있어요.' },
        slow: { emoji: '🏮', name: '야시장 단골 탐정', summary: '6곳을 모두 찾아냈어요!', desc: '끝까지 집중해 6곳을 다 찾았어요. 다음엔 힌트 없이 도전해 보세요.' },
        fail: { emoji: '🐻', name: '아쉬운 한 끗', summary: '{n}곳을 찾았어요. {m}곳이 더 아쉬워요!', desc: '확대 보기(1.5x·2x)와 힌트를 활용해 다시 도전해 보세요. 달·머리띠·탕후루·고양이·바닥 등불·야채 상자를 유심히 비교해 보세요.' }
      }
    }
  ];
  var SC_TIP_DEFAULT = '달라진 곳을 찾아 어느 그림이든 누르세요! · 오답은 하트 −1·시간 −3초';
  var sc = {
    stage: 0, spots: [], totalMs: 90000,
    playing: false, paused: false, zoom: 1,
    found: [], foundAt: [],
    foundCount: 0, hearts: 5, score: 0, combo: 0, maxCombo: 0,
    timeLeft: 90, elapsedMs: 0, hintsLeft: 2, hintsUsed: 0,
    hintIdx: -1, hintUntil: 0, lastTs: 0, raf: 0, lastSecShown: -1,
    parts: [], floats: [], bursts: [], sound: false, audio: null
  };

  function scStageCount() { return SC_STAGES.length; }

  function scProgress() {
    var p = readStore(SC_STAGE_KEY);
    if (!p || typeof p !== 'object') {
      p = { max: 0, best: {} };
      var legacy = readStore(BEST_KEYS['spot-cafe']);
      if (legacy && legacy.cleared && legacy.timeMs) {
        p.max = 1;
        p.best['1'] = { score: legacy.score || 0, timeMs: legacy.timeMs, found: legacy.found || 5 };
      }
    }
    if (!p.best || typeof p.best !== 'object') p.best = {};
    if (typeof p.max !== 'number') p.max = 0;
    if (p.max > SC_STAGES.length) p.max = SC_STAGES.length;
    return p;
  }

  function scStageUnlocked(i) {
    if (i < 0 || i >= SC_STAGES.length) return false;
    if (i === 0) return true;
    return scProgress().max >= i;
  }

  function scRenderStageMap() {
    var host = $('scStageMap');
    if (!host) return;
    var p = scProgress();
    var n = scStageCount();
    var nextIdx = p.max < n ? p.max : -1;
    host.innerHTML = '';
    for (var k = 1; k <= 10; k++) {
      if (k === n + 1) {
        var sep = document.createElement('div');
        sep.className = 'stg-sep';
        sep.textContent = (n + 1) + '~10단계 · 준비 중 · 순차 오픈';
        host.appendChild(sep);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stg-card';
      btn.setAttribute('data-sc-stage', String(k - 1));
      var st = SC_STAGES[k - 1];
      var num = document.createElement('span');
      num.className = 'stg-num';
      var info = document.createElement('span');
      info.className = 'stg-info';
      var nm = document.createElement('strong');
      nm.className = 'stg-name';
      var meta = document.createElement('span');
      meta.className = 'stg-meta';
      var state = document.createElement('span');
      state.className = 'stg-state';
      if (st) {
        var unlocked = scStageUnlocked(k - 1);
        var best = p.best[String(k)];
        var cleared = !!(best && p.max >= k);
        num.textContent = String(k);
        nm.textContent = st.name;
        meta.textContent = st.spots.length + '곳 · ' + st.time + '초 · ' + st.diff;
        if (cleared) {
          btn.className += ' is-open is-clear';
          state.textContent = '🏆 ' + (best.timeMs / 1000).toFixed(1) + '초';
        } else if (unlocked) {
          btn.className += ' is-open' + (k - 1 === nextIdx ? ' is-next' : '');
          state.textContent = '도전 →';
        } else {
          btn.className += ' is-locked';
          state.textContent = '🔒';
          meta.textContent = '이전 단계 클리어 후';
        }
      } else {
        btn.className += ' is-locked';
        num.textContent = String(k);
        nm.textContent = '준비 중';
        meta.textContent = '다음 업데이트';
        state.textContent = '🔒';
      }
      info.appendChild(nm); info.appendChild(meta); info.appendChild(state);
      btn.appendChild(num); btn.appendChild(info);
      host.appendChild(btn);
    }
  }

  function scUpdateHero() {
    var p = scProgress();
    var idx = p.max < scStageCount() ? p.max : scStageCount() - 1;
    var st = SC_STAGES[idx] || SC_STAGES[0];
    var img = $('scHeroImg');
    if (img) { img.src = st.imgB; }
    setText($('scHeroLine'), st.title);
    setText($('scHeroTag'), '틀린그림 찾기 · 1~10단계');
  }

  function scBackToMap() {
    if (sc.playing) scPause();
    sc.playing = false; sc.paused = false;
    if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
    $('scPlay').hidden = true;
    $('scResult').hidden = true;
    $('scIntro').hidden = false;
    scRenderStageMap();
    scUpdateHero();
    scrollToPanel('panel-spot-cafe');
  }

  function scEnsureAudio() {
    if (sc.audio) {
      try { if (sc.audio.state === 'suspended') sc.audio.resume(); } catch (e) { /* ignore */ }
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { sc.audio = new AC(); } catch (e) { sc.audio = null; }
  }

  function scTone(freq, dur, type, vol, delay) {
    if (!sc.sound || !sc.audio) return;
    try {
      var t0 = sc.audio.currentTime + (delay || 0);
      var osc = sc.audio.createOscillator();
      var g = sc.audio.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(sc.audio.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  function scBeep(kind, n) {
    if (kind === 'ok') {
      var base = 620 + Math.min(4, n || 0) * 60;
      scTone(base, 0.11, 'triangle', 0.09, 0);
      scTone(base * 1.5, 0.16, 'triangle', 0.08, 0.08);
    } else if (kind === 'wrong') {
      scTone(180, 0.18, 'sawtooth', 0.06, 0);
      scTone(130, 0.2, 'sawtooth', 0.05, 0.09);
    } else if (kind === 'hint') {
      scTone(980, 0.12, 'sine', 0.07, 0);
      scTone(1320, 0.16, 'sine', 0.06, 0.1);
    } else if (kind === 'clear') {
      [523, 659, 784, 1047].forEach(function (f, i) { scTone(f, 0.2, 'triangle', 0.09, i * 0.09); });
    }
  }

  function scSoundToggle() {
    sc.sound = !sc.sound;
    if (sc.sound) { scEnsureAudio(); scTone(880, 0.1, 'sine', 0.07, 0); }
    var btn = $('scSound');
    if (btn) {
      btn.setAttribute('aria-pressed', sc.sound ? 'true' : 'false');
      btn.textContent = sc.sound ? '🔊 소리' : '🔇 소리';
    }
  }

  function scSetTip(text) { setText($('scTip'), text); }

  function scResize() {
    ['scFxA', 'scFxB'].forEach(function (id) {
      var c = $(id);
      if (!c) return;
      var inner = c.parentNode;
      var w = inner ? inner.clientWidth : 0;
      if (!w) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var px = Math.round(w * dpr);
      if (c.width !== px || c.height !== px) { c.width = px; c.height = px; }
    });
    scDrawAll(performance.now());
  }

  function scDrawAll(now) {
    if (!sc.playing) return;
    scDrawCanvas($('scFxA'), now);
    scDrawCanvas($('scFxB'), now);
  }

  function scDrawCanvas(canvas, now) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = canvas.width;
    var H = canvas.height;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    var i;
    var spots = sc.spots;
    /* 힌트 펄스 링 */
    if (sc.hintIdx >= 0 && now < sc.hintUntil && !sc.found[sc.hintIdx]) {
      var hs = spots[sc.hintIdx];
      var pulse = 1.12 + 0.1 * Math.sin(now / 95);
      var hx = hs.x * W, hy = hs.y * H, hr = hs.r * W * pulse;
      ctx.save();
      ctx.lineWidth = Math.max(2, W * 0.012);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.setLineDash([W * 0.022, W * 0.016]);
      ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = Math.max(2, W * 0.006);
      ctx.strokeStyle = 'rgba(245,158,11,.95)';
      ctx.beginPath(); ctx.arc(hx, hy, hr + W * 0.014, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    /* 찾은 곳 마커 */
    for (i = 0; i < spots.length; i++) {
      if (!sc.found[i]) continue;
      var sp = spots[i];
      var cx = sp.x * W, cy = sp.y * H, r = sp.r * W;
      var age = now - sc.foundAt[i];
      var k = age < 380 ? age / 380 : 1;
      var pop = age < 380 ? 1 + 0.28 * Math.sin(Math.PI * k) : 1;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r * pop, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 196, 60, 0.20)';
      ctx.fill();
      ctx.lineWidth = Math.max(2, W * 0.009);
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.86 * pop, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.5, W * 0.0045);
      ctx.strokeStyle = '#10b981';
      ctx.stroke();
      var br = Math.max(8, r * 0.4 * pop);
      ctx.beginPath(); ctx.arc(cx, cy, br, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, W * 0.005);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - br * 0.42, cy + br * 0.02);
      ctx.lineTo(cx - br * 0.1, cy + br * 0.34);
      ctx.lineTo(cx + br * 0.46, cy - br * 0.3);
      ctx.lineWidth = Math.max(2, br * 0.28);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }
    /* 퍼짐 링 버스트 */
    for (i = 0; i < sc.bursts.length; i++) {
      var b = sc.bursts[i];
      var bt = (now - b.t0) / b.dur;
      if (bt < 0 || bt > 1) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x * W, b.y * H, b.r * W * (0.5 + bt * 1.1), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 201, 60, ' + (0.85 * (1 - bt)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, W * 0.014 * (1 - bt));
      ctx.stroke();
      ctx.restore();
    }
    /* 반짝임 파티클 */
    for (i = 0; i < sc.parts.length; i++) {
      var p = sc.parts[i];
      var life = p.life / p.max;
      if (life <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, life * 1.3));
      ctx.fillStyle = p.color;
      var pxp = p.x * W, pyp = p.y * H, pr = p.size * W * (0.4 + life * 0.6);
      ctx.beginPath();
      if (p.star) {
        for (var q = 0; q < 8; q++) {
          var an = q * Math.PI / 4;
          var rr = (q % 2 ? pr * 0.38 : pr * 1.25);
          if (q === 0) ctx.moveTo(pxp + Math.cos(an) * rr, pyp + Math.sin(an) * rr);
          else ctx.lineTo(pxp + Math.cos(an) * rr, pyp + Math.sin(an) * rr);
        }
        ctx.closePath();
      } else {
        ctx.arc(pxp, pyp, pr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
    /* 점수 팝업 (+100, ✕) */
    for (i = 0; i < sc.floats.length; i++) {
      var f = sc.floats[i];
      var ft = (now - f.t0) / f.dur;
      if (ft < 0 || ft > 1) continue;
      var alpha = ft < 0.75 ? 1 : 1 - (ft - 0.75) / 0.25;
      var fy = (f.y - 0.075 * ft) * H;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var fs = Math.round(W * (f.big ? 0.072 : 0.05) * (ft < 0.15 ? 0.7 + ft * 2 : 1));
      ctx.font = '900 ' + fs + 'px "Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
      ctx.lineWidth = Math.max(3, W * 0.014);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.strokeText(f.text, f.x * W, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * W, fy);
      ctx.restore();
    }
  }

  function scFloat(x, y, text, color, big) {
    sc.floats.push({
      x: Math.max(0.16, Math.min(0.84, x)),
      y: Math.max(0.12, Math.min(0.87, y)),
      text: text, color: color, big: !!big,
      t0: performance.now(), dur: 900
    });
    if (sc.floats.length > 14) sc.floats.shift();
  }

  function scBurst(x, y) {
    sc.bursts.push({ x: x, y: y, r: 0.12, t0: performance.now(), dur: 520 });
  }

  function scSpark(x, y, n) {
    var cols = ['#ffc93c', '#ffd977', '#ff8f6b', '#5fd39b', '#8fc0ff', '#ffffff'];
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      var spd = 0.1 + Math.random() * 0.22;
      var life = 0.55 + Math.random() * 0.45;
      sc.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.06,
        life: life, max: life,
        size: 0.006 + Math.random() * 0.008,
        color: cols[i % cols.length], star: i % 4 === 0
      });
    }
    if (sc.parts.length > 180) sc.parts.splice(0, sc.parts.length - 180);
  }

  function scAnimFrames(cls, ms) {
    ['scFrameA', 'scFrameB'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(function () { el.classList.remove(cls); }, ms);
    });
  }
  function scShakeFrames() { scAnimFrames('is-shake', 420); }
  function scPopFrames() { scAnimFrames('is-pop', 460); }

  function scSyncHud() {
    var total = sc.spots.length;
    setText($('scStep'), '찾음 ' + sc.foundCount + ' / ' + total);
    setText($('scFound'), sc.foundCount + '/' + total);
    var h = '';
    for (var i = 0; i < 5; i++) h += i < sc.hearts ? '❤' : '🤍';
    var he = $('scHearts');
    if (he) {
      he.textContent = h;
      he.setAttribute('aria-label', '남은 하트 ' + Math.max(0, sc.hearts) + '개');
    }
    setText($('scScore'), String(sc.score));
    setText($('scHintN'), String(sc.hintsLeft));
    var hb = $('scHint');
    if (hb) hb.disabled = sc.hintsLeft <= 0 || !sc.playing;
    scUpdateClock();
  }

  function scUpdateClock() {
    var sec = Math.max(0, Math.ceil(sc.timeLeft));
    setText($('scTime'), '⏱ ' + sec + '초');
    var bar = $('scTimeBar');
    if (bar) bar.style.width = Math.max(0, Math.min(100, (sc.timeLeft / (sc.totalMs / 1000)) * 100)).toFixed(2) + '%';
    var pr = $('scProgress');
    if (pr) pr.setAttribute('aria-valuenow', String(sec));
  }

  function scSetZoom(z, silent) {
    sc.zoom = z;
    ['scZoom1', 'scZoom15', 'scZoom2'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      var on = Number(b.getAttribute('data-sc-zoom')) === z;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    ['scFrameA', 'scFrameB'].forEach(function (id) {
      var fr = $(id);
      if (fr) fr.classList.toggle('is-zoomed', z > 1);
    });
    ['scInnerA', 'scInnerB'].forEach(function (id) {
      var inner = $(id);
      if (inner) inner.style.width = (z * 100) + '%';
    });
    if (!silent) {
      ['scFrameA', 'scFrameB'].forEach(function (id) {
        var fr = $(id);
        var pan = fr ? fr.querySelector('.sc-pan') : null;
        if (pan && z > 1) {
          pan.scrollLeft = (pan.scrollWidth - pan.clientWidth) / 2;
          pan.scrollTop = (pan.scrollHeight - pan.clientHeight) / 2;
        } else if (pan) {
          pan.scrollLeft = 0; pan.scrollTop = 0;
        }
      });
    }
    scResize();
  }

  function scStart(idx) {
    var i = Number(idx);
    if (isNaN(i) || i < 0 || i >= SC_STAGES.length) i = 0;
    if (!scStageUnlocked(i)) {
      showToast('이전 단계를 먼저 클리어하면 열려요!');
      return;
    }
    scEnsureAudio();
    if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
    var st = SC_STAGES[i];
    sc.stage = i;
    sc.spots = st.spots;
    sc.totalMs = st.time * 1000;
    sc.playing = true;
    sc.paused = false;
    sc.found = []; sc.foundAt = [];
    for (var k = 0; k < sc.spots.length; k++) { sc.found.push(false); sc.foundAt.push(0); }
    sc.foundCount = 0; sc.hearts = 5; sc.score = 0; sc.combo = 0; sc.maxCombo = 0;
    sc.timeLeft = st.time; sc.elapsedMs = 0;
    sc.hintsLeft = 2; sc.hintsUsed = 0; sc.hintIdx = -1; sc.hintUntil = 0;
    sc.parts = []; sc.floats = []; sc.bursts = [];
    sc.lastTs = 0; sc.lastSecShown = -1;
    var imgA = $('scImgA'), imgB = $('scImgB');
    if (imgA) { imgA.src = st.imgA; imgA.alt = st.altA; }
    if (imgB) { imgB.src = st.imgB; imgB.alt = st.altB; }
    setText($('scPlayBadge'), st.badge);
    var pr = $('scProgress');
    if (pr) {
      pr.setAttribute('aria-valuemax', String(st.time));
      pr.setAttribute('aria-valuenow', String(st.time));
    }
    $('scIntro').hidden = true;
    $('scResult').hidden = true;
    $('scPlay').hidden = false;
    scSetTip(SC_TIP_DEFAULT);
    scSetZoom(1, true);
    scSyncHud();
    syncAffiliates();
    scrollToPanel('panel-spot-cafe');
    scResize();
    sc.raf = requestAnimationFrame(scFrame);
  }

  function scPause() {
    if (!sc.playing || sc.paused) return;
    sc.paused = true;
    if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
  }

  function scResume() {
    if (!sc.playing || !sc.paused) return;
    sc.paused = false;
    sc.lastTs = 0;
    sc.raf = requestAnimationFrame(scFrame);
  }

  function scFrame(ts) {
    if (!sc.playing || sc.paused) { sc.raf = 0; return; }
    if (!sc.lastTs) sc.lastTs = ts;
    var dt = Math.min(0.1, (ts - sc.lastTs) / 1000);
    if (dt < 0) dt = 0;
    sc.lastTs = ts;
    sc.elapsedMs += dt * 1000;
    sc.timeLeft -= dt;
    if (sc.timeLeft <= 0) {
      sc.timeLeft = 0;
      scUpdateClock();
      scFinish('time');
      return;
    }
    var now = performance.now();
    var i;
    for (i = sc.parts.length - 1; i >= 0; i--) {
      var p = sc.parts[i];
      p.life -= dt;
      if (p.life <= 0) { sc.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.55 * dt;
      p.vx *= Math.max(0, 1 - 1.2 * dt);
    }
    for (i = sc.bursts.length - 1; i >= 0; i--) {
      if (now - sc.bursts[i].t0 > sc.bursts[i].dur) sc.bursts.splice(i, 1);
    }
    for (i = sc.floats.length - 1; i >= 0; i--) {
      if (now - sc.floats[i].t0 > sc.floats[i].dur) sc.floats.splice(i, 1);
    }
    if (sc.hintIdx >= 0 && now >= sc.hintUntil) sc.hintIdx = -1;
    scDrawAll(now);
    var sec = Math.ceil(sc.timeLeft);
    if (sec !== sc.lastSecShown) {
      sc.lastSecShown = sec;
      scUpdateClock();
    }
    sc.raf = requestAnimationFrame(scFrame);
  }

  function scTap(nx, ny) {
    if (!sc.playing || sc.paused) return;
    var i, hit = -1;
    var spots = sc.spots;
    for (i = 0; i < spots.length; i++) {
      if (sc.found[i]) continue;
      var s = spots[i];
      var dx = nx - s.x, dy = ny - s.y;
      if (dx * dx + dy * dy <= s.r * s.r) { hit = i; break; }
    }
    if (hit >= 0) { scCorrect(hit); return; }
    for (i = 0; i < spots.length; i++) {
      if (!sc.found[i]) continue;
      var s2 = spots[i];
      var dx2 = nx - s2.x, dy2 = ny - s2.y;
      if (dx2 * dx2 + dy2 * dy2 <= s2.r * s2.r) return;
    }
    scWrong(nx, ny);
  }

  function scBindTap(inner) {
    if (!inner) return;
    var downX = 0, downY = 0, downOk = false;
    inner.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      downX = e.clientX; downY = e.clientY; downOk = true;
    });
    inner.addEventListener('pointerup', function (e) {
      if (!downOk) return;
      downOk = false;
      if (Math.abs(e.clientX - downX) > 10 || Math.abs(e.clientY - downY) > 10) return;
      var r = inner.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var nx = (e.clientX - r.left) / r.width;
      var ny = (e.clientY - r.top) / r.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
      scTap(nx, ny);
    });
    inner.addEventListener('pointercancel', function () { downOk = false; });
  }

  function scCorrect(i) {
    var now = performance.now();
    sc.found[i] = true;
    sc.foundAt[i] = now;
    sc.foundCount++;
    sc.combo++;
    if (sc.combo > sc.maxCombo) sc.maxCombo = sc.combo;
    var bonus = sc.combo > 1 ? (sc.combo - 1) * 20 : 0;
    var gain = 100 + bonus;
    sc.score += gain;
    var sp = sc.spots[i];
    scFloat(sp.x, sp.y - 0.02, '+' + gain, '#d97706', true);
    if (sc.combo > 1) scFloat(sp.x, sp.y + 0.085, '🔥 ' + sc.combo + '콤보 +' + bonus, '#e11d48', false);
    scBurst(sp.x, sp.y);
    scSpark(sp.x, sp.y, sc.combo > 1 ? 22 : 16);
    scPopFrames();
    scBeep('ok', sc.combo);
    scSetTip(SC_TIP_DEFAULT);
    scSyncHud();
    if (sc.foundCount >= sc.spots.length) scFinish('clear');
  }

  function scWrong(nx, ny) {
    sc.hearts--;
    sc.combo = 0;
    sc.timeLeft = Math.max(0, sc.timeLeft - 3);
    scFloat(nx, ny, '✕', '#ef4444', true);
    scFloat(nx, ny + 0.085, '하트 −1 · 시간 −3초', '#dc2626', false);
    scShakeFrames();
    scBeep('wrong');
    scSyncHud();
    if (sc.hearts <= 0) { scFinish('hearts'); return; }
    if (sc.timeLeft <= 0) { scFinish('time'); }
  }

  function scHint() {
    if (!sc.playing || sc.paused || sc.hintsLeft <= 0) return;
    var idx = -1;
    for (var i = 0; i < sc.spots.length; i++) {
      if (!sc.found[i]) { idx = i; break; }
    }
    if (idx < 0) return;
    sc.hintsLeft--;
    sc.hintsUsed++;
    sc.hintIdx = idx;
    sc.hintUntil = performance.now() + 3000;
    scBeep('hint');
    scSyncHud();
    scSetTip('💡 반짝이는 펄스 링이 가리키는 곳을 찾아 누르세요! (3초)');
  }

  function scTier(cleared, timeMs, foundCount) {
    var st = SC_STAGES[sc.stage] || SC_STAGES[0];
    var total = st.spots.length;
    var T = st.time * 1000;
    var tr = st.tiers;
    if (cleared) {
      if (timeMs <= T * 25 / 90) return tr.fast;
      if (timeMs <= T * 50 / 90) return tr.mid;
      return tr.slow;
    }
    return {
      emoji: tr.fail.emoji, name: tr.fail.name,
      summary: tr.fail.summary.replace('{n}', String(foundCount)).replace('{m}', String(total - foundCount)),
      desc: tr.fail.desc
    };
  }

  function scUpdateNextBtn() {
    var btn = $('scNext');
    if (!btn) return;
    var nextIdx = sc.stage + 1;
    if (nextIdx < SC_STAGES.length && scStageUnlocked(nextIdx)) {
      btn.hidden = false;
      btn.textContent = '➡️ 다음 단계 · ' + (nextIdx + 1) + '단계 ' + SC_STAGES[nextIdx].name;
    } else {
      btn.hidden = true;
    }
  }

  function scFinish(reason) {
    if (!sc.playing) return;
    sc.playing = false;
    sc.paused = false;
    if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
    var st = SC_STAGES[sc.stage];
    var total = st.spots.length;
    var cleared = reason === 'clear';
    var timeBonus = 0, hintBonus = 0;
    if (cleared) {
      timeBonus = Math.round(Math.max(0, sc.timeLeft)) * 10;
      hintBonus = sc.hintsLeft * 30;
      sc.score += timeBonus + hintBonus;
      scBeep('clear');
    }
    if (cleared) sc.elapsedMs = Math.max(500, sc.totalMs - sc.timeLeft * 1000);
    var timeMs = Math.max(0, sc.elapsedMs);
    var timeText = (timeMs / 1000).toFixed(1) + '초';
    var tier = scTier(cleared, timeMs, sc.foundCount);
    var num = sc.stage + 1;
    var p = scProgress();
    var prevBest = p.best[String(num)];
    var isNew = false;
    if (cleared) {
      var rec = { score: sc.score, timeMs: Math.round(timeMs), found: sc.foundCount };
      if (!prevBest || rec.score > (prevBest.score || 0)) {
        p.best[String(num)] = rec;
        isNew = true;
      }
      if (p.max < num) p.max = num;
      writeStore(SC_STAGE_KEY, p);
      var top = p.best[String(p.max)] || rec;
      writeStore(BEST_KEYS['spot-cafe'], { cleared: true, stage: p.max, score: top.score, timeMs: top.timeMs, found: top.found });
    }
    var best = p.best[String(num)];
    var bestText = best && best.timeMs ? total + '/' + total + ' · ' + (best.timeMs / 1000).toFixed(1) + '초' : '—';
    $('scPlay').hidden = true;
    $('scResult').hidden = false;
    setText($('scResultKicker'), '🔍 ' + st.name + ' 틀린그림 찾기 결과');
    setText($('scEmoji'), tier.emoji);
    setText($('scName'), tier.name);
    var reasonText = reason === 'hearts' ? '하트 소진' : '시간 초과';
    var scoreLine = sc.foundCount + '/' + total + ' · ' + (cleared ? timeText : reasonText) + ' · ' + sc.score + '점';
    setText($('scResultScore'), scoreLine);
    setText($('scSummary'), tier.summary);
    setText($('scDesc'), tier.desc + (cleared ? ' (시간 보너스 +' + timeBonus + '점 · 힌트 보너스 +' + hintBonus + '점)' : ''));
    setText($('scStatFound'), sc.foundCount + '/' + total);
    setText($('scStatTime'), cleared ? timeText : reasonText);
    setText($('scStatBest'), bestText);
    $('scNewBest').hidden = !isNew;
    scUpdateNextBtn();
    renderRecordBoard();
    scRenderStageMap();
    scUpdateHero();
    syncAffiliates();
    scrollToPanel('panel-spot-cafe');
  }

  function buildScShareText() {
    var st = SC_STAGES[sc.stage] || SC_STAGES[0];
    var total = st.spots.length;
    var cleared = sc.foundCount >= total;
    var timeMs = Math.max(0, sc.elapsedMs);
    var tier = scTier(cleared, timeMs, sc.foundCount);
    return [
      '🔍 ' + st.name + ' 틀린그림 찾기 (' + (sc.stage + 1) + '단계) — ' + sc.foundCount + '/' + total + ' · ' + (timeMs / 1000).toFixed(1) + '초 · ' + sc.score + '점 · ' + tier.emoji + ' ' + tier.name,
      tier.summary,
      '👉 나도 도전하기: 돈줍는날 · https://todayevent.github.io/quiz/#spot-cafe',
      PROMO_LINE
    ].join('\n');
  }


  /* ---------------- 탭 13: 🔐 곰돌이 방탈출 — 1~10단계 스테이지 (오늘 1~3단계 플레이) ---------------- */
  var EB_STAGE_KEY = 'quiz:escape-bear:stages';
  var EB_STAGES = [
    {
      id: 1, name: '다락방 비밀 금고', badge: '🔐 1단계 다락방', diff: '쉬움~보통', clueN: 4,
      img: 'assets/escape-attic.jpg',
      alt: '곰돌이 다락방 — 벽시계, 가족 액자, 창가 화분, 동화책, 비밀 금고가 있어요',
      code: '7453',
      lockName: '🔐 비밀 금고',
      slots: ['①', '②', '③', '④'],
      vaultTip: '방 안에서 가장 높은 곳에 있는 것부터 차례대로 4자리를 입력하세요',
      defaultTip: '다락방 곳곳을 눌러 숨은 단서를 찾아보세요! · 금고를 누르면 비밀번호를 입력할 수 있어요',
      readyTip: '단서 4개를 모두 모았어요! 이제 비밀 금고를 눌러 4자리를 입력하세요 🔐',
      tray: [
        { id: 'c_clock', ico: '🕰️', label: '벽시계', foundText: '7' },
        { id: 'c_frame', ico: '🐻', label: '액자', foundText: '4' },
        { id: 'c_flower', ico: '🌸', label: '화분', foundText: '5' },
        { id: 'c_books', ico: '📚', label: '동화책', foundText: '3' }
      ],
      spots: [
        { id: 'clock', kind: 'clue', ico: '🕰️', label: '벽시계', title: '벽시계', sub: '🔍 멈춘 벽시계를 확대해 살펴봤어요',
          count: '7시', line: '시침은 7, 분침은 12를 가리켜요. 7시에 멈춘 벽시계!', digit: '7', digitLabel: '찾은 숫자', gives: 'c_clock',
          hint: '다락방에서 가장 높은 곳, 멈춰 버린 시계를 살펴보세요.',
          x: 0.168, y: 0.293, r: 0.120, zoom: { zone: 0.46, zx: 0.168, zy: 0.293 } },
        { id: 'frame', kind: 'clue', ico: '🐻', label: '곰돌이 가족 액자', title: '곰돌이 가족 액자', sub: '🔍 액자 속 가족을 세고, 액자 뒤도 확인했어요',
          count: '가족 4명', line: '액자 속 곰돌이 가족은 큰 곰 2 + 작은 곰 2, 모두 4명!', digit: '4', digitLabel: '찾은 숫자', gives: 'c_frame',
          note: '📝 액자 뒤에서 쪽지를 발견했어요!\n「금고의 네 자리는 방 안에서 가장 높은 곳에 있는 것부터 차례대로!」',
          hint: '액자 속 가족을 세어 보고, 액자 뒤도 살펴보세요.',
          x: 0.400, y: 0.425, r: 0.130, zoom: { zone: 0.50, zx: 0.400, zy: 0.425 } },
        { id: 'flower', kind: 'clue', ico: '🌸', label: '창가 화분', title: '창가 화분', sub: '🔍 창가 화분의 꽃을 세어 봤어요',
          count: '꽃 5송이', line: '활짝 핀 분홍 꽃은 5송이! (봉오리 2개는 아직)', digit: '5', digitLabel: '찾은 숫자', gives: 'c_flower',
          hint: '창가 화분에서 활짝 핀 꽃만 세어 보세요.',
          x: 0.752, y: 0.514, r: 0.095, zoom: { zone: 0.44, zx: 0.752, zy: 0.475 } },
        { id: 'books', kind: 'clue', ico: '📚', label: '책상 위 동화책', title: '책상 위 동화책', sub: '🔍 책상 위 책더미를 세어 봤어요',
          count: '책 3권', line: '책상 위에 가지런히 쌓인 동화책은 3권!', digit: '3', digitLabel: '찾은 숫자', gives: 'c_books',
          hint: '책상 위에 쌓인 책을 세어 보세요.',
          x: 0.134, y: 0.607, r: 0.085, zoom: { zone: 0.42, zx: 0.134, zy: 0.607 } },
        { id: 'vault', kind: 'code', ico: '🔐', label: '비밀 금고', title: '비밀 금고',
          requires: ['c_clock', 'c_frame', 'c_flower', 'c_books'],
          denyTip: '비밀 금고에는 4자리 잠금장치가 있어요. 먼저 다락방의 단서 4개를 모두 모아야 해요.',
          hint: '비밀 금고를 눌러 가장 높은 곳에 있는 것부터 차례대로 4자리를 입력해 보세요.',
          x: 0.667, y: 0.771, r: 0.118 }
      ],
      hintOrder: ['clock', 'frame', 'flower', 'books', 'vault'],
      tiers: {
        fast: { max: 60, emoji: '🏆', name: '다락방 명탐정', summary: '1분 안에 비밀 금고를 열었어요!', desc: '네 가지 단서를 순식간에 모아 금고를 열어낸 최고의 탐정이에요.' },
        mid: { max: 150, emoji: '🥇', name: '곰돌이 탐정', summary: '2분 30초 안에 비밀 금고를 열었어요!', desc: '단서를 차분히 모아 금고를 열었어요. 한 번 더 도전하면 더 빨라질 수 있어요.' },
        slow: { emoji: '😻', name: '다락방 탐험가', summary: '끝까지 포기하지 않고 금고를 열었어요!', desc: '꼼꼼하게 다락방을 살폈어요. 힌트 없이 다시 도전해 보세요.' }
      }
    },
    {
      id: 2, name: '곰돌이 서재의 비밀', badge: '🔐 2단계 서재', diff: '보통~어려움', clueN: 2,
      img: 'assets/escape-study.jpg',
      alt: '곰돌이 교수의 서재 — 벽난로, 창문, 책상, 책장 위 금고, 양탄자 위 열쇠가 있어요',
      code: '3642',
      lockName: '🔐 책장 위 금고',
      slots: ['🕯️', '🪟', '📚', '👓'],
      vaultTip: '서랍 속 메모의 순서대로 4자리를 입력하세요',
      defaultTip: '곰 교수의 서재를 살펴보세요 — 어딘가에 열쇠가 숨어 있을지도 몰라요',
      readyTip: '메모의 수수께끼를 풀었나요? 책장 위 금고를 눌러 4자리를 입력해 보세요!',
      tray: [
        { id: 'key', ico: '🗝️', label: '황동 열쇠', foundText: '획득' },
        { id: 'memo', ico: '📝', label: '서랍 속 메모', foundText: '발견' }
      ],
      spots: [
        { id: 'key', kind: 'item', ico: '🗝️', label: '양탄자 위의 열쇠', title: '양탄자 위의 열쇠', sub: '🔍 양탄자에 반짝이는 것을 주웠어요',
          count: '황동 열쇠', line: '양탄자 위에서 작은 황동 열쇠를 주웠어요! 어딘가의 잠긴 자물쇠에 맞을 것 같아요.', gives: 'key',
          afterTip: '🗝️ 황동 열쇠를 주웠어요! 잠긴 곳을 찾아 열어 보세요.',
          hint: '양탄자 위를 잘 살펴보세요 — 작고 반짝이는 것이 떨어져 있어요.',
          x: 0.790, y: 0.878, r: 0.065, zoom: { zone: 0.32, zx: 0.79, zy: 0.865 } },
        { id: 'drawer', kind: 'locked', requires: ['key'], ico: '🗄️', label: '책상 서랍', title: '책상 서랍', sub: '🔍 황동 열쇠로 서랍을 열었어요',
          count: '잠금 해제', line: '서랍이 열리며 안쪽에서 접힌 메모 한 장을 발견했어요!',
          note: '📝 책장 금고의 암호\n① 벽난로 위에서 타오르는 촛불의 수\n② 창문의 유리칸 수\n③ 지구본 옆에 쌓인 책의 권수 + 1\n④ 곰 교수의 안경 알 수\n→ 이 순서대로 네 자리!', gives: 'memo',
          afterTip: '📝 메모를 얻었어요! 수수께끼를 풀어 책장 위 금고를 열어 보세요.',
          denyTip: '책상 서랍은 잠겨 있어요. 열쇠 구멍이 보여요 — 열쇠를 먼저 찾아야 해요.',
          hint: '책상 서랍의 열쇠 구멍을 떠올려 보세요 — 열쇠로 열 수 있을 거예요.',
          x: 0.370, y: 0.645, r: 0.072, zoom: { zone: 0.34, zx: 0.37, zy: 0.625 } },
        { id: 'strongbox', kind: 'code', ico: '🔐', label: '책장 위 금고', title: '책장 위 금고',
          requires: ['memo'],
          denyTip: '책장 위 금고는 4자리 다이얼로 잠겨 있어요. 암호를 알려 줄 메모가 어딘가에 있을 텐데…',
          hint: '책장 위 금고의 네 자리 다이얼 — 서랍 속 메모의 규칙을 떠올려 보세요.',
          x: 0.895, y: 0.447, r: 0.085 },
        { id: 'candles', kind: 'observe', ico: '🕯️', label: '벽난로 선반', title: '벽난로 선반', sub: '🔍 벽난로 선반 위를 확대해 살펴봤어요',
          count: '촛불', line: '흰 촛불들이 나란히 타오르고 있어요. 꺼진 촛불은 없네요.',
          hint: '벽난로 선반 위 촛불을 세어 보세요.',
          x: 0.120, y: 0.285, r: 0.070, zoom: { zone: 0.32, zx: 0.14, zy: 0.285 } },
        { id: 'window', kind: 'observe', ico: '🪟', label: '둥근 창문', title: '둥근 창문', sub: '🔍 창문을 확대해 살펴봤어요',
          count: '유리칸', line: '창밖엔 초승달과 별들… 창살이 유리를 반듯한 칸으로 나누고 있어요.',
          hint: '창문의 유리칸을 세어 보세요.',
          x: 0.415, y: 0.278, r: 0.085, zoom: { zone: 0.36, zx: 0.415, zy: 0.275 } },
        { id: 'cabinet', kind: 'observe', ico: '🌍', label: '지구본과 책더미', title: '지구본과 책더미', sub: '🔍 지구본 옆 책더미를 확대해 살펴봤어요',
          count: '책더미', line: '지구본 옆에 책이 가지런히 쌓여 있어요. 맨 위는 갈색, 맨 아래는 초록색 책이에요.',
          hint: '지구본 옆에 쌓인 책을 세어 보세요.',
          x: 0.410, y: 0.465, r: 0.085, zoom: { zone: 0.30, zx: 0.415, zy: 0.455 } },
        { id: 'bear', kind: 'observe', ico: '👓', label: '곰 교수', title: '곰 교수', sub: '🔍 책을 읽는 곰 교수를 확대해 살펴봤어요',
          count: '안경', line: '곰 교수가 동화책을 읽고 있어요. 동그란 안경 너머로 페이지를 들여다보네요.',
          hint: '곰 교수의 안경을 살펴보세요.',
          x: 0.655, y: 0.515, r: 0.095, zoom: { zone: 0.34, zx: 0.655, zy: 0.50 } }
      ],
      hintOrder: ['key', 'drawer', 'candles', 'window', 'cabinet', 'bear', 'strongbox'],
      tiers: {
        fast: { max: 75, emoji: '🏆', name: '서재의 명탐정', summary: '1분 15초 안에 책장 금고를 열었어요!', desc: '열쇠로 서랍을 열고 메모의 수수께끼를 풀어 금고를 열어낸 최고의 탐정이에요.' },
        mid: { max: 180, emoji: '🥇', name: '곰 교수의 제자', summary: '3분 안에 책장 금고를 열었어요!', desc: '단서를 차분히 모아 금고를 열었어요. 한 번 더 도전하면 더 빨라질 수 있어요.' },
        slow: { emoji: '😻', name: '서재 탐험가', summary: '끝까지 포기하지 않고 금고를 열었어요!', desc: '꼼꼼하게 서재를 살폈어요. 힌트 없이 다시 도전해 보세요.' }
      }
    },
    {
      id: 3, name: '달빛 온실의 암호', badge: '🔐 3단계 온실', diff: '어려움', clueN: 3,
      img: 'assets/escape-greenhouse.jpg',
      alt: '달빛 아래 유리 온실 — 해시계, 덩굴에 가려진 석판, 잠긴 나무 문, 작업대, 매달린 화분이 있어요',
      code: '1818',
      lockName: '🔐 온실 문 자물쇠',
      slots: ['🕰️', '🧺', '✖️', '🔢'],
      vaultTip: '석판의 규칙: (해시계의 수) × (매달린 화분의 수) → 그 수를 두 번 이어 쓰세요',
      defaultTip: '달빛 아래 온실을 살펴보세요 — 문이 자물쇠로 잠겨 있어요',
      readyTip: '이제 온실 문의 자물쇠를 눌러 4자리 암호를 입력해 보세요!',
      tray: [
        { id: 'shears', ico: '✂️', label: '전지가위', foundText: '획득' },
        { id: 'tablet', ico: '🪨', label: '석판의 규칙', foundText: '발견' },
        { id: 'sundial', ico: '🕰️', label: '해시계의 수', foundText: '6' }
      ],
      spots: [
        { id: 'shears', kind: 'item', ico: '✂️', label: '작업대 위 전지가위', title: '작업대 위 전지가위', sub: '🔍 작업대 위 도구를 살펴봤어요',
          count: '전지가위', line: '작업대 위에서 날카로운 전지가위를 발견했어요! 덩굴을 자를 수 있을 것 같아요.', gives: 'shears',
          afterTip: '✂️ 전지가위를 얻었어요! 덩굴에 가려진 것을 잘라 보세요.',
          hint: '작업대 위에서 무언가를 자를 수 있는 도구를 찾아보세요.',
          x: 0.835, y: 0.675, r: 0.052, zoom: { zone: 0.30, zx: 0.835, zy: 0.655 } },
        { id: 'tablet', kind: 'locked', requires: ['shears'], ico: '🪨', label: '덩굴에 가려진 석판', title: '덩굴에 가려진 석판', sub: '🔍 전지가위로 덩굴을 잘라 냈어요',
          count: '석판', line: '덩굴을 잘라내자 석판의 글씨가 드러났어요!',
          note: '🪨 석판의 문구\n「잠긴 문의 네 자리 자물쇠 —\n해시계가 가리킨 수 × 매달린 화분의 수를 구한 뒤,\n그 수를 두 번 이어 쓰라.」', gives: 'tablet',
          afterTip: '🪨 석판의 규칙을 확인했어요! 해시계와 매달린 화분의 수를 찾아보세요.',
          denyTip: '덩굴에 뒤덮인 돌판이에요. 글씨가 보이지 않아요 — 덩굴을 잘라 낼 도구가 필요해요.',
          hint: '덩굴이 무성한 돌판이 있어요 — 전지가위로 덩굴을 잘라 보세요.',
          x: 0.160, y: 0.500, r: 0.075, zoom: { zone: 0.28, zx: 0.160, zy: 0.485 } },
        { id: 'sundial', kind: 'clue', ico: '🕰️', label: '돌 해시계', title: '돌 해시계', sub: '🔍 해시계의 그림자를 살펴봤어요',
          count: '6', line: '해시계 침의 그림자가 가리키는 눈금은 6이에요. 받침에는 「달이 뜨면 나를 보라」라고 새겨져 있어요.',
          digit: '6', digitLabel: '가리킨 수', gives: 'sundial',
          afterTip: '🕰️ 해시계가 가리킨 수 6을 기억했어요! 이제 매달린 화분 수와 계산해 보세요.',
          hint: '온실 한가운데 해시계가 그림자로 어떤 수를 가리키고 있어요.',
          x: 0.515, y: 0.575, r: 0.075, zoom: { zone: 0.30, zx: 0.515, zy: 0.565 } },
        { id: 'baskets', kind: 'observe', ico: '🧺', label: '천장에 매달린 화분', title: '천장에 매달린 화분', sub: '🔍 천장에 매달린 화분들을 올려다봤어요',
          count: '화분', line: '천장에 화분들이 매달려 달꽃이 피어 있어요. 모두 몇 개인지 세어 보세요.',
          hint: '천장에 매달린 화분이 모두 몇 개인지 세어 보세요.',
          x: 0.521, y: 0.361, r: 0.060, zoom: { zone: 0.86, zx: 0.5, zy: 0.33 } },
        { id: 'pond', kind: 'observe', ico: '🪷', label: '수련 연못', title: '수련 연못', sub: '🔍 연못을 들여다봤어요',
          count: '수련', line: '연못에 하얀 수련이 떠 있고, 잎 위에 달빛이 반짝여요.',
          hint: '연못가에 하얀 수련이 떠 있어요.',
          x: 0.150, y: 0.870, r: 0.100, zoom: { zone: 0.32, zx: 0.15, zy: 0.84 } },
        { id: 'moon', kind: 'observe', ico: '🌕', label: '유리 지붕 위 달빛', title: '유리 지붕 위 달빛', sub: '🔍 유리 지붕 너머 밤하늘을 올려다봤어요',
          count: '달', line: '유리 지붕 너머로 밝은 달이 온실을 비추고 있어요.',
          hint: '유리 지붕 너머로 달이 온실을 비추고 있어요.',
          x: 0.350, y: 0.165, r: 0.070, zoom: { zone: 0.30, zx: 0.35, zy: 0.16 } },
        { id: 'gate', kind: 'code', ico: '🔐', label: '잠긴 온실 문', title: '잠긴 온실 문',
          requires: ['tablet'],
          denyTip: '온실 문이 자물쇠로 잠겨 있어요. 네 자리 암호가 필요해요 — 무슨 규칙이 있을 텐데…',
          hint: '석판의 규칙대로 해시계의 수와 매달린 화분의 수를 곱해 보세요.',
          x: 0.675, y: 0.575, r: 0.078 }
      ],
      hintOrder: ['shears', 'tablet', 'sundial', 'baskets', 'pond', 'moon', 'gate'],
      tiers: {
        fast: { max: 90, emoji: '🏆', name: '달빛 온실의 명탐정', summary: '1분 30초 안에 온실 문을 열었어요!', desc: '가위로 덩굴을 걷어내고 두 단서를 곱해 자물쇠를 연 최고의 탐정이에요.' },
        mid: { max: 210, emoji: '🥇', name: '온실지기', summary: '3분 30초 안에 온실 문을 열었어요!', desc: '단서를 차분히 모아 문을 열었어요. 한 번 더 도전하면 더 빨라질 수 있어요.' },
        slow: { emoji: '😻', name: '달빛 탐험가', summary: '끝까지 포기하지 않고 온실 문을 열었어요!', desc: '꼼꼼하게 온실을 살폈어요. 힌트 없이 다시 도전해 보세요.' }
      }
    }
  ];
  var eb = {
    playing: false, paused: false, open: null, inspectSpot: null, vaultSpot: null, locked: false, lockInput: false,
    stage: 0, found: {}, trayFound: {},
    hintsLeft: 2, hintsUsed: 0, wrongTries: 0, hintSpot: '', hintClearTimer: 0,
    codeInput: '', elapsedMs: 0, finalMs: 0, lastTs: 0, lastSec: -1, raf: 0,
    score: 0, unlockTimer: 0, sound: false, audio: null
  };

  function ebStageCount() { return EB_STAGES.length; }

  function ebProgress() {
    var p = readStore(EB_STAGE_KEY);
    if (!p || typeof p !== 'object') {
      p = { max: 0, best: {} };
      var legacy = readStore(BEST_KEYS['escape-bear']);
      if (legacy && legacy.cleared && legacy.timeMs) {
        p.max = 1;
        p.best['1'] = { timeMs: legacy.timeMs, score: legacy.score || 0, hintsUsed: legacy.hintsUsed || 0, wrongTries: legacy.wrongTries || 0 };
      }
    }
    if (!p.best || typeof p.best !== 'object') p.best = {};
    if (typeof p.max !== 'number') p.max = 0;
    if (p.max > EB_STAGES.length) p.max = EB_STAGES.length;
    return p;
  }

  function ebStageUnlocked(i) {
    if (i < 0 || i >= EB_STAGES.length) return false;
    if (i === 0) return true;
    return ebProgress().max >= i;
  }

  function ebRenderStageMap() {
    var host = $('ebStageMap');
    if (!host) return;
    var p = ebProgress();
    var n = ebStageCount();
    var nextIdx = p.max < n ? p.max : -1;
    host.innerHTML = '';
    for (var k = 1; k <= 10; k++) {
      if (k === n + 1) {
        var sep = document.createElement('div');
        sep.className = 'stg-sep';
        sep.textContent = (n + 1) + '~10단계 · 준비 중 · 매일 업데이트';
        host.appendChild(sep);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stg-card';
      btn.setAttribute('data-eb-stage', String(k - 1));
      var st = EB_STAGES[k - 1];
      var num = document.createElement('span');
      num.className = 'stg-num';
      var info = document.createElement('span');
      info.className = 'stg-info';
      var nm = document.createElement('strong');
      nm.className = 'stg-name';
      var meta = document.createElement('span');
      meta.className = 'stg-meta';
      var state = document.createElement('span');
      state.className = 'stg-state';
      if (st) {
        var unlocked = ebStageUnlocked(k - 1);
        var best = p.best[String(k)];
        var cleared = !!(best && p.max >= k);
        num.textContent = String(k);
        nm.textContent = st.name;
        meta.textContent = '단서 ' + st.clueN + '개 · ' + st.diff;
        if (cleared) {
          btn.className += ' is-open is-clear';
          state.textContent = '🏆 ' + (best.timeMs / 1000).toFixed(1) + '초';
        } else if (unlocked) {
          btn.className += ' is-open' + (k - 1 === nextIdx ? ' is-next' : '');
          state.textContent = '도전 →';
        } else {
          btn.className += ' is-locked';
          state.textContent = '🔒';
          meta.textContent = '이전 단계 클리어 후';
        }
      } else {
        btn.className += ' is-locked';
        num.textContent = String(k);
        nm.textContent = '준비 중';
        meta.textContent = '다음 업데이트';
        state.textContent = '🔒';
      }
      info.appendChild(nm); info.appendChild(meta); info.appendChild(state);
      btn.appendChild(num); btn.appendChild(info);
      host.appendChild(btn);
    }
  }

  function ebUpdateHero() {
    var p = ebProgress();
    var idx = p.max < ebStageCount() ? p.max : ebStageCount() - 1;
    var st = EB_STAGES[idx] || EB_STAGES[0];
    var img = $('ebHeroImg');
    if (img) img.src = st.img;
    setText($('ebHeroLine'), st.name);
    setText($('ebHeroTag'), '방탈출 · 1~10단계');
  }

  function ebBackToMap() {
    if (eb.playing) ebPause();
    eb.playing = false; eb.paused = false;
    if (eb.raf) { cancelAnimationFrame(eb.raf); eb.raf = 0; }
    if (eb.unlockTimer) { clearTimeout(eb.unlockTimer); eb.unlockTimer = 0; }
    ebClearHint();
    eb.open = null;
    $('ebPlay').hidden = true;
    $('ebResult').hidden = true;
    $('ebIntro').hidden = false;
    ebRenderStageMap();
    ebUpdateHero();
    scrollToPanel('panel-escape-bear');
  }

  function ebStage() { return EB_STAGES[eb.stage] || EB_STAGES[0]; }

  function ebSpotById(id, st) {
    var list = (st || ebStage()).spots;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function ebSpotUnlocked(s) {
    if (!s || !s.requires || !s.requires.length) return true;
    for (var i = 0; i < s.requires.length; i++) if (!eb.trayFound[s.requires[i]]) return false;
    return true;
  }

  function ebTrayCount() {
    var st = ebStage(), n = 0;
    for (var i = 0; i < st.tray.length; i++) if (eb.trayFound[st.tray[i].id]) n++;
    return n;
  }

  function ebAllTray() {
    var st = ebStage();
    return ebTrayCount() >= st.tray.length;
  }

  function ebEnsureAudio() {
    if (eb.audio) {
      try { if (eb.audio.state === 'suspended') eb.audio.resume(); } catch (e) { /* ignore */ }
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { eb.audio = new AC(); } catch (e) { eb.audio = null; }
  }

  function ebTone(freq, dur, type, vol, delay) {
    if (!eb.sound || !eb.audio) return;
    try {
      var t0 = eb.audio.currentTime + (delay || 0);
      var osc = eb.audio.createOscillator();
      var g = eb.audio.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(eb.audio.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  function ebBeep(kind) {
    if (kind === 'tap') {
      ebTone(520, 0.06, 'triangle', 0.05, 0);
    } else if (kind === 'clue') {
      ebTone(660, 0.1, 'triangle', 0.09, 0);
      ebTone(880, 0.14, 'triangle', 0.08, 0.07);
      ebTone(1175, 0.18, 'triangle', 0.07, 0.14);
    } else if (kind === 'wrong') {
      ebTone(190, 0.18, 'sawtooth', 0.06, 0);
      ebTone(135, 0.22, 'sawtooth', 0.05, 0.09);
    } else if (kind === 'hint') {
      ebTone(980, 0.12, 'sine', 0.07, 0);
      ebTone(1320, 0.16, 'sine', 0.06, 0.1);
    } else if (kind === 'unlock') {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { ebTone(f, 0.22, 'triangle', 0.09, i * 0.09); });
    }
  }

  function ebSoundToggle() {
    eb.sound = !eb.sound;
    if (eb.sound) { ebEnsureAudio(); ebTone(880, 0.1, 'sine', 0.07, 0); }
    var btn = $('ebSound');
    if (btn) {
      btn.setAttribute('aria-pressed', eb.sound ? 'true' : 'false');
      btn.textContent = eb.sound ? '🔊 소리' : '🔇 소리';
    }
  }

  function ebSetTip(text) { setText($('ebTip'), text); }

  function ebFmtClock(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function ebUpdateClock() {
    var ms = eb.playing ? eb.elapsedMs : (eb.finalMs || eb.elapsedMs);
    var txt = ebFmtClock(ms);
    setText($('ebClock'), '⏱ ' + txt);
    var ck = $('ebClock');
    if (ck) ck.setAttribute('aria-label', '탈출 경과 시간 ' + txt);
  }

  function ebSyncHud() {
    var st = ebStage();
    var n = ebTrayCount();
    setText($('ebStep'), '단서 ' + n + ' / ' + st.tray.length);
    setText($('ebTrayCount'), n + ' / ' + st.tray.length);
    setText($('ebHintN'), String(eb.hintsLeft));
    var hb = $('ebHint');
    if (hb) hb.disabled = eb.hintsLeft <= 0 || !eb.playing;
    ebUpdateClock();
  }

  function ebClearHint() {
    var hs = document.querySelectorAll('.eb-hot.is-hint');
    for (var i = 0; i < hs.length; i++) hs[i].classList.remove('is-hint');
    eb.hintSpot = '';
    if (eb.hintClearTimer) { clearTimeout(eb.hintClearTimer); eb.hintClearTimer = 0; }
  }

  function ebShake(el) {
    if (!el) return;
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
    setTimeout(function () { el.classList.remove('is-shake'); }, 420);
  }

  function ebZoomBg(s) {
    var el = $('ebZoomImg');
    var st = ebStage();
    if (!el || !s) return;
    var cw = el.clientWidth || (el.parentNode ? el.parentNode.clientWidth : 0);
    var ch = el.clientHeight || cw;
    if (!cw || !ch) return;
    var z = (s.zoom && s.zoom.zone) || 0.42;
    var zx = (s.zoom && s.zoom.zx) || s.x;
    var zy = (s.zoom && s.zoom.zy) || s.y;
    var imgW = cw / z;
    el.style.backgroundImage = 'url("' + st.img + '")';
    el.style.backgroundSize = imgW.toFixed(1) + 'px ' + imgW.toFixed(1) + 'px';
    var offX = zx * imgW - cw / 2;
    offX = Math.max(0, Math.min(imgW - cw, offX));
    var offY = zy * imgW - ch * 0.30;
    offY = Math.max(0, Math.min(imgW - ch, offY));
    el.style.backgroundPosition = (-offX).toFixed(1) + 'px ' + (-offY).toFixed(1) + 'px';
  }

  function ebRenderTray() {
    var st = ebStage();
    var list = $('ebTrayList');
    if (!list) return;
    list.innerHTML = '';
    list.style.setProperty('--n', String(st.tray.length));
    for (var i = 0; i < st.tray.length; i++) {
      var t = st.tray[i];
      var got = !!eb.trayFound[t.id];
      var item = document.createElement('div');
      item.className = 'eb-tray-item' + (got ? ' is-found' : '');
      item.setAttribute('data-tray', t.id);
      var ico = document.createElement('span'); ico.className = 'eb-tray-ico'; ico.setAttribute('aria-hidden', 'true'); ico.textContent = t.ico;
      var val = document.createElement('b'); val.className = 'eb-tray-digit'; val.textContent = got ? t.foundText : '?';
      var lab = document.createElement('span'); lab.className = 'eb-tray-label'; lab.textContent = t.label;
      item.appendChild(ico); item.appendChild(val); item.appendChild(lab);
      list.appendChild(item);
    }
  }

  function ebRenderSpots() {
    var st = ebStage();
    var scene = $('ebScene');
    if (!scene) return;
    var old = scene.querySelectorAll('.eb-hot');
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    var anchor = $('ebFx');
    for (var j = 0; j < st.spots.length; j++) {
      var s = st.spots[j];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'eb-hot';
      b.id = 'ebHot-' + s.id;
      b.setAttribute('data-eb-spot', s.id);
      b.setAttribute('aria-label', s.label + ' 조사하기');
      b.style.setProperty('--x', (s.x * 100).toFixed(2) + '%');
      b.style.setProperty('--y', (s.y * 100).toFixed(2) + '%');
      b.style.setProperty('--r', (s.r * 100).toFixed(2) + '%');
      var ring = document.createElement('span'); ring.className = 'eb-hot-ring'; ring.setAttribute('aria-hidden', 'true');
      var ok = document.createElement('span'); ok.className = 'eb-hot-ok'; ok.setAttribute('aria-hidden', 'true'); ok.textContent = '✓';
      b.appendChild(ring); b.appendChild(ok);
      scene.insertBefore(b, anchor);
    }
  }

  function ebOpenInspect(s) {
    if (!s) return;
    var first = !eb.found[s.id];
    eb.open = 'inspect';
    eb.inspectSpot = s;
    $('ebVault').hidden = true;
    $('ebInspect').hidden = false;
    ebZoomBg(s);
    setText($('ebClueIco'), s.ico || '🔍');
    setText($('ebClueTitle'), s.title || s.label);
    setText($('ebClueSub'), s.sub || '🔍 확대해서 살펴봤어요');
    var cnt = $('ebClueCount');
    if (cnt) {
      cnt.textContent = s.count || '';
      cnt.hidden = !s.count;
    }
    setText($('ebClueLine'), s.line || '');
    var note = $('ebClueNote');
    if (note) {
      note.textContent = s.note || '';
      note.hidden = !s.note;
    }
    var drow = $('ebClueDigitRow');
    if (drow) {
      if (s.digit) {
        drow.hidden = false;
        setText($('ebCluePos'), s.digitLabel || '찾은 숫자');
        setText($('ebClueDigit'), s.digit);
      } else {
        drow.hidden = true;
      }
    }
    var btn = $('ebClueClose');
    if (btn) {
      btn.textContent = first ? (s.gives ? '단서 저장하고 닫기' : '확인하고 닫기') : '닫기';
      setTimeout(function () { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
    }
    if (first) {
      eb.found[s.id] = true;
      var hot = $('ebHot-' + s.id);
      if (hot) hot.classList.add('is-found');
      if (s.gives) {
        eb.trayFound[s.gives] = true;
        ebRenderTray();
      }
      ebBeep('clue');
      ebClearHint();
      var st = ebStage();
      if (s.afterTip) ebSetTip(s.afterTip);
      else if (ebAllTray()) ebSetTip(st.readyTip);
      else ebSetTip('🔎 ' + (s.title || s.label) + '을(를) 살펴봤어요. (' + ebTrayCount() + ' / ' + st.tray.length + ')');
      ebSyncHud();
    }
  }

  function ebCloseInspect() {
    if (eb.open !== 'inspect') return;
    $('ebInspect').hidden = true;
    eb.open = null;
    eb.inspectSpot = null;
  }

  function ebTapSpot(id) {
    if (!eb.playing || eb.paused || eb.open || eb.locked) return;
    var s = ebSpotById(id);
    if (!s) return;
    if (!ebSpotUnlocked(s)) {
      ebSetTip(s.denyTip || '아직 열 수 없어요.');
      ebBeep('wrong');
      return;
    }
    if (s.kind === 'code') { ebOpenVault(s); return; }
    ebOpenInspect(s);
  }

  function ebMissTap(e) {
    if (!eb.playing || eb.paused || eb.open || eb.locked) return;
    var scene = $('ebScene');
    if (!scene) return;
    var r = scene.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var nx = (e.clientX - r.left) / r.width;
    var ny = (e.clientY - r.top) / r.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
    var fx = $('ebFx');
    if (fx) {
      var dot = document.createElement('span');
      dot.className = 'eb-miss';
      dot.style.left = (nx * 100).toFixed(1) + '%';
      dot.style.top = (ny * 100).toFixed(1) + '%';
      fx.appendChild(dot);
      setTimeout(function () { if (dot.parentNode) dot.parentNode.removeChild(dot); }, 620);
    }
    ebSetTip('그곳에는 특별한 단서가 없어 보여요. 다른 곳을 살펴보세요.');
  }

  function ebRenderSlots(st) {
    var slots = document.querySelectorAll('#ebSlots .eb-slot');
    for (var i = 0; i < slots.length; i++) {
      var b = slots[i].querySelector('b');
      if (b) b.textContent = eb.codeInput.charAt(i) || '·';
      slots[i].classList.toggle('is-on', i < eb.codeInput.length);
      if (eb.locked && eb.codeInput.charAt(i) === st.code.charAt(i) && eb.codeInput.length > i) slots[i].classList.add('is-ok');
      else if (!eb.locked) slots[i].classList.remove('is-ok');
    }
  }

  function ebResetCode() {
    eb.codeInput = '';
    eb.lockInput = false;
    var msg = $('ebVaultMsg');
    if (msg) { msg.textContent = ''; msg.classList.remove('is-ok'); }
    ebRenderSlots(ebStage());
  }

  function ebBuildSlots(st) {
    var host = $('ebSlots');
    if (!host) return;
    host.innerHTML = '';
    for (var i = 0; i < st.code.length; i++) {
      var slot = document.createElement('div');
      slot.className = 'eb-slot';
      slot.setAttribute('data-eb-slot', String(i));
      var ic = document.createElement('span');
      ic.className = 'eb-slot-ico';
      ic.setAttribute('aria-hidden', 'true');
      ic.textContent = (st.slots && st.slots[i]) || '•';
      var b = document.createElement('b');
      b.textContent = '·';
      slot.appendChild(ic); slot.appendChild(b);
      host.appendChild(slot);
    }
  }

  function ebOpenVault(s) {
    if (!eb.playing || eb.locked) return;
    var st = ebStage();
    eb.open = 'vault';
    eb.vaultSpot = s || null;
    $('ebInspect').hidden = true;
    $('ebVault').hidden = false;
    $('ebVault').classList.remove('is-unlocked');
    setText($('ebVaultKicker'), st.lockName || '🔐 자물쇠');
    var tipEl = $('ebVaultTip');
    if (tipEl) tipEl.textContent = st.vaultTip || '비밀번호를 입력하세요';
    ebBuildSlots(st);
    ebResetCode();
    ebBeep('tap');
  }

  function ebCloseVault() {
    if (eb.open !== 'vault' || eb.locked) return;
    $('ebVault').hidden = true;
    eb.open = null;
    eb.vaultSpot = null;
  }

  function ebVaultKey(k) {
    if (!eb.playing || eb.open !== 'vault' || eb.locked || eb.lockInput) return;
    var st = ebStage();
    var msg = $('ebVaultMsg');
    if (k === 'del') {
      eb.codeInput = eb.codeInput.slice(0, -1);
      ebRenderSlots(st);
      ebBeep('tap');
      if (msg) { msg.textContent = ''; msg.classList.remove('is-ok'); }
      return;
    }
    if (k === 'enter') { ebSubmitVault(); return; }
    if (!/^[0-9]$/.test(k)) return;
    if (eb.codeInput.length >= st.code.length) return;
    eb.codeInput += k;
    ebRenderSlots(st);
    ebBeep('tap');
    if (msg && !msg.classList.contains('is-ok')) msg.textContent = '';
  }

  function ebSubmitVault() {
    if (!eb.playing || eb.open !== 'vault' || eb.locked || eb.lockInput) return;
    var st = ebStage();
    var msg = $('ebVaultMsg');
    var slots = $('ebSlots');
    if (eb.codeInput.length < st.code.length) {
      if (msg) { msg.textContent = st.code.length + '자리를 모두 입력해 주세요'; msg.classList.remove('is-ok'); }
      ebShake(slots);
      ebBeep('wrong');
      return;
    }
    if (eb.codeInput === st.code) {
      eb.locked = true;
      eb.playing = false;
      eb.paused = false;
      if (eb.raf) { cancelAnimationFrame(eb.raf); eb.raf = 0; }
      eb.finalMs = Math.max(1000, Math.round(eb.elapsedMs));
      ebUpdateClock();
      ebBeep('unlock');
      if (msg) { msg.textContent = '🔓 잠금 해제! 자물쇠가 열렸어요'; msg.classList.add('is-ok'); }
      var sl = document.querySelectorAll('#ebSlots .eb-slot');
      for (var i = 0; i < sl.length; i++) sl[i].classList.add('is-ok');
      $('ebVault').classList.add('is-unlocked');
      $('ebScene').classList.add('is-unlocked');
      if (eb.vaultSpot) {
        eb.found[eb.vaultSpot.id] = true;
        var hot = $('ebHot-' + eb.vaultSpot.id);
        if (hot) hot.classList.add('is-found');
      }
      ebClearHint();
      celebrate($('ebStage'), 30);
      eb.unlockTimer = setTimeout(function () {
        eb.unlockTimer = 0;
        $('ebVault').hidden = true;
        eb.open = null;
        ebFinish();
      }, 950);
      return;
    }
    eb.wrongTries++;
    eb.lockInput = true;
    if (msg) { msg.textContent = '🔐 비밀번호가 맞지 않아요. 단서를 다시 확인해 보세요!'; msg.classList.remove('is-ok'); }
    ebShake(slots);
    ebBeep('wrong');
    setTimeout(function () {
      eb.lockInput = false;
      if (eb.open === 'vault' && !eb.locked) { eb.codeInput = ''; ebRenderSlots(ebStage()); }
    }, 420);
  }

  function ebTier(st, sec) {
    var tr = st.tiers;
    if (sec <= tr.fast.max) return tr.fast;
    if (sec <= tr.mid.max) return tr.mid;
    return tr.slow;
  }

  function ebScoreOf(timeMs, hintsUsed, wrongTries) {
    var sec = timeMs / 1000;
    var timePen = Math.min(600, Math.floor(sec) * 3);
    var hintPen = hintsUsed * 80;
    var wrongPen = Math.min(300, wrongTries * 40);
    return Math.max(100, 1000 - timePen - hintPen - wrongPen);
  }

  function ebUpdateNextBtn() {
    var btn = $('ebNext');
    if (!btn) return;
    var nextIdx = eb.stage + 1;
    if (nextIdx < EB_STAGES.length && ebStageUnlocked(nextIdx)) {
      btn.hidden = false;
      btn.textContent = '➡️ 다음 단계 · ' + (nextIdx + 1) + '단계 ' + EB_STAGES[nextIdx].name;
    } else {
      btn.hidden = true;
    }
  }

  function ebFinish() {
    if (eb.open === 'vault') $('ebVault').hidden = true;
    if (eb.open === 'inspect') $('ebInspect').hidden = true;
    eb.open = null;
    var st = ebStage();
    var timeMs = eb.finalMs || Math.max(1000, Math.round(eb.elapsedMs));
    var timeSec = timeMs / 1000;
    var timePen = Math.min(600, Math.floor(timeSec) * 3);
    var hintPen = eb.hintsUsed * 80;
    var wrongPen = Math.min(300, eb.wrongTries * 40);
    var score = ebScoreOf(timeMs, eb.hintsUsed, eb.wrongTries);
    eb.score = score;
    var tier = ebTier(st, timeSec);
    var num = eb.stage + 1;
    var p = ebProgress();
    var prevBest = p.best[String(num)];
    var isNew = !prevBest || !prevBest.timeMs || score > (prevBest.score || 0);
    if (isNew) p.best[String(num)] = { timeMs: Math.round(timeMs), score: score, hintsUsed: eb.hintsUsed, wrongTries: eb.wrongTries };
    if (p.max < num) p.max = num;
    writeStore(EB_STAGE_KEY, p);
    var top = p.best[String(p.max)] || p.best[String(num)];
    writeStore(BEST_KEYS['escape-bear'], { cleared: true, stage: p.max, timeMs: top.timeMs, score: top.score, hintsUsed: top.hintsUsed || 0, wrongTries: top.wrongTries || 0 });
    var best = p.best[String(num)];
    var bestText = best && best.timeMs ? (best.timeMs / 1000).toFixed(1) + '초' : '—';
    $('ebPlay').hidden = true;
    $('ebResult').hidden = false;
    setText($('ebResultKicker'), '🔐 ' + st.name + ' 결과');
    setText($('ebEmoji'), tier.emoji);
    setText($('ebName'), tier.name);
    setText($('ebResultScore'), '탈출 성공! · ' + timeSec.toFixed(1) + '초 · ' + score + '점');
    setText($('ebSummary'), tier.summary);
    setText($('ebDesc'), tier.desc + ' (기본 1000점 · 시간 −' + timePen + ' · 힌트 −' + hintPen + ' · 오답 −' + wrongPen + ')');
    setText($('ebStatTime'), timeSec.toFixed(1) + '초');
    setText($('ebStatHints'), eb.hintsUsed + '개');
    setText($('ebStatBest'), bestText);
    $('ebNewBest').hidden = !isNew;
    ebUpdateNextBtn();
    renderRecordBoard();
    ebRenderStageMap();
    ebUpdateHero();
    syncAffiliates();
    scrollToPanel('panel-escape-bear');
  }

  function buildEbShareText() {
    var st = ebStage();
    var timeMs = eb.finalMs || eb.elapsedMs;
    var timeSec = timeMs / 1000;
    var tier = ebTier(st, timeSec);
    return [
      '🔐 곰돌이 방탈출 (' + (eb.stage + 1) + '단계 ' + st.name + ') — ' + timeSec.toFixed(1) + '초 · ' + eb.score + '점 · ' + tier.emoji + ' ' + tier.name,
      tier.summary,
      '👉 나도 도전하기: 돈줍는날 · https://todayevent.github.io/quiz/#escape-bear',
      PROMO_LINE
    ].join('\n');
  }

  function ebHintTarget() {
    var st = ebStage();
    for (var i = 0; i < st.hintOrder.length; i++) {
      var id = st.hintOrder[i];
      var s = ebSpotById(id, st);
      if (!s) continue;
      if (eb.found[id]) continue;
      if (s.kind === 'code') { if (!ebSpotUnlocked(s)) continue; return s; }
      if (!ebSpotUnlocked(s)) continue;
      return s;
    }
    return null;
  }

  function ebHint() {
    if (!eb.playing || eb.paused || eb.locked || eb.hintsLeft <= 0) return;
    var s = ebHintTarget();
    if (!s) return;
    eb.hintsLeft--;
    eb.hintsUsed++;
    ebClearHint();
    var hot = $('ebHot-' + s.id);
    if (hot) hot.classList.add('is-hint');
    eb.hintSpot = s.id;
    ebSetTip('💡 ' + (s.hint || '반짝이는 곳을 살펴보세요.'));
    ebBeep('hint');
    ebSyncHud();
    eb.hintClearTimer = setTimeout(function () { ebClearHint(); eb.hintClearTimer = 0; }, 4200);
  }

  function ebFrame(ts) {
    if (!eb.playing || eb.paused) { eb.raf = 0; return; }
    if (!eb.lastTs) eb.lastTs = ts;
    var dt = ts - eb.lastTs;
    if (dt < 0) dt = 0;
    if (dt > 250) dt = 250;
    eb.lastTs = ts;
    eb.elapsedMs += dt;
    var sec = Math.floor(eb.elapsedMs / 1000);
    if (sec !== eb.lastSec) { eb.lastSec = sec; ebUpdateClock(); }
    eb.raf = requestAnimationFrame(ebFrame);
  }

  function ebPause() {
    if (!eb.playing || eb.paused) return;
    eb.paused = true;
    if (eb.raf) { cancelAnimationFrame(eb.raf); eb.raf = 0; }
  }

  function ebResume() {
    if (!eb.playing || !eb.paused) return;
    eb.paused = false;
    eb.lastTs = 0;
    eb.raf = requestAnimationFrame(ebFrame);
  }

  function ebStart(idx) {
    var i = Number(idx);
    if (isNaN(i)) i = eb.stage;
    if (i < 0 || i >= EB_STAGES.length) i = 0;
    if (!ebStageUnlocked(i)) {
      showToast('이전 단계를 먼저 클리어하면 열려요!');
      return;
    }
    ebEnsureAudio();
    if (eb.raf) { cancelAnimationFrame(eb.raf); eb.raf = 0; }
    if (eb.unlockTimer) { clearTimeout(eb.unlockTimer); eb.unlockTimer = 0; }
    ebClearHint();
    var st = EB_STAGES[i];
    eb.stage = i;
    eb.playing = true;
    eb.paused = false;
    eb.open = null;
    eb.inspectSpot = null;
    eb.vaultSpot = null;
    eb.locked = false;
    eb.lockInput = false;
    eb.found = {};
    eb.trayFound = {};
    eb.hintsLeft = 2;
    eb.hintsUsed = 0;
    eb.wrongTries = 0;
    eb.codeInput = '';
    eb.elapsedMs = 0;
    eb.finalMs = 0;
    eb.score = 0;
    eb.lastTs = 0;
    eb.lastSec = -1;
    var img = $('ebImg');
    if (img) { img.src = st.img; img.alt = st.alt; }
    setText($('ebPlayBadge'), st.badge);
    $('ebInspect').hidden = true;
    $('ebVault').hidden = true;
    $('ebVault').classList.remove('is-unlocked');
    $('ebScene').classList.remove('is-unlocked');
    var snd = $('ebSound');
    if (snd) {
      snd.setAttribute('aria-pressed', eb.sound ? 'true' : 'false');
      snd.textContent = eb.sound ? '🔊 소리' : '🔇 소리';
    }
    ebRenderSpots();
    ebRenderTray();
    ebBuildSlots(st);
    ebSetTip(st.defaultTip);
    $('ebIntro').hidden = true;
    $('ebResult').hidden = true;
    $('ebPlay').hidden = false;
    ebSyncHud();
    syncAffiliates();
    scrollToPanel('panel-escape-bear');
    eb.raf = requestAnimationFrame(ebFrame);
  }

  /* ---------------- 🖼️ 결과 카드 이미지 저장 (1080×1080 PNG, 오프스크린 canvas) ---------------- */
  var CARD_LOGO = { img: null, tried: false };

  function ensureCardLogo() {
    if (CARD_LOGO.tried) return;
    CARD_LOGO.tried = true;
    try {
      var img = new Image();
      img.onload = function () { CARD_LOGO.img = img; };
      img.onerror = function () { CARD_LOGO.img = null; };
      img.src = '../assets/logo-192.png';
      CARD_LOGO.img = img;
    } catch (e) { CARD_LOGO.img = null; }
  }

  function cardText(id) {
    var el = $(id);
    return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  var CARD_SPECS = {
    type: { game: '소비 성향 16유형 테스트', emoji: '🛍️', emojiId: 'typeEmoji', titleId: 'typeName', scoreId: 'typeCode', lineId: 'typeFact', hint: '4축 16유형 무료 테스트' },
    grade: { game: '2027 짠테크 등급 테스트', emoji: '🪙', emojiId: 'gradeEmoji', titleId: 'gradeName', scoreId: 'gradeScore', lineId: 'gradeSummary', hint: '8문항 짠테크 등급 테스트' },
    common: { game: '오늘의 생활 상식 10문제', emoji: '🧠', emojiId: '', titleId: 'commonTitle', scoreId: 'commonScore', scoreSuffixId: 'commonScoreMax', lineId: 'commonSummary', hint: '생활 상식 퀴즈' },
    color: { game: '다른 색 찾기 색감 게임', emoji: '🎨', emojiId: 'colorEmoji', titleId: 'colorTier', scoreId: 'colorResultScore', lineId: 'colorTierLine', hint: '60초 색감 게임' },
    psych: { game: '마음 속 작은 습관 심리 테스트', emoji: '💭', emojiId: 'psychEmoji', titleId: 'psychName', scoreId: '', lineId: 'psychSummary', hint: '7문항 심리 테스트' },
    abscolor: { game: '절대색감 테스트', emoji: '🌈', emojiId: 'mcEmoji', titleId: 'mcName', scoreId: 'mcScore', lineId: 'mcSummary', hint: '색 기억 맞추기 5라운드' },
    reaction: { game: '반응속도 테스트', emoji: '⚡', emojiId: 'rxEmoji', titleId: 'rxName', scoreId: 'rxScore', lineId: 'rxSummary', hint: '초록불 반응 3회 평균' },
    timer10: { game: '딱 10초 맞추기', emoji: '⏱️', emojiId: 'tmEmoji', titleId: 'tmName', scoreId: 'tmScore', lineId: 'tmSummary', hint: '체감으로 10.00초' },
    num25: { game: '1 to 25 숫자 터치', emoji: '🎲', emojiId: 'numEmoji', titleId: 'numName', scoreId: 'numScore', lineId: 'numSummary', hint: '5×5 숫자 순서 터치' },
    nummem: { game: '숫자 기억력 테스트', emoji: '🔢', emojiId: 'memEmoji', titleId: 'memName', scoreId: 'memScore', lineId: 'memSummary', hint: '숫자 기억력 테스트' },
    'coin-bear': { game: '돈줍는 곰돌이 · 곰돌이 돈줍기', emoji: '🐻', emojiId: 'cbEmoji', titleId: 'cbName', scoreId: 'cbResultScore', lineId: 'cbSummary', hint: '45초 무료 웹게임' },
    'spot-cafe': { game: '곰돌이 틀린그림 찾기', emoji: '🔍', emojiId: 'scEmoji', titleId: 'scName', scoreId: 'scResultScore', lineId: 'scSummary', hint: '1~10단계 틀린그림 찾기' },
    'escape-bear': { game: '곰돌이 방탈출', emoji: '🔐', emojiId: 'ebEmoji', titleId: 'ebName', scoreId: 'ebResultScore', lineId: 'ebSummary', hint: '1~10단계 추리 방탈출' }
  };

  function cardData(kind) {
    var spec = CARD_SPECS[kind];
    if (!spec) return null;
    var score = cardText(spec.scoreId);
    if (spec.scoreSuffixId) score = (score + ' ' + cardText(spec.scoreSuffixId)).trim();
    var badge = spec.emojiId ? cardText(spec.emojiId) : '';
    if (!badge || badge.length > 3) badge = spec.emoji;
    return {
      kind: kind,
      game: spec.game,
      emoji: spec.emoji,
      badge: badge,
      title: cardText(spec.titleId) || spec.game,
      score: score,
      line: cardText(spec.lineId),
      hint: spec.hint
    };
  }

  function cardWrapLines(ctx, text, maxWidth, maxLines) {
    var lines = [];
    var chars = String(text || '').split('');
    var cur = '';
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      var test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
        if (maxLines && lines.length >= maxLines) break;
      } else {
        cur = test;
      }
    }
    if (cur && (!maxLines || lines.length < maxLines)) lines.push(cur);
    if (maxLines && lines.length > maxLines) lines = lines.slice(0, maxLines);
    return lines;
  }

  function buildResultCard(kind) {
    var data = cardData(kind);
    if (!data) return null;
    var S = 1080;
    var canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var FONT = '"Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
    /* 따뜻한 파스텔 배경 */
    var bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#fffaf0');
    bg.addColorStop(0.55, '#ffefd2');
    bg.addColorStop(1, '#ffe0ad');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    /* 은은한 장식 원 */
    ctx.beginPath(); ctx.arc(950, 110, 190, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,214,150,.4)'; ctx.fill();
    ctx.beginPath(); ctx.arc(90, 900, 230, 0, Math.PI * 2); ctx.fillStyle = 'rgba(190,224,200,.32)'; ctx.fill();
    ctx.beginPath(); ctx.arc(140, 150, 110, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
    /* 장식 동전 */
    for (var c = 0; c < 7; c++) {
      var cx = 960 - (c % 3) * 54;
      var cy = 840 + Math.floor(c / 3) * 46;
      ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(242,184,39,.35)'; ctx.fill();
    }
    /* 흰 카드 */
    ctx.save();
    ctx.shadowColor = 'rgba(140,90,20,.18)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    cbRoundRect(ctx, 56, 56, 968, 968, 56);
    ctx.fillStyle = '#fffdf8';
    ctx.fill();
    ctx.restore();
    cbRoundRect(ctx, 56, 56, 968, 968, 56);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f2d9a8';
    ctx.stroke();
    /* 상단 축하 메달 (등급 배지 + 골드 링 + 리본 + 꽃가루) */
    /* 꽃가루: 흰 카드 위쪽 가장자리에 흩뿌리기 */
    (function () {
      var seeds = [0.11, 0.19, 0.27, 0.36, 0.44, 0.53, 0.62, 0.71, 0.8, 0.88, 0.16, 0.33, 0.58, 0.77, 0.93, 0.24];
      var cols = ['#ffc24a', '#ff8f6b', '#ffd977', '#7fd6a6', '#8fc0ff', '#d3b0ff'];
      for (var ci = 0; ci < seeds.length; ci++) {
        var rx = 100 + seeds[ci] * 880;
        var ry = 84 + ((ci * 37) % 96);
        var rot2 = seeds[ci] * 6.2;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rot2);
        ctx.fillStyle = cols[ci % cols.length];
        ctx.globalAlpha = 0.85;
        if (ci % 3 === 0) {
          ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
        } else {
          cbRoundRect(ctx, -11, -5.5, 22, 11, 4); ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    })();
    var mx = 540, my = 196, mr = 88;
    /* 리본 꼬리 */
    ctx.save();
    ctx.translate(mx, my + mr - 18);
    ctx.fillStyle = '#f08a1c';
    ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(-10, 0); ctx.lineTo(-20, 54); ctx.lineTo(-42, 34); ctx.lineTo(-64, 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffa93a';
    ctx.beginPath(); ctx.moveTo(52, 0); ctx.lineTo(10, 0); ctx.lineTo(20, 54); ctx.lineTo(42, 34); ctx.lineTo(64, 48); ctx.closePath(); ctx.fill();
    ctx.restore();
    /* 점선 링 */
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, mr + 18, 0, Math.PI * 2);
    ctx.setLineDash([10, 12]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(245,158,11,.5)';
    ctx.stroke();
    ctx.restore();
    /* 메달 본체 */
    ctx.save();
    ctx.shadowColor = 'rgba(150,90,10,.35)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    var ringG = ctx.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr);
    ringG.addColorStop(0, '#fff6c8');
    ringG.addColorStop(0.45, '#ffc94a');
    ringG.addColorStop(1, '#dd8f0c');
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fillStyle = ringG; ctx.fill();
    ctx.restore();
    var faceG = ctx.createRadialGradient(mx - mr * 0.35, my - mr * 0.4, 4, mx, my, mr * 0.92);
    faceG.addColorStop(0, '#fffdf2');
    faceG.addColorStop(0.55, '#ffecb2');
    faceG.addColorStop(1, '#ffd070');
    ctx.beginPath(); ctx.arc(mx, my, mr - 12, 0, Math.PI * 2);
    ctx.fillStyle = faceG; ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(190,120,10,.4)';
    ctx.stroke();
    /* 메달 속 그림: 돈줍는 곰돌이는 스프라이트, 나머지는 등급 이모지 */
    var drewBear = false;
    if (data.kind === 'coin-bear' && cbArt.spriteOk && cbArt.sprite) {
      try {
        ctx.save();
        ctx.beginPath(); ctx.arc(mx, my, mr - 18, 0, Math.PI * 2); ctx.clip();
        var sprH = (mr - 6) * 1.62;
        var sprW = sprH * (500 / 629);
        ctx.drawImage(cbArt.sprite, mx - sprW / 2, my + (mr - 22) - sprH, sprW, sprH);
        ctx.restore();
        drewBear = true;
      } catch (e) { drewBear = false; }
    }
    if (!drewBear) {
      ctx.fillStyle = '#5b3000';
      ctx.font = '800 92px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      try { ctx.fillText(data.badge || data.emoji || '⭐', mx, my + 6); } catch (e) { /* ignore */ }
    }
    /* 유리 광택 */
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mx - mr * 0.32, my - mr * 0.46, mr * 0.42, mr * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fill();
    ctx.restore();
    /* 반짝 별 3개 */
    var starPts = [[mx - mr - 30, my - mr + 6, 16], [mx + mr + 30, my - mr + 26, 12], [mx + mr + 46, my + 30, 9]];
    for (var si = 0; si < starPts.length; si++) {
      var sx0 = starPts[si][0], sy0 = starPts[si][1], sr0 = starPts[si][2];
      ctx.save();
      ctx.translate(sx0, sy0);
      ctx.beginPath();
      for (var k = 0; k < 8; k++) {
        var an = k * Math.PI / 4;
        var rr = k % 2 ? sr0 * 0.36 : sr0;
        if (k === 0) ctx.moveTo(Math.cos(an) * rr, Math.sin(an) * rr);
        else ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = si === 0 ? '#ffc93c' : '#ffd977';
      ctx.fill();
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    /* 브랜드 키커 */
    ctx.fillStyle = '#a0661a';
    ctx.font = '700 34px ' + FONT;
    ctx.fillText('돈줍는날 · 무료 웹게임·테스트', S / 2, 348);
    /* 게임 이름 */
    ctx.fillStyle = '#7a4a12';
    ctx.font = '800 44px ' + FONT;
    var gameLines = cardWrapLines(ctx, data.game, 820, 2);
    var gy = 410 - (gameLines.length - 1) * 24;
    for (var gi = 0; gi < gameLines.length; gi++) {
      ctx.fillText(gameLines[gi], S / 2, gy + gi * 52);
    }
    var y = gy + (gameLines.length - 1) * 52 + 66;
    /* 구분선 */
    ctx.beginPath();
    ctx.moveTo(400, y); ctx.lineTo(680, y);
    ctx.lineWidth = 4; ctx.strokeStyle = '#f0d9ae'; ctx.stroke();
    y += 46;
    /* 결과 타이틀 */
    ctx.fillStyle = '#3c2408';
    ctx.font = '800 86px ' + FONT;
    var tLines = cardWrapLines(ctx, data.title, 860, 2);
    var titleY = tLines.length > 1 ? Math.min(y + 20, 600) : y + 40;
    for (var ti = 0; ti < tLines.length; ti++) ctx.fillText(tLines[ti], S / 2, titleY + ti * 98);
    var afterTitle = titleY + (tLines.length - 1) * 98 + 106;
    /* 점수 */
    if (data.score) {
      ctx.fillStyle = '#b45309';
      ctx.font = '800 64px ' + FONT;
      var sLines = cardWrapLines(ctx, data.score, 860, 2);
      for (var si = 0; si < sLines.length; si++) ctx.fillText(sLines[si], S / 2, afterTitle + si * 74);
      afterTitle += (sLines.length - 1) * 74 + 92;
    }
    /* 한 줄 요약 */
    if (data.line) {
      ctx.fillStyle = '#6b5236';
      ctx.font = '600 36px ' + FONT;
      var lLines = cardWrapLines(ctx, data.line, 840, 3);
      for (var li = 0; li < lLines.length; li++) ctx.fillText(lLines[li], S / 2, afterTitle + li * 50);
    }
    /* 하단 브랜드 띠 */
    var py = 866;
    cbRoundRect(ctx, 130, py, 820, 92, 46);
    ctx.fillStyle = '#5c3a0c';
    ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.font = '800 36px ' + FONT;
    ctx.fillText('돈줍는날 · todayevent.github.io/quiz/', S / 2, py + 48);
    ctx.fillStyle = '#9a7b4f';
    ctx.font = '700 28px ' + FONT;
    ctx.fillText('무로그인 이벤트 · 최저가 핫딜 · 생활 계산기 · ' + data.hint, S / 2, 1000);
    return canvas;
  }

  function cardFileName(kind) {
    var d = new Date();
    function p2(n) { return n < 10 ? '0' + n : '' + n; }
    return 'donjup-card-' + kind + '-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '.png';
  }

  function triggerBlobDownload(blob, filename) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e) { /* ignore */ }
        try { URL.revokeObjectURL(url); } catch (e2) { /* ignore */ }
      }, 1600);
      return true;
    } catch (e) { return false; }
  }

  function saveResultCard(kind, btn) {
    var canvas = buildResultCard(kind);
    if (!canvas) { showToast('카드 이미지를 만들지 못했어요'); return; }
    if (btn) btn.classList.add('is-busy');
    var data = cardData(kind) || { title: '', score: '' };
    var filename = cardFileName(kind);
    var shareText = '돈줍는날 결과 카드 — ' + data.title + (data.score ? ' · ' + data.score : '') + '\n' + PROMO_LINE;
    function done() { if (btn) btn.classList.remove('is-busy'); }
    function handleBlob(blob) {
      if (!blob) { done(); showToast('카드 이미지를 만들지 못했어요. 다시 눌러 주세요'); return; }
      var file = null;
      try { file = new File([blob], filename, { type: 'image/png' }); } catch (e) { file = null; }
      var canShareFile = false;
      try {
        if (file && navigator.canShare && navigator.share) canShareFile = navigator.canShare({ files: [file] });
      } catch (e) { canShareFile = false; }
      if (canShareFile) {
        navigator.share({ files: [file], title: '돈줍는날 결과 카드', text: shareText }).then(function () {
          done();
          showToast('결과 카드를 공유했어요!');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') { done(); return; }
          var ok = triggerBlobDownload(blob, filename);
          done();
          showToast(ok ? '카드 이미지(PNG 1080×1080)를 저장했어요' : '카드 저장이 안 됐어요. 길게 눌러 저장해 주세요');
        });
      } else {
        var ok = triggerBlobDownload(blob, filename);
        done();
        showToast(ok ? '카드 이미지(PNG 1080×1080)를 저장했어요' : '카드 저장이 안 됐어요. 길게 눌러 저장해 주세요');
      }
    }
    try {
      if (canvas.toBlob) canvas.toBlob(handleBlob, 'image/png');
      else {
        var url = canvas.toDataURL('image/png');
        var a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click();
        setTimeout(function () { try { document.body.removeChild(a); } catch (e) { /* ignore */ } }, 1200);
        done();
        showToast('카드 이미지(PNG 1080×1080)를 저장했어요');
      }
    } catch (e) {
      done();
      showToast('카드 이미지를 만들지 못했어요');
    }
  }

  /* ---------------- 탭 전환 ---------------- */
  var TAB_NAMES = ['escape-bear', 'spot-cafe', 'coin-bear', 'type', 'grade', 'common', 'color', 'psych', 'abscolor', 'reaction', 'timer10', 'num25', 'nummem'];

  function selectTab(name, updateHash) {
    if (TAB_NAMES.indexOf(name) < 0) name = 'type';
    if (activeTab === 'color' && name !== 'color') pauseColor();
    if (activeTab === 'coin-bear' && name !== 'coin-bear') cbPause();
    if (activeTab === 'spot-cafe' && name !== 'spot-cafe') scPause();
    if (activeTab === 'escape-bear' && name !== 'escape-bear') ebPause();
    if (activeTab === 'reaction' && name !== 'reaction') rxAbortWait();
    if (activeTab === 'timer10' && name !== 'timer10' && tm.playing) tmCancel();
    if (activeTab === 'num25' && name !== 'num25' && num.playing) numCancel();
    if (activeTab === 'nummem' && name !== 'nummem' && mem.playing) memCancel();
    activeTab = name;
    TAB_NAMES.forEach(function (t) {
      var tab = $('tab-' + t);
      var panel = $('panel-' + t);
      var on = t === name;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
      panel.hidden = !on;
    });
    if (name === 'color' && color.playing && color.paused) resumeColorTimer();
    if (name === 'coin-bear' && cb.playing && cb.paused) cbResume();
    if (name === 'coin-bear' && !cb.playing) cbResetPreview();
    if (name === 'spot-cafe' && sc.playing && sc.paused) scResume();
    if (name === 'escape-bear' && eb.playing && eb.paused) ebResume();
    if (name === 'reaction' && rx.playing && rx.state === 'idle') rxStateWait();
    syncAffiliates();
    if (updateHash) {
      try {
        history.replaceState(null, '', '#' + name);
      } catch (e) { /* file:// or sandboxed */ }
      /* 타일·탭 버튼을 누르면 열린 패널 상단이 화면 맨 위로 오도록 스크롤 */
      scrollToPanel('panel-' + name);
    }
  }

  function init() {
    buildTypeGrid();
    renderRecordBoard();
    initResultCelebration();

    $('typeStart').addEventListener('click', startType);
    $('typeRetry').addEventListener('click', startType);
    $('typeTakeAgain').addEventListener('click', startType);
    $('typeShare').addEventListener('click', function () {
      var text = buildTypeShareText();
      if (text) shareOrCopy(text);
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

    $('colorStart').addEventListener('click', startColor);
    $('colorRetry').addEventListener('click', startColor);
    $('colorShare').addEventListener('click', function () { shareOrCopy(buildColorShareText()); });

    $('psychStart').addEventListener('click', startPsych);
    $('psychRetry').addEventListener('click', startPsych);
    $('psychShare').addEventListener('click', function () { shareOrCopy(buildPsychShareText()); });

    $('mcStart').addEventListener('click', startMc);
    $('mcRetry').addEventListener('click', startMc);
    $('mcSubmit').addEventListener('click', submitMc);
    $('mcNext').addEventListener('click', nextMc);
    $('mcShare').addEventListener('click', function () { shareOrCopy(buildMcShareText()); });
    ['mcR', 'mcG', 'mcB'].forEach(function (id) {
      $(id).addEventListener('input', updateMcPreview);
    });

    $('rxStart').addEventListener('click', startRx);
    $('rxRetry').addEventListener('click', startRx);
    $('rxZone').addEventListener('click', rxTick);
    $('rxZone').addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); rxTick(); }
    });
    $('rxShare').addEventListener('click', function () { shareOrCopy(buildRxShareText()); });

    $('tmStart').addEventListener('click', startTm);
    $('tmRetry').addEventListener('click', startTm);
    $('tmStop').addEventListener('click', stopTm);
    $('tmShare').addEventListener('click', function () { shareOrCopy(buildTmShareText()); });

    $('numStart').addEventListener('click', startNum);
    $('numRetry').addEventListener('click', startNum);
    $('numShare').addEventListener('click', function () { shareOrCopy(buildNumShareText()); });

    $('memStart').addEventListener('click', startMem);
    $('memRetry').addEventListener('click', startMem);
    $('memQuit').addEventListener('click', function () { if (mem.playing) finishMem(false); });
    $('memShare').addEventListener('click', function () { shareOrCopy(buildMemShareText()); });
    $('memPad').addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== this && !(t.getAttribute && t.getAttribute('data-key'))) t = t.parentNode;
      if (t && t.getAttribute && t.getAttribute('data-key')) memKey(t.getAttribute('data-key'));
    });

    /* 🐻 돈줍는 곰돌이 */
    cbLoadArt();
    $('cbStart').addEventListener('click', startCb);
    $('cbRetry').addEventListener('click', startCb);
    $('cbShare').addEventListener('click', function () { shareOrCopy(buildCbShareText()); });
    $('cbSound').addEventListener('click', cbToggleSound);
    cbBindCanvas();
    window.addEventListener('resize', function () { if (activeTab === 'coin-bear') cbResize(); });
    window.addEventListener('keydown', cbKeyDown);
    window.addEventListener('keyup', cbKeyUp);
    window.addEventListener('blur', function () { cb.keyLeft = false; cb.keyRight = false; });

    /* 🔍 곰돌이 틀린그림 찾기 (1~10단계 스테이지) */
    $('scStageMap').addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== this && !(t.getAttribute && t.getAttribute('data-sc-stage'))) t = t.parentNode;
      if (!t || !t.getAttribute) return;
      var idx = Number(t.getAttribute('data-sc-stage'));
      if (isNaN(idx)) return;
      if (idx < SC_STAGES.length && scStageUnlocked(idx)) { scStart(idx); return; }
      if (idx < SC_STAGES.length) showToast('이전 단계를 먼저 클리어하면 열려요!');
      else showToast((idx + 1) + '단계는 다음 업데이트에서 열려요!');
    });
    $('scRetry').addEventListener('click', function () { scStart(sc.stage); });
    $('scNext').addEventListener('click', function () { scStart(sc.stage + 1); });
    $('scStagesBtn').addEventListener('click', scBackToMap);
    $('scMapBtn').addEventListener('click', scBackToMap);
    $('scShare').addEventListener('click', function () { shareOrCopy(buildScShareText()); });
    $('scHint').addEventListener('click', scHint);
    $('scSound').addEventListener('click', scSoundToggle);
    ['scZoom1', 'scZoom15', 'scZoom2'].forEach(function (id) {
      var zb = $(id);
      if (zb) zb.addEventListener('click', function () { scSetZoom(Number(zb.getAttribute('data-sc-zoom')), false); });
    });
    scBindTap($('scInnerA'));
    scBindTap($('scInnerB'));
    window.addEventListener('resize', function () { if (activeTab === 'spot-cafe' && sc.playing) scResize(); });

    /* 🔐 곰돌이 방탈출 (1~10단계 스테이지) */
    $('ebStageMap').addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== this && !(t.getAttribute && t.getAttribute('data-eb-stage'))) t = t.parentNode;
      if (!t || !t.getAttribute) return;
      var idx = Number(t.getAttribute('data-eb-stage'));
      if (isNaN(idx)) return;
      if (idx < EB_STAGES.length && ebStageUnlocked(idx)) { ebStart(idx); return; }
      if (idx < EB_STAGES.length) showToast('이전 단계를 먼저 클리어하면 열려요!');
      else showToast((idx + 1) + '단계는 다음 업데이트에서 열려요!');
    });
    $('ebRetry').addEventListener('click', function () { ebStart(eb.stage); });
    $('ebNext').addEventListener('click', function () { ebStart(eb.stage + 1); });
    $('ebStagesBtn').addEventListener('click', ebBackToMap);
    $('ebMapBtn').addEventListener('click', ebBackToMap);
    $('ebShare').addEventListener('click', function () { shareOrCopy(buildEbShareText()); });
    $('ebHint').addEventListener('click', ebHint);
    $('ebSound').addEventListener('click', ebSoundToggle);
    $('ebClueClose').addEventListener('click', ebCloseInspect);
    $('ebVaultClose').addEventListener('click', ebCloseVault);
    $('ebScene').addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== this) {
        if (t.getAttribute) {
          if (t.getAttribute('data-eb-spot')) { ebTapSpot(t.getAttribute('data-eb-spot')); return; }
          if (t.classList && (t.classList.contains('eb-inspect') || t.classList.contains('eb-vault'))) return;
        }
        t = t.parentNode;
      }
      ebMissTap(e);
    });
    $('ebKeypad').addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== this && !(t.getAttribute && t.getAttribute('data-eb-key'))) t = t.parentNode;
      if (t && t.getAttribute && t.getAttribute('data-eb-key')) ebVaultKey(t.getAttribute('data-eb-key'));
    });
    window.addEventListener('resize', function () { if (activeTab === 'escape-bear' && eb.open === 'inspect' && eb.inspectSpot) ebZoomBg(eb.inspectSpot); });

    /* 🖼️ 결과 카드 이미지 저장 (1080×1080 PNG) — 모든 결과 화면 공통 */
    ensureCardLogo();
    var cardBtns = document.querySelectorAll('.card-btn[data-card]');
    for (var ci = 0; ci < cardBtns.length; ci++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          saveResultCard(btn.getAttribute('data-card'), btn);
        });
      })(cardBtns[ci]);
    }

    /* 기록 초기화 — alert/confirm 없이 두 번 눌러 확인 */
    var resetTimer = null;
    $('recordReset').addEventListener('click', function () {
      var btn = $('recordReset');
      if (btn.classList.contains('is-armed')) {
        btn.classList.remove('is-armed');
        btn.textContent = '기록 초기화';
        if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
        clearQuestionStore();
        renderRecordBoard();
        showToast('기록을 모두 지웠어요');
        return;
      }
      btn.classList.add('is-armed');
      btn.textContent = '한 번 더 누르면 초기화';
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () {
        btn.classList.remove('is-armed');
        btn.textContent = '기록 초기화';
        resetTimer = null;
      }, 3000);
    });

    initRecordToggle();
    initQuizCatChips();

    var tabButtons = document.querySelectorAll('.quiz-tab');
    for (var i = 0; i < tabButtons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          selectTab(btn.getAttribute('data-quiz-tab'), true);
        });
        btn.addEventListener('keydown', function (e) {
          var idx = TAB_NAMES.indexOf(btn.getAttribute('data-quiz-tab'));
          var nextIdx = -1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % TAB_NAMES.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx + TAB_NAMES.length - 1) % TAB_NAMES.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = TAB_NAMES.length - 1;
          if (nextIdx < 0) return;
          e.preventDefault();
          var nextName = TAB_NAMES[nextIdx];
          selectTab(nextName, true);
          try { $('tab-' + nextName).focus({ preventScroll: true }); }
          catch (e) { $('tab-' + nextName).focus(); }
        });
      })(tabButtons[i]);
    }

    var initial = 'type';
    var hasHashTab = false;
    var sharedType = null;
    try {
      var typeParam = '';
      if (window.URLSearchParams) {
        typeParam = (new URLSearchParams(location.search).get('type') || '').toUpperCase();
      } else if (/[?&]type=([A-Za-z]{4})/.test(location.search)) {
        typeParam = RegExp.$1.toUpperCase();
      }
      if (TYPES[typeParam]) sharedType = typeParam;
      var hashName = (location.hash || '').replace(/^#/, '');
      if (hashName === 'quiz') hashName = 'common';
      if (TAB_NAMES.indexOf(hashName) >= 0) { initial = hashName; hasHashTab = true; }
    } catch (e) { /* ignore */ }
    selectTab(initial, false);
    if (hasHashTab) scrollToPanel('panel-' + initial);
    if (sharedType) showSharedType(sharedType);
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace(/^#/, '');
      if (h === 'quiz') h = 'common';
      if (TAB_NAMES.indexOf(h) < 0) return;
      selectTab(h, false);
      scrollToPanel('panel-' + h);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (activeTab === 'color') pauseColor();
        if (activeTab === 'coin-bear') cbPause();
        if (activeTab === 'spot-cafe') scPause();
        if (activeTab === 'escape-bear') ebPause();
      } else if (activeTab === 'color' && color.playing && color.paused) {
        resumeColorTimer();
      } else if (activeTab === 'coin-bear' && cb.playing && cb.paused) {
        cbResume();
      } else if (activeTab === 'spot-cafe' && sc.playing && sc.paused) {
        scResume();
      } else if (activeTab === 'escape-bear' && eb.playing && eb.paused) {
        ebResume();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
