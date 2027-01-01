# 돈줍는날

로그인 없이 참여할 수 있는 무로그인 퀴즈·단순응모·투표·서명·설문 이벤트를 마감 빠른 순으로 정리하는 공개 큐레이션 사이트입니다. 무로그인 퀴즈와 단순응모 이벤트를 특히 앞세워 소개합니다.

- 사이트: <https://todayevent.github.io/>
- 저장소: <https://github.com/todayevent/todayevent.github.io>

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 메인 페이지. `events.json`을 읽어 한국 시간 기준 D-day를 실시간 계산하고 마감순으로 정렬합니다. 검색 크롤러용 정적 목록도 함께 들어 있습니다. |
| `events.json` | 공개 이벤트 데이터(JSON 배열). 일상 업데이트는 주로 이 파일을 수정합니다. |
| `about.html` | 사이트 소개 |
| `privacy.html` | 개인정보 처리 안내 |
| `guide/index.html`, `guide/*.html`, `guide/guide.css` | 꿀팁 가이드 허브·아티클·스타일 |
| `hotdeal/index.html`, `hotdeal/hotdeal.css` | 핫딜·특가 페이지(`/hotdeal/`)와 스타일. 상단 토스쇼핑 제휴 바로가기 2개는 HTML에 고정 |
| `hotdeal/deals.json` | 핫딜 상품 데이터(JSON). 검증된 상품만 추가하며, 비어 있으면 준비 중 안내를 표시합니다 |
| `sitemap.xml`, `robots.txt` | 검색엔진 색인용 파일 |
| `rss.xml` | 네이버 서치어드바이저 제출용 RSS 2.0 피드(메인·핫딜·계산기·꿀팁 가이드 전체). `build.py`가 자동 생성합니다 |
| `build.py` | `events.json` 기준으로 `index.html`의 정적 초기 목록과 요약 숫자를 다시 만들고, `rss.xml`을 최신 가이드·이벤트 기준으로 다시 생성하는 보조 스크립트 |
| `assets/banner.png` | 사이트 대표 일러스트 원본 (돈비 맞으며 동전 줍는 곰돌이, 1200×351). 2027-01-01 홈 상단 중복 배너 제거로 화면에는 쓰지 않고 원본만 보관(OG 이미지는 `assets/logo-512.png`) |
| `assets/icon.png` | 사이트 아이콘 (헤더 로고·파비콘, 256×256, 곰돌이 로고) |
| `assets/logo-192.png` · `assets/logo-512.png` | PWA 매니페스트 아이콘 (192×192 · 512×512, 곰돌이 로고) |
| `assets/favicon-32.png` · `assets/favicon.ico` | 파비콘 (32×32 PNG · 16/32/48 ICO) |
| `assets/apple-touch-icon.png` | iOS 홈 화면 아이콘 (180×180, 곰돌이 로고) |
| `favicon.svg` | 간단 곰돌이 얼굴 SVG 아이콘 |
| `.nojekyll` | GitHub Pages 정적 파일 그대로 서비스 |

## `events.json` 형식

최상위는 이벤트 객체의 배열입니다.

```json
{
  "id": "edu-youth",
  "title": "청년의 오늘이 더 빛날 수 있도록",
  "organizer": "교육부·다음",
  "category": "단순응모",
  "prize": "투썸 아메리카노",
  "winners": "100명",
  "deadline": "2026-12-27",
  "deadlineLabel": "12월 27일(일) 마감",
  "announceDate": "12/31",
  "url": "https://campaign.daum-kg.net/shineyouth/",
  "note": "청년정책을 1가지 이상 확인하고 이름·연락처로 참여",
  "updatedAt": "2026-12-27"
}
```

| 필드 | 형식 | 설명 |
| --- | --- | --- |
| `id` | 문자열 | 고유 ID (영문·하이픈) |
| `title` | 문자열 | 이벤트명 |
| `organizer` | 문자열 | 주최 기관·기업 |
| `category` | 문자열 | `퀴즈` / `단순응모` / `투표` / `서명` / `설문` 중 하나 |
| `prize` | 문자열 | 경품·혜택 |
| `winners` | 문자열 | 당첨 인원 |
| `deadline` | `YYYY-MM-DD` 또는 `null` | 마감일. `null`이면 상시·진행으로 표시 |
| `deadlineLabel` | 문자열 | 화면 표시용 마감일 문구 |
| `announceDate` | 문자열 | 발표일 또는 발표 방법 (`12/31`, `1/8 11시`, `문자`, `1월호` 등) |
| `url` | 문자열 | 공식 참여 페이지 URL |
| `note` | 문자열 | 공개 참여 방법 한 줄 메모 |
| `updatedAt` | `YYYY-MM-DD` | 정보 갱신일 |

## `hotdeal/deals.json` 형식

최상위는 갱신일과 상품 배열입니다. 가격·할인율·제휴 링크는 직접 확인한 값만 적습니다(지어낸 값 금지).

```json
{
  "updatedAt": "2026-12-28",
  "deals": [
    {
      "id": "coupang-goldbox-001",
      "title": "상품명",
      "category": "가전/디지털",
      "source": "쿠팡 골드박스",
      "badge": "골드박스",
      "price": "19,900원",
      "originalPrice": "39,900원",
      "discount": "50%",
      "note": "한 줄 소개",
      "url": "https://link.coupang.com/a/...",
      "verifiedAt": "2026-12-28",
      "deadline": "2026-12-28"
    }
  ]
}
```

| 필드 | 형식 | 설명 |
| --- | --- | --- |
| `id` | 문자열 | 고유 ID (영문·하이픈) |
| `title` | 문자열 | 상품명 |
| `category` | 문자열 | `가전/디지털` / `생활/주방` / `식품` / `뷰티` 중 하나 |
| `source` | 문자열 | 판매처·채널 이름 (선택) |
| `badge` | 문자열 | 짧은 강조 배지 (선택, 예: `골드박스`) |
| `price` | 문자열 | 확인 시점 판매가 (선택) |
| `originalPrice` | 문자열 | 정가·원가 (선택) |
| `discount` | 문자열 | 표시용 할인율 (선택) |
| `note` | 문자열 | 한 줄 소개 (선택) |
| `url` | 문자열 | 검증된 제휴 링크 (필수) |
| `verifiedAt` | `YYYY-MM-DD` | 가격·링크 확인일 (선택) |
| `deadline` | `YYYY-MM-DD` | 특가 종료일 (선택) |

`deals`가 비어 있으면 `/hotdeal/`에는 준비 중 안내가 표시되고, 상단의 토스쇼핑 제휴 바로가기 2개(선착순 특가·최저가 보상)만 노출됩니다.

## 업데이트 방법

1. `events.json`에 이벤트를 추가·수정·삭제합니다.
2. (선택) `python3 build.py`를 실행하면 `index.html`의 정적 초기 목록과 요약 숫자가 현재 한국 날짜 기준으로 다시 생성되고, `rss.xml`(RSS 2.0, KST +0900)도 메인·`/hotdeal/`·`/calc/`·`guide/*.html` 전체를 읽어 함께 최신화됩니다. 실행하지 않아도 브라우저에서 JavaScript가 `events.json`을 불러와 실시간으로 목록을 갱신합니다.
3. 변경 사항을 커밋하고 `main` 브랜치에 푸시하면 GitHub Pages에 반영됩니다.

## 공개 원칙

- 이벤트의 제목·주최·경품·당첨 인원·마감일·발표일·공식 URL 등 **공개 정보만** 게재합니다.
- 개인 이름, 연락처, 이메일, 개인별 응모·당첨 여부 등은 이 저장소와 사이트에 포함하지 않습니다.
- 각 이벤트의 마감·당첨 조건·경품 내용은 공식 페이지 기준이며 변경될 수 있습니다.
