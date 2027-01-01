#!/usr/bin/env python3
"""events.json(간편 응모 이벤트)과 high-winner.json(앱·로그인 500+ 이벤트)을 기준으로
index.html의 정적 목록(검색 노출용)과 요약 숫자를 갱신합니다.

사용법:
    python3 build.py

브라우저에서는 index.html이 events.json을 읽어 D-day를 실시간으로 다시 계산하므로,
events.json만 갱신해도 사이트 내용은 바로 바뀝니다. 이 스크립트는 JavaScript 없이
페이지를 읽는 검색 크롤러를 위한 초기 HTML 스냅샷을 최신 상태로 맞출 때 실행합니다.
"""
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from html import escape, unescape
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
EVENTS_PATH = ROOT / "events.json"
HIGH_WINNER_PATH = ROOT / "high-winner.json"
COUPONS_PATH = ROOT / "coupons.json"
ALWAYS_POINTS_PATH = ROOT / "always-points.json"
CVS_PATH = ROOT / "cvs.json"
CVS_INDEX_PATH = ROOT / "cvs" / "index.html"
SALES_PATH = ROOT / "sales.json"
SALE_INDEX_PATH = ROOT / "sale" / "index.html"
BANK_RATES_PATH = ROOT / "bank" / "rates.json"
BANK_INDEX_PATH = ROOT / "bank" / "index.html"
BANK_CARDS_PATH = ROOT / "bank" / "cards.json"
BANK_MVNO_PATH = ROOT / "bank" / "mvno.json"
SITEMAP_PATH = ROOT / "sitemap.xml"
INDEX_PATH = ROOT / "index.html"
RSS_PATH = ROOT / "rss.xml"
KST = timezone(timedelta(hours=9))

SITE_URL = "https://todayevent.github.io/"
RSS_URL = SITE_URL + "rss.xml"
SITE_NAME = "돈줍는날"
RSS_CHANNEL_DESC = (
    "오늘 안 챙기면 손해! 이벤트·파격 핫딜·브랜드 세일·편의점 1+1·재테크(특판·카드·알뜰폰)·꿀팁 가이드·생활 계산기·게임 10종을 "
    "공식 출처로 확인해 매일 정리하는 돈줍는날입니다."
)
RSS_ALTERNATE_LINK = (
    '<link rel="alternate" type="application/rss+xml" title="돈줍는날" '
    'href="https://todayevent.github.io/rss.xml" />'
)


def days_left(deadline, today):
    if not deadline:
        return None
    y, m, d = map(int, deadline.split("-"))
    return (datetime(y, m, d, tzinfo=timezone.utc).date() - today).days


def is_ended(ev, today):
    """종료 여부: 마감일이 지났거나(status=ended는 마감일 없는 항목용 보완).
    종료 항목은 삭제하지 않고 '종료' 칩/섹션에서만 보여 준다."""
    d = days_left(ev.get("deadline"), today)
    if d is not None:
        return d < 0
    return str(ev.get("status") or "").lower() == "ended"


def badge_for(ev, d):
    if str(ev.get("status") or "").lower() == "ended" and (d is None or d < 0):
        return "closed", "종료"
    if not ev.get("deadline"):
        if "deadline" in ev and ev.get("deadline") is None:
            return "undated", "상시·진행"
        return "undated", "마감일 미정"
    if d < 0:
        return "closed", "종료"
    if d == 0:
        return "today", "오늘 마감"
    if d <= 3:
        return "soon", f"D-{d}"
    return "normal", f"D-{d}"


def action_label(d, ev=None):
    ended = d is not None and d < 0
    if not ended and d is None and ev is not None:
        ended = str(ev.get("status") or "").lower() == "ended"
    return "바로가기" if ended else "참여"


def announce_label(value):
    value = str(value or "").strip()
    if not value:
        return "미정"
    if value == "문자":
        return "문자 안내"
    if value.endswith(" 문자"):
        return value[:-3] + " · 문자"
    return value


def esc(value):
    return escape(str(value or ""), quote=True)


def sort_key(ev, today):
    # Buckets: 0 = ongoing (d >= 0), 1 = undated, 2 = ended (d < 0 or status=ended).
    # Ended events always sit at the very bottom, most recently ended first.
    d = days_left(ev.get("deadline"), today)
    if is_ended(ev, today):
        return (2, -(d if d is not None else -99999), ev.get("title", ""))
    if d is None:
        return (1, 0, ev.get("title", ""))
    return (0, d, ev.get("title", ""))


# 쿠팡 파트너스 골드박스 728×90 배너. 공정위 필수 문구를 배너 박스 안에 함께 붙여 둔다.
# index.html 스크립트(render)와 같은 규칙으로 첫 페이지 이벤트 5번째 행 바로 뒤에 1개만 넣는다(20개씩 페이지).
COUPANG_BANNER_HTML = (
    '      <section class="coupang-deals coupang-inline" aria-label="쿠팡 파트너스 골드박스 특가 배너">\n'
    '        <a href="https://link.coupang.com/a/jOMHn3wBa0" target="_blank" rel="sponsored noopener" referrerpolicy="unsafe-url"><img src="https://ads-partners.coupang.com/banners/1072985?trackingCode=AF2507357&subId=&traceId=V0-301-969b06e95b87326d-I1072985&w=728&h=90" alt="쿠팡 골드박스 특가 보기"></a>\n'
    '        <p class="coupang-note">✱ 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>\n'
    '      </section>'
)
BANNER_AFTER_ROW = 5
PAGE_SIZE = 20

# 상단 8탭 내비게이션 최종 순서(2026-12-31 확정).
# 1줄: 이벤트 · 핫딜 · 세일 · 편의점(/cvs/) / 2줄: 재테크(/bank/) · 꿀팁 · 계산기 · 테스트.
# 🗓️ 캘린더는 8탭에서 내려 / 상단 보조 링크와 전 코너 하단 '이어서 보기' 바에 둔다(삭제 금지).
# build.py는 이벤트 목록·요약 숫자만 다시 쓰므로 내비게이션은 그대로 남아야 한다.
# 4칸 × 2줄 그리드(390·320px 꽉 찬 배치)이므로 링크 중 하나라도 사라지면 빌드를 멈추고 알린다.
CALC_ICON_SVG = (
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<rect x="4" y="2.5" width="16" height="19" rx="3"/>'
    '<rect x="7.5" y="5.5" width="9" height="4" rx="1"/>'
    '<circle cx="9" cy="13.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="12" cy="13.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="15" cy="13.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="9" cy="17.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="12" cy="17.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="15" cy="17.5" r=".9" fill="currentColor" stroke="none"/></svg>'
)
NAV_LINKS = (
    'href="/" aria-current="page"><span class="nav-ico" aria-hidden="true">🎁</span>이벤트</a>',
    'href="/hotdeal/"><span class="nav-ico" aria-hidden="true">🔥</span>핫딜</a>',
    'href="/sale/"><span class="nav-ico" aria-hidden="true">🏷️</span>세일</a>',
    'href="/cvs/"><span class="nav-ico" aria-hidden="true">🏪</span>편의점</a>',
    'href="/bank/"><span class="nav-ico" aria-hidden="true">💰</span>재테크</a>',
    'href="/guide/"><span class="nav-ico" aria-hidden="true">💡</span>꿀팁</a>',
    f'href="/calc/"><span class="nav-ico" aria-hidden="true">{CALC_ICON_SVG}</span>계산기</a>',
    'href="/quiz/"><span class="nav-ico" aria-hidden="true">🎮</span>게임</a>',
)


def assert_eight_tab_nav(html):
    for link in NAV_LINKS:
        if link not in html:
            raise SystemExit(f"index.html is missing the 8-tab nav link: {link[:60]}")


# 메인 이벤트 탭 안의 3개 서브탭(간편 응모 | 앱·로그인 500+ | 쿠폰·포인트).
# build.py는 목록만 다시 쓰므로 서브탭과 패널 골격은 그대로 남아야 한다.
SUBTAB_MARKERS = (
    'data-subtab="cut">간편 응모</button>',
    'data-subtab="hw" tabindex="-1">앱·로그인 500+</button>',
    'data-subtab="coupon" tabindex="-1">쿠폰·포인트</button>',
    'id="panelCut"',
    'id="panelHw"',
    'id="panelCoupon"',
)


def assert_event_subtabs(html):
    for marker in SUBTAB_MARKERS:
        if marker not in html:
            raise SystemExit(f"index.html is missing the event sub-tab marker: {marker}")


# 전 페이지 공통 공유 자산(assets/share-bar.css, assets/share-bar.js).
# 상단 공유·링크 복사 바는 제거되었고, 각 이벤트·핫딜 카드의 개별 [공유] 버튼과 토스트만
# 이 자산을 사용한다. build.py는 혹시 상단 바가 다시 들어오면 지우고, CSS/JS 링크는 유지한다(멱등).
SHARE_BAR_START = "<!-- SHARE_BAR_START -->"
SHARE_BAR_BLOCK_RE = re.compile(r"\n[ \t]*<!-- SHARE_BAR_START -->.*?<!-- SHARE_BAR_END -->\n", re.S)
SHARE_BAR_CSS = '<link rel="stylesheet" href="/assets/share-bar.css">'
SHARE_BAR_JS = '<script src="/assets/share-bar.js" defer></script>'


def ensure_share_bar(html):
    if not (ROOT / "assets/share-bar.css").exists() or not (ROOT / "assets/share-bar.js").exists():
        raise SystemExit("assets/share-bar.css or assets/share-bar.js is missing")
    html = SHARE_BAR_BLOCK_RE.sub("", html)
    if SHARE_BAR_START in html or "data-share-bar" in html:
        raise SystemExit("index.html still contains the removed top share bar")
    if SHARE_BAR_CSS not in html:
        html = html.replace("</head>", SHARE_BAR_CSS + "\n</head>", 1)
    if SHARE_BAR_JS not in html:
        html = html.replace("</body>", SHARE_BAR_JS + "\n</body>", 1)
    if SHARE_BAR_CSS not in html or SHARE_BAR_JS not in html:
        raise SystemExit("index.html is missing the share assets link")
    return html


# 네이버 서치어드바이저 HTML 인증 메타 태그(구글 인증 태그 바로 아래).
GOOGLE_VERIFICATION_META = '<meta name="google-site-verification" content="AqbaOCsPT1JjDfMwFLn4PfGN-3UmJYy6llRPB5SL3qw" />'
NAVER_VERIFICATION_META = '<meta name="naver-site-verification" content="bd0d36e91e203d7e8b96494fb52dc17eee239d47" />'


def ensure_naver_verification(html):
    if NAVER_VERIFICATION_META not in html:
        if GOOGLE_VERIFICATION_META not in html:
            raise SystemExit("index.html is missing the Google verification meta tag")
        html = html.replace(GOOGLE_VERIFICATION_META, GOOGLE_VERIFICATION_META + "\n" + NAVER_VERIFICATION_META, 1)
    if NAVER_VERIFICATION_META not in html:
        raise SystemExit("index.html is missing the Naver verification meta tag")
    return html


# 네이버 서치어드바이저 RSS 제출용 <link rel="alternate"> 1줄(구글 canonical 바로 아래).
def ensure_rss_alternate(html):
    if RSS_ALTERNATE_LINK not in html:
        canonical = '<link rel="canonical" href="https://todayevent.github.io/">'
        if canonical not in html:
            raise SystemExit("index.html is missing the canonical link for the RSS alternate link")
        html = html.replace(canonical, canonical + "\n" + RSS_ALTERNATE_LINK, 1)
    if RSS_ALTERNATE_LINK not in html:
        raise SystemExit("index.html is missing the RSS alternate link")
    return html


# Google Analytics 4 (gtag.js) 방문 통계. 모든 페이지 <head> 맨 위에 정확히 1회만 둔다.
GA4_ID = "G-P83LCD21WN"
GA4_SNIPPET = (
    '  <!-- Google tag (gtag.js) -->\n'
    f'  <script async src="https://www.googletagmanager.com/gtag/js?id={GA4_ID}"></script>\n'
    '  <script>\n'
    '    window.dataLayer = window.dataLayer || [];\n'
    '    function gtag(){dataLayer.push(arguments);}\n'
    "    gtag('js', new Date());\n"
    f"    gtag('config', '{GA4_ID}');\n"
    '  </script>'
)


def ensure_ga4(html):
    # 스니펫 하나에 측정 ID가 2번(src + config) 나오므로 2 = 정상, 0 = 미설치, 그 외/많으면 중복.
    gtag_count = html.count("googletagmanager.com/gtag/js?id=" + GA4_ID)
    id_count = html.count(GA4_ID)
    if gtag_count == 1 and id_count == 2:
        return html
    if id_count != 0:
        raise SystemExit("index.html has a duplicated or partial GA4 snippet")
    if "<head>" not in html:
        raise SystemExit("index.html is missing <head> for the GA4 snippet")
    html = html.replace("<head>", "<head>\n" + GA4_SNIPPET, 1)
    if html.count(GA4_ID) != 2 or html.count("googletagmanager.com/gtag/js?id=" + GA4_ID) != 1:
        raise SystemExit("GA4 snippet insertion failed")
    return html


# ---------------------------------------------------------------------------
# rss.xml (RSS 2.0, UTF-8, KST +0900) 생성
# - 메인 /, /hotdeal/, /calc/ + guide/*.html 발행 글 전체(guide/index.html 허브 제외)
# - 가이드 제목·설명·발행일은 각 글 HTML(JSON-LD Article / meta)에서 직접 읽는다.
#   새 가이드 HTML이 guide/에 추가되고 build.py가 돌면 rss.xml도 함께 최신화된다.
# ---------------------------------------------------------------------------
TITLE_RE = re.compile(r"<title>(.*?)</title>", re.S)
META_DESC_RE = re.compile(r'<meta name="description" content="([^"]*)"')
CANONICAL_RE = re.compile(r'<link rel="canonical" href="([^"]+)"')
PUBLISHED_RE = re.compile(r'<meta property="article:published_time" content="([^"]+)"')
JSONLD_RE = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
GUIDE_CARD_HREF_RE = re.compile(r'class="guide-card-link" href="([^"]+)"')
DATE_ONLY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def html_text(value):
    return unescape(value or "").strip()


def read_title(html):
    m = TITLE_RE.search(html)
    return html_text(m.group(1)) if m else ""


def read_meta_description(html):
    m = META_DESC_RE.search(html)
    return html_text(m.group(1)) if m else ""


def strip_site_suffix(title):
    return re.sub(r"\s*\|\s*" + re.escape(SITE_NAME) + r"$", "", title).strip()


def parse_date_value(value):
    """YYYY-MM-DD 또는 ISO 8601 -> (KST datetime, 시각 포함 여부)."""
    value = (value or "").strip()
    if not value:
        return None, False
    try:
        if DATE_ONLY_RE.match(value):
            y, m, d = map(int, value.split("-"))
            return datetime(y, m, d, tzinfo=KST), False
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=KST)
        return dt.astimezone(KST), True
    except ValueError:
        return None, False


def git_commit_datetime(rel_path, first=True):
    """해당 파일을 처음 추가한 커밋(또는 마지막 커밋) 시각(KST). git이 없으면 None."""
    cmd = ["git", "log"]
    if first:
        cmd.append("--diff-filter=A")
    cmd += ["--format=%ct", "--", rel_path]
    if first:
        cmd.append("--reverse")
    try:
        out = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=10, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    for token in out.stdout.split():
        if token.isdigit():
            return datetime.fromtimestamp(int(token), tz=KST)
    return None


def kst_date_only(value, fallback_date=None):
    """날짜(YYYY-MM-DD)만 있는 값 -> 그날 09:00:00 KST."""
    dt, _ = parse_date_value(value)
    if dt is None:
        dt = datetime(fallback_date.year, fallback_date.month, fallback_date.day, tzinfo=KST)
    return dt.replace(hour=9, minute=0, second=0, microsecond=0)


def guide_pubdate(value, rel_path):
    """가이드 발행일: 시각이 있으면 그대로, 날짜만 있으면 같은 날 첫 커밋 시각(없으면 09:00 KST)."""
    dt, has_time = parse_date_value(value)
    if dt is not None and has_time:
        return dt
    if dt is not None:
        commit_dt = git_commit_datetime(rel_path, first=True)
        if commit_dt is not None and commit_dt.date() == dt.date():
            return commit_dt
        return dt.replace(hour=9, minute=0, second=0, microsecond=0)
    return None


def read_guide_articles(today):
    guide_dir = ROOT / "guide"
    if not guide_dir.is_dir():
        return []
    hub = guide_dir / "index.html"
    page_order = {}
    if hub.exists():
        for i, href in enumerate(GUIDE_CARD_HREF_RE.findall(hub.read_text(encoding="utf-8"))):
            page_order[href] = i
    articles = []
    for path in sorted(guide_dir.glob("*.html")):
        if path.name == "index.html":
            continue
        html = path.read_text(encoding="utf-8")
        canon_m = CANONICAL_RE.search(html)
        link = html_text(canon_m.group(1)) if canon_m else f"{SITE_URL}guide/{path.name}"
        headline = None
        published = None
        for block in JSONLD_RE.findall(html):
            try:
                data = json.loads(block)
            except json.JSONDecodeError:
                continue
            nodes = data.get("@graph") if isinstance(data, dict) and isinstance(data.get("@graph"), list) else [data]
            for node in nodes:
                if not isinstance(node, dict):
                    continue
                node_type = node.get("@type")
                if node_type == "Article" or (isinstance(node_type, list) and "Article" in node_type):
                    headline = headline or node.get("headline")
                    published = published or node.get("datePublished")
        title = html_text(headline) or strip_site_suffix(read_title(html)) or path.stem
        if not published:
            pm = PUBLISHED_RE.search(html)
            published = html_text(pm.group(1)) if pm else today.isoformat()
        description = read_meta_description(html)
        rel_path = path.relative_to(ROOT).as_posix()
        pub_dt = guide_pubdate(published, rel_path) or kst_date_only(published, today)
        articles.append(
            {
                "title": title,
                "link": link,
                "guid": link,
                "description": description,
                "pubDate": pub_dt,
                "order": page_order.get(path.name, 10000 + len(articles)),
            }
        )
    # 최신 발행순, 같은 시각이면 /guide/ 허브 카드 순서 유지
    articles.sort(key=lambda a: (-a["pubDate"].timestamp(), a["order"]))
    return articles


def build_rss(events, high, coupons, today):
    items = []
    main_html = INDEX_PATH.read_text(encoding="utf-8")
    main_title = read_title(main_html) or "돈줍는날 — 오늘 안 챙기면 손해! 이벤트·핫딜·세일·편의점·재테크"
    main_dates = [ev.get("updatedAt") for ev in list(events) + list(high) + list(coupons) if ev.get("updatedAt")]
    main_date = max(main_dates) if main_dates else today.isoformat()
    ongoing_events = sum(1 for ev in events if not is_ended(ev, today))
    ongoing_high = sum(1 for ev in high if not is_ended(ev, today))
    ongoing_coupons = sum(1 for ev in coupons if not is_ended(ev, today))
    main_desc = (
        f"간편 응모 {ongoing_events}건, 앱·로그인 500+ {ongoing_high}건, 쿠폰·포인트 {ongoing_coupons}건을 마감 빠른 순으로 정리했습니다. "
        "로그인 없이 참여하는 무로그인 퀴즈·단순응모·투표·서명·설문 이벤트의 경품·당첨 인원·발표일을 한눈에 확인하세요."
    )
    items.append(
        {
            "title": main_title,
            "link": SITE_URL,
            "guid": SITE_URL,
            "description": main_desc,
            "pubDate": kst_date_only(main_date, today),
            "priority": 0,
        }
    )

    hot_path = ROOT / "hotdeal" / "index.html"
    deals_path = ROOT / "hotdeal" / "deals.json"
    hot_deals = []
    hot_date = today.isoformat()
    if deals_path.exists():
        deals_data = json.loads(deals_path.read_text(encoding="utf-8"))
        if isinstance(deals_data, dict):
            hot_deals = deals_data.get("deals") or []
            hot_date = deals_data.get("updatedAt") or hot_date
    hot_desc = read_meta_description(hot_path.read_text(encoding="utf-8")) if hot_path.exists() else ""
    if len(hot_deals):
        live_deals = sum(1 for d in hot_deals if not is_ended(d, today))
        hot_desc = (hot_desc + f" 현재 {live_deals}종의 핫딜을 실었습니다.").strip()
    if not hot_desc:
        hot_desc = "매일 엄선한 핫딜과 실시간 최저가 링크를 한곳에 정리했습니다."
    items.append(
        {
            "title": "오늘의 핫딜·특가",
            "link": SITE_URL + "hotdeal/",
            "guid": SITE_URL + "hotdeal/",
            "description": hot_desc,
            "pubDate": kst_date_only(hot_date, today),
            "priority": 1,
        }
    )

    calc_path = ROOT / "calc" / "index.html"
    calc_commit = git_commit_datetime("calc/index.html", first=False)
    calc_date = calc_commit.date().isoformat() if calc_commit else today.isoformat()
    calc_desc = read_meta_description(calc_path.read_text(encoding="utf-8")) if calc_path.exists() else ""
    if not calc_desc:
        calc_desc = (
            "퇴직금·실업급여(구직급여)·주휴수당·연차수당·전월세 전환부터 주식 물타기·단가 비교·할인 실구매가·"
            "예·적금 세후 이자까지 입력 즉시 계산되는 무료 생활 계산기 9종을 한 페이지에 모았습니다."
        )
    items.append(
        {
            "title": "생활 계산기 모음 9종 — 퇴직금·실업급여·주휴수당·연차수당·전월세 전환 등",
            "link": SITE_URL + "calc/",
            "guid": SITE_URL + "calc/",
            "description": calc_desc,
            "pubDate": kst_date_only(calc_date, today),
            "priority": 2,
        }
    )

    # cvs.json의 month(YYYY-MM)에 맞춰 편의점 RSS 제목·설명을 맞춘다(월간 갱신 때 자동 반영).
    cvs_rss_title = "2026년 12월 편의점 1+1·2+1 총정리 — CU·GS25·세븐일레븐·이마트24"
    cvs_rss_desc = "CU·GS25·세븐일레븐·이마트24 12월 1+1·2+1 행사 상품 전체를 정가와 개당 가격으로 정리했습니다. 음료·간식·식품·생필품을 4대 편의점 브랜드별로 검색·필터해 비교해 보세요."
    try:
        _cvs_meta = json.loads(CVS_PATH.read_text(encoding="utf-8"))
        _cy, _cm = str(_cvs_meta.get("month") or "").split("-")
        cvs_rss_title = f"{_cy}년 {int(_cm)}월 편의점 1+1·2+1 총정리 — CU·GS25·세븐일레븐·이마트24"
        cvs_rss_desc = f"CU·GS25·세븐일레븐·이마트24 {int(_cm)}월 1+1·2+1 행사 상품 전체를 정가와 개당 가격으로 정리했습니다. 음료·간식·식품·생필품을 4대 편의점 브랜드별로 검색·필터해 비교해 보세요."
    except Exception:
        pass

    extra_sections = (
        ("sale", "브랜드 세일 총정리 — 올리브영·버거킹·스타벅스·이마트 등 진행 중·예정 세일",
         "올리브영·버거킹·KFC·배스킨라빈스·무신사·29CM·W컨셉·이마트·롯데마트·다이소 등 공식 페이지에서 확인한 최신 브랜드 세일을 기간·혜택과 함께 정리했습니다. 카테고리별로 골라 보고 공식 페이지로 바로 이동하세요.", 6),
        ("cvs", cvs_rss_title, cvs_rss_desc, 6),
        ("compare", "10초 손익 비교표 — 쿠팡 와우 vs 네이버 멤버십 · 알뜰폰 vs 통신 3사 · 카페 커피 vs 홈카페",
         "쿠팡 와우·네이버 멤버십 손익분기점, 알뜰폰 vs 통신 3사 요금 차액 절약액, 카페 커피 vs 편의점·홈카페 절약액을 입력 즉시 계산하는 무료 비교표 3종. 공식 요금 기준·투자·가입 권유 아님 안내 포함.", 3),
        ("calendar", "2027 돈 되는 생활 캘린더 — 연말정산·자동차세 연납·종합소득세·재산세 일정",
         "2027년 연말정산 간소화 서비스(1월 15일 예정), 자동차세 1월 연납, 종합소득세·근로장려금·부가세·재산세 납부 일정과 공휴일을 공식 출처로 정리하고 마감 임박 무로그인 이벤트를 자동 연동한 생활 달력.", 4),
        ("checklist", "무료 1초 체크리스트 — 연말정산 서류 · 이사 전후 · 해외여행 짐",
         "연말정산 서류, 이사 전후, 해외여행 짐 체크리스트 3종을 로그인·회원가입 없이 브라우저에만 저장해 확인하는 무료 체크리스트. 진행률·인쇄·공유 지원.", 5),
    )
    for slug, title, desc, pr in extra_sections:
        items.append(
            {
                "title": title,
                "link": SITE_URL + slug + "/",
                "guid": SITE_URL + slug + "/",
                "description": desc,
                "pubDate": kst_date_only(today.isoformat(), today),
                "priority": pr,
            }
        )

    for i, article in enumerate(read_guide_articles(today)):
        article["priority"] = 10 + i
        items.append(article)

    # 섹션 페이지와 가이드를 발행일 최신순으로 정렬(같으면 섹션 → 허브 카드 순).
    items.sort(key=lambda it: (-it["pubDate"].timestamp(), it["priority"]))

    rss = ET.Element("rss", {"version": "2.0", "xmlns:atom": "http://www.w3.org/2005/Atom"})
    channel = ET.SubElement(rss, "channel")
    ET.SubElement(channel, "title").text = SITE_NAME
    ET.SubElement(channel, "link").text = SITE_URL
    ET.SubElement(channel, "description").text = RSS_CHANNEL_DESC
    ET.SubElement(channel, "language").text = "ko"
    ET.SubElement(channel, "atom:link", {"href": RSS_URL, "rel": "self", "type": "application/rss+xml"})
    last_build = max(it["pubDate"] for it in items) if items else datetime(today.year, today.month, today.day, tzinfo=KST)
    ET.SubElement(channel, "lastBuildDate").text = format_datetime(last_build.astimezone(KST))
    for it in items:
        item = ET.SubElement(channel, "item")
        ET.SubElement(item, "title").text = it["title"]
        ET.SubElement(item, "link").text = it["link"]
        ET.SubElement(item, "guid", {"isPermaLink": "true"}).text = it["guid"]
        ET.SubElement(item, "description").text = it["description"]
        ET.SubElement(item, "pubDate").text = format_datetime(it["pubDate"].astimezone(KST))

    ET.indent(rss, space="  ")
    body = ET.tostring(rss, encoding="unicode")
    xml_text = '<?xml version="1.0" encoding="UTF-8"?>\n' + body + "\n"
    RSS_PATH.write_text(xml_text, encoding="utf-8")
    return len(items)


HW_TAG_CLASS = {
    "로그인": "tag-login",
    "앱 필요": "tag-app",
    "SNS 미션": "tag-sns",
    "배송지": "tag-addr",
    "구매 인증": "tag-buy",
    "기업(사업자)": "tag-biz",
    "현장 방문": "tag-visit",
}


def hw_sort_key(ev, today):
    # 기본 정렬(마감임박순): 진행 중 D-day 오름차순 → 마감일 미정 → 종료(최근 종료 먼저) 하단.
    # 같은 마감일이면 당첨 인원 많은 순, 동률은 마감일 → id 순으로 고정해
    # 브라우저 스크립트(hwSort 기본 deadline 모드)와 순서가 같아지게 한다.
    d = days_left(ev.get("deadline"), today)
    if d is None:
        bucket = 1
    elif d < 0:
        bucket = 2
    else:
        bucket = 0
    winner = -int(ev.get("winnerCount") or 0)
    day_key = -d if bucket == 2 else (d or 0)
    return (bucket, day_key, winner, ev.get("deadline") or "", ev.get("id") or "")


def hw_row_html(ev, today):
    d = days_left(ev.get("deadline"), today)
    cls, label = badge_for(ev, d)
    closed_class = " is-closed" if is_ended(ev, today) else ""
    url = esc(ev.get("url"))
    title = esc(ev.get("title"))
    tags = "".join(
        f'<span class="hw-tag {HW_TAG_CLASS.get(t, "tag-biz")}">{esc(t)}</span>'
        for t in (ev.get("tags") or [])
    )
    info = (
        '<dl class="hw-info">'
        f'<div class="hw-info-row"><dt>경품</dt><dd class="prize">{esc(ev.get("prize"))}</dd></div>'
        f'<div class="hw-info-row"><dt>마감</dt><dd>{esc(ev.get("deadlineText") or ev.get("deadline") or "미정")}</dd></div>'
        f'<div class="hw-info-row"><dt>발표</dt><dd>{esc(announce_label(ev.get("announceDate")))}</dd></div>'
        '</dl>'
    )
    actions = (
        f'<a class="hw-btn hw-btn-primary" href="{url}" target="_blank" rel="noopener noreferrer" '
        f'aria-label="{title} 공식 페이지에서 참여하기">{action_label(d, ev)}</a>'
    )
    if ev.get("infoUrl"):
        actions += (
            f'<a class="hw-btn" href="{esc(ev.get("infoUrl"))}" target="_blank" rel="noopener noreferrer" '
            f'aria-label="{title} 공고 보기">공고</a>'
        )
    actions += (
        f'<button type="button" class="hw-btn share-mini" data-share-url="{url}" data-share-title="{title}" '
        f'data-share-meta="{esc(hw_share_meta(ev))}" data-share-note="{esc(SITE_PROMO_NOTE)}" aria-label="{title} 공유">'
        f'<span class="share-ico" aria-hidden="true">🔗</span>공유</button>'
    )
    note = f'<p class="hw-note">{esc(ev.get("note"))}</p>' if ev.get("note") else ""
    tag_attr = esc("|".join(ev.get("tags") or []))
    ended_attr = " data-ended=\"1\"" if is_ended(ev, today) else ""
    save_btn = (
        f'<button type="button" class="save-btn" data-save-id="hw:{esc(ev.get("id"))}" data-save-page="home" data-save-title="{title}" '
        f'data-save-sub="{esc(hw_share_meta(ev))}" data-save-url="{url}" aria-pressed="false" aria-label="{title} 찜하기" title="찜하기">♡</button>'
    )
    return (
        f'      <article class="hw-card{closed_class}" data-id="{esc(ev.get("id"))}" data-tags="{tag_attr}"{ended_attr}>\n'
        f'        <div class="hw-top">\n'
        f'          <span class="hw-winners">{esc(ev.get("winners"))}</span>\n'
        f'          <span class="dday hw-dday {cls}">{esc(label)}</span>{save_btn}\n'
        f'        </div>\n'
        f'        <a class="hw-title" href="{url}" target="_blank" rel="noopener noreferrer" title="{title}">{title}</a>\n'
        f'        <div class="hw-org">{esc(ev.get("organizer"))}</div>\n'
        f'        <div class="hw-tags">{tags}</div>\n'
        f'        {info}\n'
        + (f'        {note}\n' if note else "")
        + f'        <div class="hw-actions">{actions}</div>\n'
        f'      </article>'
    )


# 이벤트(간편 응모·앱·로그인 500+) [공유] 버튼이 복사·공유하는 문구 맨 아래에 붙는 사이트 홍보 1줄.
# /hotdeal/ 공유 문구(쿠팡 파트너스 링크 + 대가성 문구)에는 넣지 않는다.
SITE_PROMO_NOTE = "돈줍는날 — 오늘 안 챙기면 손해! 👉 https://todayevent.github.io/"


def share_meta_for(ev):
    parts = []
    if ev.get("prize"):
        parts.append(ev.get("prize"))
    deadline_label = ev.get("deadlineLabel") or (f'{ev.get("deadline")} 마감' if ev.get("deadline") else "")
    if deadline_label:
        parts.append(deadline_label)
    return " · ".join(parts)


def hw_share_meta(ev):
    parts = []
    if ev.get("prize"):
        parts.append(ev.get("prize"))
    deadline_text = ev.get("deadlineText") or ev.get("deadline")
    if deadline_text:
        parts.append(f"{deadline_text} 마감")
    return " · ".join(parts)


def answer_html(ev):
    """검증된 퀴즈 정답이 있는 이벤트에만 '💡 정답 보기' 접기/펼치기 버튼과 정답 박스를 붙인다."""
    answer = str(ev.get("answer") or "").strip()
    if not answer:
        return ""
    ans_id = esc("answer-" + str(ev.get("id") or ""))
    return (
        f'\n        <div class="quiz-answer">'
        f'<button type="button" class="answer-toggle" aria-expanded="false" aria-controls="{ans_id}">💡 정답 보기</button>'
        f'<div class="answer-box" id="{ans_id}" hidden><span class="answer-k">정답</span> {esc(answer)}</div>'
        f'</div>'
    )


def row_html(ev, today, prefix="ev"):
    d = days_left(ev.get("deadline"), today)
    cls, label = badge_for(ev, d)
    closed_class = " is-closed" if is_ended(ev, today) else ""
    ended_attr = " data-ended=\"1\"" if is_ended(ev, today) else ""
    url = esc(ev.get("url"))
    title = esc(ev.get("title"))
    save_btn = (
        f'<button type="button" class="save-btn" data-save-id="{prefix}:{esc(ev.get("id"))}" data-save-page="home" data-save-title="{title}" '
        f'data-save-sub="{esc(share_meta_for(ev))}" data-save-url="{url}" aria-pressed="false" aria-label="{title} 찜하기" title="찜하기">♡</button>'
    )
    parts = []
    if ev.get("organizer"):
        parts.append(f'<span class="org">{esc(ev.get("organizer"))}</span>')
    if ev.get("prize"):
        parts.append(f'<span class="prize">{esc(ev.get("prize"))}</span>')
    if ev.get("winners"):
        parts.append(f'<span>{esc(ev.get("winners"))}</span>')
    parts.append(f'<span>발표 {esc(announce_label(ev.get("announceDate")))}</span>')
    meta = "".join(parts)
    return (
        f'      <article class="event-row{closed_class}" data-id="{esc(ev.get("id"))}"{ended_attr}>\n'
        f'        <div class="row-top">\n'
        f'          <a class="ev-title" href="{url}" target="_blank" rel="noopener noreferrer" title="{title}">{title}</a>\n'
        f'          {save_btn}\n'
        f'          <span class="dday {cls}">{esc(label)}</span>\n'
        f'        </div>\n'
        f'        <div class="row-bottom">\n'
        f'          <div class="ev-meta">{meta}</div>\n'
        f'          <div class="ev-actions">\n'
        f'            <a class="ev-link" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{title} 공식 페이지 열기">{action_label(d, ev)}</a>\n'
        f'            <button type="button" class="share-mini" data-share-url="{url}" data-share-title="{title}" data-share-meta="{esc(share_meta_for(ev))}" data-share-note="{esc(SITE_PROMO_NOTE)}" aria-label="{title} 공유" title="공유">공유</button>\n'
        f'          </div>\n'
        f'        </div>{answer_html(ev)}\n'
        f'      </article>'
    )


def always_point_html(item):
    """상시 포인트·혜택 바로가기 1줄 카드: 상시 배지 + 제목 + 1줄 요약 + [바로가기] 버튼."""
    url = esc(item.get("url"))
    title = esc(item.get("title"))
    summary = esc(item.get("summary"))
    return (
        f'      <article class="always-row" data-id="{esc(item.get("id"))}">\n'
        f'        <div class="always-main">\n'
        f'          <div class="always-top">\n'
        f'            <span class="always-badge">상시</span>\n'
        f'            <a class="always-title" href="{url}" target="_blank" rel="noopener noreferrer">{title}</a>\n'
        f'          </div>\n'
        f'          <p class="always-sum">{summary}</p>\n'
        f'        </div>\n'
        f'        <a class="always-go" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{title} 공식 페이지 바로가기">바로가기</a>\n'
        f'      </article>'
    )


def always_points_section(items):
    """쿠폰·포인트 탭 맨 아래에 붙는 상시 포인트·혜택 섹션 HTML."""
    for item in items:
        if not str(item.get("id") or "") or not str(item.get("title") or "") or not str(item.get("summary") or ""):
            raise SystemExit(f"always-points.json item is missing id/title/summary: {item}")
        if not str(item.get("url") or "").startswith("https://"):
            raise SystemExit(f"always-points.json item must use an https URL: {item.get('id')}")
    rows = "\n".join(always_point_html(item) for item in items)
    return (
        '  <section class="always-points" aria-labelledby="alwaysPointsTitle">\n'
        '    <div class="always-head">\n'
        '      <h2 id="alwaysPointsTitle">🔄 상시 포인트·혜택</h2>\n'
        '      <p class="always-sub">매일·상시로 챙길 수 있는 공식 혜택 페이지</p>\n'
        '    </div>\n'
        '    <div class="always-sheet">\n'
        f'{rows}\n'
        '    </div>\n'
        '  </section>'
    )


CVS_BRANDS = (("cu", "CU"), ("gs25", "GS25"), ("seven", "세븐일레븐"), ("emart24", "이마트24"))
CVS_BRAND_KEYS = tuple(key for key, _ in CVS_BRANDS)
CVS_PROMOS = ("1+1", "2+1")
CVS_CATEGORIES = ("생필품", "식품", "음료", "간식")
CVS_START = "<!-- CVS_ITEMS_START -->"
CVS_END = "<!-- CVS_ITEMS_END -->"
# /cvs/ 페이지네이션: 브라우저는 cvs.json 전체를 읽어 30개씩 그린다.
# 정적 HTML(검색 크롤러·첫 페인트용)에는 기본 브랜드(CU)의 첫 20개만 미리 렌더한다.
CVS_PAGE_SIZE = 30
CVS_PRERENDER_BRAND = "cu"
CVS_PRERENDER_COUNT = 20


def load_cvs():
    """cvs.json(편의점 1+1·2+1 월간 데이터)을 검증하고 그대로 돌려준다.
    월간 스케줄이 cvs.json만 교체한 뒤 build.py를 돌려도 깨진 값이 올라가지 않게 막는다."""
    if not CVS_PATH.exists():
        raise SystemExit("cvs.json is missing")
    data = json.loads(CVS_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise SystemExit("cvs.json must be a JSON object")
    for key in ("month", "updatedAt", "note", "gs25Notice"):
        if not str(data.get(key) or "").strip():
            raise SystemExit(f"cvs.json is missing {key}")
    if not re.fullmatch(r"\d{4}-\d{2}", str(data["month"])):
        raise SystemExit(f"cvs.json month must be YYYY-MM: {data['month']}")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(data["updatedAt"])):
        raise SystemExit(f"cvs.json updatedAt must be YYYY-MM-DD: {data['updatedAt']}")
    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise SystemExit("cvs.json items must be a non-empty array")
    seen = set()
    counts = {key: 0 for key in CVS_BRAND_KEYS}
    for it in items:
        if not isinstance(it, dict):
            raise SystemExit("cvs.json item must be an object")
        iid = str(it.get("id") or "").strip()
        if not iid or iid in seen:
            raise SystemExit(f"cvs.json item id is missing or duplicated: {iid!r}")
        seen.add(iid)
        if it.get("brand") not in CVS_BRAND_KEYS:
            raise SystemExit(f"cvs.json item has unknown brand: {iid} -> {it.get('brand')!r}")
        if it.get("promo") not in CVS_PROMOS:
            raise SystemExit(f"cvs.json item has unknown promo: {iid} -> {it.get('promo')!r}")
        if it.get("category") not in CVS_CATEGORIES:
            raise SystemExit(f"cvs.json item has unknown category: {iid} -> {it.get('category')!r}")
        if not str(it.get("name") or "").strip():
            raise SystemExit(f"cvs.json item is missing name: {iid}")
        price, unit = it.get("price"), it.get("unitPrice")
        if isinstance(price, bool) or not isinstance(price, int) or price <= 0:
            raise SystemExit(f"cvs.json item has invalid price: {iid} -> {price!r}")
        if isinstance(unit, bool) or not isinstance(unit, int) or unit <= 0:
            raise SystemExit(f"cvs.json item has invalid unitPrice: {iid} -> {unit!r}")
        expected = round(price / 2) if it["promo"] == "1+1" else round(price * 2 / 3)
        if unit != expected:
            raise SystemExit(f"cvs.json unitPrice mismatch: {iid} {price}원 {it['promo']} -> {expected}원 (got {unit}원)")
        counts[it["brand"]] += 1
    for key, _ in CVS_BRANDS:
        if counts[key] == 0:
            raise SystemExit(f"cvs.json has no items for brand: {key}")
    return data


def cvs_item_html(it):
    promo_cls = "is-11" if it["promo"] == "1+1" else "is-21"
    unit_note = "개당 " + f"{int(it['unitPrice']):,}원"
    note = f'\n        <p class="cvs-note">{esc(it.get("compareNote"))}</p>' if str(it.get("compareNote") or "").strip() else ""
    return (
        f'      <article class="cvs-item" data-brand="{esc(it["brand"])}" data-promo="{esc(it["promo"])}" data-category="{esc(it["category"])}" data-name="{esc(it["name"])}">\n'
        f'        <div class="cvs-item-top">\n'
        f'          <span class="cvs-badge {promo_cls}">{esc(it["promo"])}</span>\n'
        f'          <span class="cvs-cat">{esc(it["category"])}</span>\n'
        f'        </div>\n'
        f'        <h3 class="cvs-name">{esc(it["name"])}</h3>\n'
        f'        <p class="cvs-price"><span class="cvs-orig">정가 {int(it["price"]):,}원</span><span class="cvs-arrow" aria-hidden="true">→</span><strong class="cvs-unit">{unit_note}</strong></p>{note}\n'
        f'      </article>'
    )


def build_cvs_page(data):
    """cvs/index.html 정적 스냅샷(검색 크롤러·첫 페인트용)을 cvs.json에서 다시 쓴다.

    전체 6,000여 개 상품을 HTML에 다 굽지 않고 기본 브랜드(CU) 첫 20개만 미리 렌더한다.
    브라우저 스크립트가 ../cvs.json을 한 번 받아 30개씩 페이지네이션·검색·필터를 맡는다.
    """
    if not CVS_INDEX_PATH.exists():
        raise SystemExit("cvs/index.html is missing")
    html = CVS_INDEX_PATH.read_text(encoding="utf-8")
    items = data["items"]
    static_items = [it for it in items if it["brand"] == CVS_PRERENDER_BRAND][:CVS_PRERENDER_COUNT]
    rows = "\n".join(cvs_item_html(it) for it in static_items)
    html, n = re.subn(
        re.escape(CVS_START) + r".*?" + re.escape(CVS_END),
        lambda m: CVS_START + "\n" + rows + "\n      " + CVS_END,
        html,
        count=1,
        flags=re.S,
    )
    if n != 1:
        raise SystemExit("CVS_ITEMS_START / CVS_ITEMS_END markers not found in cvs/index.html")
    counts = {key: sum(1 for it in items if it["brand"] == key) for key in CVS_BRAND_KEYS}
    total = len(items)
    ids = {"cu": "Cu", "gs25": "Gs25", "seven": "Seven", "emart24": "Emart24"}
    for key, suffix in ids.items():
        html, c = re.subn(
            rf'(<span class="cvs-tab-cnt" id="cvsTabCount{suffix}">)[\d,]+(</span>)',
            lambda m, value=counts[key]: f"{m.group(1)}{value:,}{m.group(2)}",
            html,
            count=1,
        )
        if c != 1:
            raise SystemExit(f"cvs/index.html is missing cvsTabCount{suffix}")
    year, month = str(data["month"]).split("-")
    month_label = f"{year}년 {int(month)}월"
    stamp = str(data["updatedAt"]).replace("-", ".")
    # 제목·메타·JSON-LD·히어로·공유 문구의 'YYYY년 M월'을 cvs.json month로 맞춘다.
    html, month_hits = re.subn(r"\d{4}년 \d{1,2}월", month_label, html)
    if month_hits < 5:
        raise SystemExit(f"cvs/index.html month labels not found enough: {month_hits}")
    # '행사 상품 N개' 개수(메타 설명·공유 문구)도 전체 건수로 맞춘다.
    html, cnt_hits = re.subn(r"(행사 상품 )[\d,]+(개)", lambda m: f"{m.group(1)}{total:,}{m.group(2)}", html)
    if cnt_hits < 1:
        raise SystemExit("cvs/index.html count labels not found")
    for pattern, value in (
        (r'(<span id="cvsMonthLabel">)[^<]*(</span>)', month_label),
        (r'(<span id="cvsUpdated">)[^<]*(</span>)', stamp),
        (r'(<span id="cvsTotalCount">)[\d,]+(</span>)', f"{total:,}"),
        (r'(<span id="cvsCount" aria-live="polite">)[\d,]+(개</span>)', f"{counts[CVS_PRERENDER_BRAND]:,}"),
        (r'(<span id="cvsNoteText">)[^<]*(</span>)', esc(data["note"])),
        (r'(<span id="cvsGs25Text">)[^<]*(</span>)', esc(data["gs25Notice"])),
    ):
        html, c = re.subn(pattern, lambda m, v=value: f"{m.group(1)}{v}{m.group(2)}", html, count=1)
        if c != 1:
            raise SystemExit(f"cvs/index.html snapshot marker not found: {pattern}")
    html = ensure_ga4(html)
    if '/cvs/" aria-current="page"' not in html or '>🏪</span>편의점</a>' not in html:
        raise SystemExit("cvs/index.html is missing the 8-tab nav current link")
    CVS_INDEX_PATH.write_text(html, encoding="utf-8")
    return counts


SALE_CATEGORIES = ("뷰티", "외식·카페", "패션·쇼핑", "마트·생활")
SALE_STATUSES = ("진행중", "예정", "상시", "ended")
SALE_STATUS_CLASS = {"진행중": "is-ongoing", "예정": "is-upcoming", "상시": "is-always", "ended": "is-ended"}
SALE_STATUS_LABEL = {"진행중": "진행중", "예정": "예정", "상시": "상시", "ended": "종료"}
SALE_START = "<!-- SALE_ITEMS_START -->"
SALE_END = "<!-- SALE_ITEMS_END -->"


def load_sales():
    """sales.json(공식 확인 브랜드 세일 목록)을 검증하고 그대로 돌려준다.
    새 행사는 sales.json만 고친 뒤 build.py를 돌리면 /sale/ 정적 스냅샷·sitemap·rss가 갱신된다."""
    if not SALES_PATH.exists():
        raise SystemExit("sales.json is missing")
    data = json.loads(SALES_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        raise SystemExit("sales.json must be a non-empty JSON array")
    seen = set()
    for it in data:
        if not isinstance(it, dict):
            raise SystemExit("sales.json item must be an object")
        iid = str(it.get("id") or "").strip()
        if not iid or iid in seen:
            raise SystemExit(f"sales.json item id is missing or duplicated: {iid!r}")
        seen.add(iid)
        for key in ("brand", "title", "periodLabel", "summary", "updatedAt"):
            if not str(it.get(key) or "").strip():
                raise SystemExit(f"sales.json item is missing {key}: {iid}")
        if it.get("category") not in SALE_CATEGORIES:
            raise SystemExit(f"sales.json item has unknown category: {iid} -> {it.get('category')!r}")
        if it.get("status") not in SALE_STATUSES:
            raise SystemExit(f"sales.json item has unknown status: {iid} -> {it.get('status')!r}")
        dl = it.get("deadline")
        if dl is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(dl)):
            raise SystemExit(f"sales.json item deadline must be YYYY-MM-DD or null: {iid} -> {dl!r}")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(it["updatedAt"])):
            raise SystemExit(f"sales.json item updatedAt must be YYYY-MM-DD: {iid} -> {it['updatedAt']!r}")
        url = str(it.get("url") or "")
        if not url.startswith("https://"):
            raise SystemExit(f"sales.json item must use an https URL: {iid}")
        if any(bad in url for bad in ("link.coupang.com", "toss.shopping", "utm_source=", "utm_medium=")):
            raise SystemExit(f"sales.json item must link to an official page, not an affiliate/tracking link: {iid}")
    return data


def sale_item_html(it):
    badge_cls = SALE_STATUS_CLASS[it["status"]]
    brand = esc(it["brand"])
    title = esc(it["title"])
    period = esc(it["periodLabel"])
    summary = esc(it["summary"])
    url = esc(it["url"])
    category = esc(it["category"])
    status = esc(it["status"])
    status_label = esc(SALE_STATUS_LABEL.get(it["status"], it["status"]))
    deadline_attr = esc(it.get("deadline") or "")
    updated_attr = esc(it.get("updatedAt") or "")
    hay = esc(" ".join(str(it[k]) for k in ("brand", "title", "category", "summary", "periodLabel")))
    ended_cls = " is-ended" if it["status"] == "ended" else ""
    return (
        f'      <article class="sale-item{ended_cls}" data-category="{category}" data-status="{status}" data-brand="{brand}" '
        f'data-title="{title}" data-url="{url}" data-deadline="{deadline_attr}" data-updated="{updated_attr}" data-hay="{hay}">\n'
        f'        <div class="sale-item-top">\n'
        f'          <span class="sale-badge {badge_cls}">{status_label}</span>\n'
        f'          <span class="sale-cat">{category}</span>\n'
        f'          <a class="sale-go" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{brand} {title} 공식 페이지 바로가기">바로가기</a>\n'
        f'        </div>\n'
        f'        <h3 class="sale-name"><span class="sale-brand">{brand}</span><span class="sale-sep" aria-hidden="true"> · </span>{title}</h3>\n'
        f'        <p class="sale-period"><span class="sale-period-k">기간</span> {period}</p>\n'
        f'        <p class="sale-sum">{summary}</p>\n'
        f'      </article>'
    )


def build_sale_page(sales):
    """sale/index.html 정적 스냅샷(검색 크롤러용)을 sales.json에서 다시 쓴다. 브라우저 스크립트는 DOM 카드를 필터링만 한다.
    종료(status=ended) 행사는 삭제하지 않고 진행 중 행사 뒤에 그대로 싣는다(기본 화면은 '종료' 칩을 눌러야 보임)."""
    if not SALE_INDEX_PATH.exists():
        raise SystemExit("sale/index.html is missing")
    html = SALE_INDEX_PATH.read_text(encoding="utf-8")
    ongoing_sales = [it for it in sales if it["status"] != "ended"]
    ended_sales = [it for it in sales if it["status"] == "ended"]
    ordered_sales = ongoing_sales + ended_sales
    rows = "\n".join(sale_item_html(it) for it in ordered_sales)
    html, n = re.subn(
        re.escape(SALE_START) + r".*?" + re.escape(SALE_END),
        lambda m: SALE_START + "\n" + rows + "\n      " + SALE_END,
        html,
        count=1,
        flags=re.S,
    )
    if n != 1:
        raise SystemExit("SALE_ITEMS_START / SALE_ITEMS_END markers not found in sale/index.html")
    stamp = max(str(it["updatedAt"]) for it in sales).replace("-", ".")
    for pattern, value in (
        (r'(<span id="saleUpdated">)[^<]*(</span>)', stamp),
        (r'(<span id="saleTotalCount">)\d+(</span>)', str(len(sales))),
        (r'(<span id="saleOngoingCount">)\d+(</span>)', str(len(ongoing_sales))),
        (r'(<span id="saleEndedCount">)\d+(</span>)', str(len(ended_sales))),
        (r'(<span id="saleCount" aria-live="polite">)\d+(개</span>)', str(len(ongoing_sales))),
    ):
        html, c = re.subn(pattern, lambda m, v=value: f"{m.group(1)}{v}{m.group(2)}", html, count=1)
        if c != 1:
            raise SystemExit(f"sale/index.html snapshot marker not found: {pattern}")
    html = ensure_ga4(html)
    if '/sale/" aria-current="page"' not in html or '>🏷️</span>세일</a>' not in html:
        raise SystemExit("sale/index.html is missing the 8-tab nav current link")
    SALE_INDEX_PATH.write_text(html, encoding="utf-8")
    return len(sales)


BANK_TYPES = ("파킹통장", "예금", "적금")
BANK_SECTORS = ("1금융권", "저축은행·상호금융")
BANK_STATUSES = ("active", "ended")
BANK_TYPE_CLASS = {"파킹통장": "is-parking", "예금": "is-deposit", "적금": "is-saving"}
BANK_START = "<!-- BANK_ITEMS_START -->"
BANK_END = "<!-- BANK_ITEMS_END -->"
BANK_PROMO_NOTE = "돈줍는날 — 오늘 안 챙기면 손해! 이벤트·핫딜·생활 계산기 👉 https://todayevent.github.io/"
BANK_REQUIRED = ("bank", "name", "type", "sector", "status", "rateNote", "term", "limit", "condition", "periodLabel", "summary", "url", "checkedAt")


def load_bank_rates():
    """bank/rates.json(공식 공지로 확인한 파킹통장·특판 예금·적금 목록)을 검증하고 그대로 돌려준다.
    새 상품은 bank/rates.json만 고친 뒤 build.py를 돌리면 /bank/ 정적 스냅샷·sitemap이 갱신된다.
    지어낸 금리를 막기 위해 최고금리·기본금리·확인일·공식 https 링크가 빠진 항목은 빌드를 멈춘다."""
    if not BANK_RATES_PATH.exists():
        raise SystemExit("bank/rates.json is missing")
    data = json.loads(BANK_RATES_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        raise SystemExit("bank/rates.json must be a non-empty JSON array")
    seen = set()
    for it in data:
        if not isinstance(it, dict):
            raise SystemExit("bank/rates.json item must be an object")
        iid = str(it.get("id") or "").strip()
        if not iid or iid in seen:
            raise SystemExit(f"bank/rates.json item id is missing or duplicated: {iid!r}")
        seen.add(iid)
        for key in BANK_REQUIRED:
            if not str(it.get(key) or "").strip():
                raise SystemExit(f"bank/rates.json item is missing {key}: {iid}")
        if it.get("type") not in BANK_TYPES:
            raise SystemExit(f"bank/rates.json item has unknown type: {iid} -> {it.get('type')!r}")
        if it.get("sector") not in BANK_SECTORS:
            raise SystemExit(f"bank/rates.json item has unknown sector: {iid} -> {it.get('sector')!r}")
        if it.get("status") not in BANK_STATUSES:
            raise SystemExit(f"bank/rates.json item has unknown status: {iid} -> {it.get('status')!r}")
        validate_bank_flags(it, iid, "bank/rates.json")
        try:
            max_rate = float(it.get("maxRate"))
        except (TypeError, ValueError):
            raise SystemExit(f"bank/rates.json item maxRate must be a number: {iid}")
        if not (0 < max_rate <= 30):
            raise SystemExit(f"bank/rates.json item maxRate is out of range: {iid} -> {max_rate}")
        base = it.get("baseRate")
        if base is not None:
            try:
                base = float(base)
            except (TypeError, ValueError):
                raise SystemExit(f"bank/rates.json item baseRate must be a number or null: {iid}")
            if base > max_rate:
                raise SystemExit(f"bank/rates.json item baseRate is higher than maxRate: {iid}")
        dl = it.get("deadline")
        if dl is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(dl)):
            raise SystemExit(f"bank/rates.json item deadline must be YYYY-MM-DD or null: {iid} -> {dl!r}")
        for key in ("checkedAt", "deadline"):
            val = it.get(key)
            if val and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(val)):
                raise SystemExit(f"bank/rates.json item {key} must be YYYY-MM-DD: {iid} -> {val!r}")
        url = str(it.get("url") or "")
        if not url.startswith("https://"):
            raise SystemExit(f"bank/rates.json item must use an official https URL: {iid}")
        if any(bad in url for bad in ("link.coupang.com", "toss.shopping", "utm_source=", "utm_medium=")):
            raise SystemExit(f"bank/rates.json item must link to an official bank/FSS page, not an affiliate link: {iid}")
        if any(word in json.dumps(it, ensure_ascii=False) for word in ("무조건 가입", "수익 보장", "대박")):
            raise SystemExit(f"bank/rates.json item contains a promotional/guarantee phrase: {iid}")
    return data


BANK_CARD_TYPES = ("신용카드", "체크카드")
BANK_CARD_REQUIRED = ("bank", "name", "type", "sector", "status", "annualFeeDomestic", "annualFeeOverseas", "prevSpend", "benefits", "summary", "url", "checkedAt")


def load_bank_cards():
    """bank/cards.json(카드사 공식 상품 페이지로 확인한 신용·체크카드)을 검증하고 돌려준다.
    제휴·모집인 발급 링크와 발급 권유 문구를 막기 위해 공식 https 링크·확인일·연회비·전월실적·혜택이 없는 항목은 빌드를 멈춘다."""
    if not BANK_CARDS_PATH.exists():
        raise SystemExit("bank/cards.json is missing")
    data = json.loads(BANK_CARDS_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        raise SystemExit("bank/cards.json must be a non-empty JSON array")
    seen = set()
    for it in data:
        if not isinstance(it, dict):
            raise SystemExit("bank/cards.json item must be an object")
        iid = str(it.get("id") or "").strip()
        if not iid or iid in seen:
            raise SystemExit(f"bank/cards.json item id is missing or duplicated: {iid!r}")
        seen.add(iid)
        for key in BANK_CARD_REQUIRED:
            if not str(it.get(key) or "").strip():
                raise SystemExit(f"bank/cards.json item is missing {key}: {iid}")
        if it.get("type") not in BANK_CARD_TYPES:
            raise SystemExit(f"bank/cards.json item has unknown type: {iid} -> {it.get('type')!r}")
        if it.get("status") not in BANK_STATUSES:
            raise SystemExit(f"bank/cards.json item has unknown status: {iid} -> {it.get('status')!r}")
        validate_bank_flags(it, iid, "bank/cards.json")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(it.get("checkedAt") or "")):
            raise SystemExit(f"bank/cards.json item checkedAt must be YYYY-MM-DD: {iid}")
        url = str(it.get("url") or "")
        if not url.startswith("https://"):
            raise SystemExit(f"bank/cards.json item must use an official https URL: {iid}")
        if any(bad in url for bad in ("link.coupang.com", "toss.shopping", "utm_source=", "utm_medium=", "affiliate", "ref=", "recommend")):
            raise SystemExit(f"bank/cards.json item must link to a card company official page, not an affiliate/referral link: {iid}")
        blob = json.dumps(it, ensure_ascii=False)
        if any(word in blob for word in ("무조건 가입", "무조건 발급", "수익 보장", "혜택 보장", "추천 1위", "대박")):
            raise SystemExit(f"bank/cards.json item contains a promotional/guarantee phrase: {iid}")
    return data


MVNO_NETWORKS = ("SKT", "KT", "LG U+")
MVNO_REQUIRED = ("carrier", "name", "network", "data", "voice", "sms", "priceText", "period", "normalPrice", "contract", "summary", "url", "checkedAt")


def load_bank_mvno():
    """bank/mvno.json(알뜰폰허브·통신사 공식 페이지로 확인한 알뜰폰 특가 요금제)을 검증하고 돌려준다.
    제휴·추천인 링크와 가입 권유 문구를 막기 위해 공식 https 링크·확인일·요금·기간·약정 표기가 없는 항목은 빌드를 멈춘다."""
    if not BANK_MVNO_PATH.exists():
        raise SystemExit("bank/mvno.json is missing")
    data = json.loads(BANK_MVNO_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        raise SystemExit("bank/mvno.json must be a non-empty JSON array")
    seen = set()
    for it in data:
        if not isinstance(it, dict):
            raise SystemExit("bank/mvno.json item must be an object")
        iid = str(it.get("id") or "").strip()
        if not iid or iid in seen:
            raise SystemExit(f"bank/mvno.json item id is missing or duplicated: {iid!r}")
        seen.add(iid)
        for key in MVNO_REQUIRED:
            if not str(it.get(key) or "").strip():
                raise SystemExit(f"bank/mvno.json item is missing {key}: {iid}")
        if it.get("network") not in MVNO_NETWORKS:
            raise SystemExit(f"bank/mvno.json item has unknown network: {iid} -> {it.get('network')!r}")
        if it.get("status") not in BANK_STATUSES:
            raise SystemExit(f"bank/mvno.json item has unknown status: {iid} -> {it.get('status')!r}")
        validate_bank_flags(it, iid, "bank/mvno.json")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(it.get("checkedAt") or "")):
            raise SystemExit(f"bank/mvno.json item checkedAt must be YYYY-MM-DD: {iid}")
        end = it.get("eventEnd")
        if end is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(end)):
            raise SystemExit(f"bank/mvno.json item eventEnd must be YYYY-MM-DD or null: {iid} -> {end!r}")
        try:
            price = float(it.get("price"))
        except (TypeError, ValueError):
            raise SystemExit(f"bank/mvno.json item price must be a number: {iid}")
        if not (0 <= price <= 200000):
            raise SystemExit(f"bank/mvno.json item price is out of range: {iid} -> {price}")
        url = str(it.get("url") or "")
        if not url.startswith("https://"):
            raise SystemExit(f"bank/mvno.json item must use an official https URL: {iid}")
        if any(bad in url for bad in ("link.coupang.com", "toss.shopping", "utm_source=", "utm_medium=", "affiliate", "ref=", "recommend")):
            raise SystemExit(f"bank/mvno.json item must link to an official MVNO/hub page, not an affiliate/referral link: {iid}")
        blob = json.dumps(it, ensure_ascii=False)
        if any(word in blob for word in ("무조건 가입", "무조건 발급", "수익 보장", "혜택 보장", "추천 1위", "대박", "최저가 보장")):
            raise SystemExit(f"bank/mvno.json item contains a promotional/guarantee phrase: {iid}")
    return data


def bank_flag_badges(it):
    """JSON의 isNew / isHot 불리언으로 NEW·HOT 알약 배지를 만든다. 종료 상품에는 절대 붙이지 않는다."""
    flags = []
    if it.get("status") == "ended":
        return flags
    if it.get("isNew"):
        flags.append('<span class="bank-badge is-new">NEW</span>')
    if it.get("isHot"):
        flags.append('<span class="bank-badge is-hot">HOT</span>')
    return flags


def validate_bank_flags(it, iid, fname):
    for key in ("isNew", "isHot"):
        if key in it and not isinstance(it[key], bool):
            raise SystemExit(f"{fname} item {key} must be true/false: {iid}")
    if it.get("status") == "ended" and (it.get("isNew") or it.get("isHot")):
        raise SystemExit(f"{fname} ended item must not carry a NEW/HOT badge: {iid}")


def bank_mvno_html(it):
    iid = esc(it["id"])
    carrier = esc(it["carrier"])
    name = esc(it["name"])
    network = esc(it["network"])
    spec = esc(it["spec"])
    data = esc(it["data"])
    voice = esc(it["voice"])
    sms = esc(it["sms"])
    price_text = esc(it["priceText"])
    period = esc(it["period"])
    normal = esc(it["normalPrice"])
    contract = esc(it["contract"])
    summary = esc(it["summary"])
    url = esc(it["url"])
    checked = esc(it["checkedAt"])
    checked_label = checked.replace("-", ".")
    status = it["status"]
    ended = status == "ended"
    price_num = f"{float(it.get('price') or 0):.0f}"
    ntype = esc(f"{it['network']}망")
    event_end = esc(str(it.get("eventEnd") or ""))
    hay = esc(" ".join(str(it.get(k, "")) for k in ("carrier", "name", "network", "spec", "data", "voice", "sms", "contract", "summary", "priceText")))
    badges = bank_flag_badges(it) + [
        '<span class="bank-badge is-mvno">알뜰폰</span>',
        f'<span class="bank-badge is-net">{ntype}</span>',
        f'<span class="bank-badge is-sector">{spec}</span>',
    ]
    if ended:
        badges.append('<span class="bank-badge is-ended">종료</span>')
    badges_html = "".join(badges)
    share_title = esc(f"{it['carrier']} · {it['name']}")
    share_meta = esc(f"알뜰폰 · {it['network']}망 · {it['priceText']}({it['period']}) · {checked_label} 확인")
    share_url = esc(f"https://todayevent.github.io/bank/#bank-{it['id']}")
    save_title = esc(f"{it['carrier']} {it['name']}")
    save_sub = esc(f"알뜰폰 · {it['network']}망 · {it['priceText']}({it['period']})")
    save_btn = (
        f'<button type="button" class="save-btn" data-save-id="bank:{iid}" data-save-page="bank" data-save-title="{save_title}" '
        f'data-save-sub="{save_sub}" data-save-url="{url}" aria-pressed="false" aria-label="{save_title} 찜하기" title="찜하기">♡</button>'
    )
    alt_html = ''
    if ended:
        alt_html = '\n        <a class="bank-alt" href="#bankPanel" data-bank-alt="mvno">대체 상품 보기 → 진행 중인 알뜰폰 요금제</a>'
    return (
        f'      <article class="bank-item bank-mvno{" is-ended" if ended else ""}" id="bank-{iid}" data-id="{iid}" data-card="mvno" data-type="{ntype}" data-sector="{network}" data-status="{status}" data-max="{price_num}" data-bank="{carrier}" data-name="{name}" data-url="{url}" data-deadline="{event_end}" data-updated="{checked}" data-hay="{hay}">\n'
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{save_btn}</span></div>\n'
        f'        <h3 class="bank-name"><span class="bank-bank">{carrier}</span><span class="bank-sep" aria-hidden="true"> · </span>{name}</h3>\n'
        f'        <div class="bank-rate-row"><strong class="bank-rate-max">{price_text}</strong><span class="bank-rate-base">{period} 할인 · 이후 {normal}</span></div>\n'
        f'        <dl class="bank-meta">\n'
        f'          <div class="bank-meta-row"><dt>데이터</dt><dd>{data}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>통화</dt><dd>{voice}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>문자</dt><dd>{sms}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>할인 후</dt><dd>{normal} ({period} 할인 종료 후)</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>약정</dt><dd>{contract}</dd></div>\n'
        f'        </dl>\n'
        f'        <p class="bank-sum">{summary}</p>{alt_html}\n'
        f'        <div class="bank-actions">\n'
        f'          <button type="button" class="bank-share" data-share-url="{share_url}" data-share-title="{share_title}" data-share-meta="{share_meta}" data-share-note="{esc(BANK_PROMO_NOTE)}" aria-label="{share_title} 공유"><span aria-hidden="true">🔗</span> 공유</button>\n'
        f'          <a class="bank-go" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{carrier} {name} 공식 안내 보기">공식 안내 보기 →</a>\n'
        f'        </div>\n'
        f'      </article>'
    )


def bank_card_html(card):
    iid = esc(card["id"])
    bank = esc(card["bank"])
    name = esc(card["name"])
    ctype = esc(card["type"])
    sector = esc(card["sector"])
    status = esc(card["status"])
    ended = card["status"] == "ended"
    fee_d = esc(card["annualFeeDomestic"])
    fee_o = esc(card["annualFeeOverseas"])
    spend = esc(card["prevSpend"])
    benefits = esc(card["benefits"])
    summary = esc(card["summary"])
    url = esc(card["url"])
    checked = esc(card["checkedAt"])
    checked_label = checked.replace("-", ".")
    hay = esc(" ".join(str(card.get(k, "")) for k in ("bank", "name", "type", "sector", "prevSpend", "benefits", "summary")))
    type_cls = "is-credit" if card["type"] == "신용카드" else "is-check"
    badges = bank_flag_badges(card) + [
        f'<span class="bank-badge {type_cls}">{ctype}</span>',
        f'<span class="bank-badge is-sector">{sector}</span>',
    ]
    if ended:
        badges.append('<span class="bank-badge is-ended">종료</span>')
    badges_html = "".join(badges)
    share_title = esc(f"{card['bank']} · {card['name']}")
    share_meta = esc(f"{card['type']} · 연회비 국내 {card['annualFeeDomestic']} · {checked_label} 확인")
    share_url = esc(f"https://todayevent.github.io/bank/#bank-{card['id']}")
    save_title = esc(f"{card['bank']} {card['name']}")
    save_sub = esc(f"{card['type']} · 연회비 국내 {card['annualFeeDomestic']} · {card['sector']}")
    save_btn = (
        f'<button type="button" class="save-btn" data-save-id="bank:{iid}" data-save-page="bank" data-save-title="{save_title}" '
        f'data-save-sub="{save_sub}" data-save-url="{url}" aria-pressed="false" aria-label="{save_title} 찜하기" title="찜하기">♡</button>'
    )
    alt_html = ''
    if ended:
        alt_tab = "credit" if card["type"] == "신용카드" else "check"
        alt_html = f'\n        <a class="bank-alt" href="#bankPanel" data-bank-alt="{alt_tab}">대체 상품 보기 → 진행 중인 카드</a>'
    return (
        f'      <article class="bank-item bank-card{" is-ended" if ended else ""}" id="bank-{iid}" data-id="{iid}" data-card="1" data-type="{ctype}" data-sector="{sector}" '
        f'data-status="{status}" data-max="0.00" data-bank="{bank}" data-name="{name}" data-url="{url}" '
        f'data-deadline="" data-updated="{checked}" data-hay="{hay}">\n'
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{save_btn}</span></div>\n'
        f'        <h3 class="bank-name"><span class="bank-bank">{bank}</span><span class="bank-sep" aria-hidden="true"> · </span>{name}</h3>\n'
        f'        <p class="bank-rate-note">{benefits}</p>\n'
        f'        <dl class="bank-meta">\n'
        f'          <div class="bank-meta-row"><dt>연회비</dt><dd>국내 {fee_d} / 해외 {fee_o}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>전월실적</dt><dd>{spend}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>혜택</dt><dd>{benefits}</dd></div>\n'
        f'        </dl>\n'
        f'        <p class="bank-sum">{summary}</p>{alt_html}\n'
        f'        <div class="bank-actions">\n'
        f'          <button type="button" class="bank-share" data-share-url="{share_url}" data-share-title="{share_title}" data-share-meta="{share_meta}" data-share-note="{esc(BANK_PROMO_NOTE)}" aria-label="{share_title} 공유"><span aria-hidden="true">🔗</span> 공유</button>\n'
        f'          <a class="bank-go" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{bank} {name} 공식 안내 보기">공식 안내 보기 →</a>\n'
        f'        </div>\n'
        f'      </article>'
    )


def bank_item_html(it):
    iid = esc(it["id"])
    bank = esc(it["bank"])
    name = esc(it["name"])
    btype = esc(it["type"])
    sector = esc(it["sector"])
    status = esc(it["status"])
    ended = it["status"] == "ended"
    max_rate = float(it["maxRate"])
    base_rate = it.get("baseRate")
    rate_note = esc(it["rateNote"])
    term = esc(it["term"])
    limit = esc(it["limit"])
    condition = esc(it["condition"])
    period = esc(it["periodLabel"])
    summary = esc(it["summary"])
    url = esc(it["url"])
    checked = esc(it["checkedAt"])
    deadline = esc(it.get("deadline") or "")
    hay = esc(" ".join(str(it.get(k, "")) for k in ("bank", "name", "type", "sector", "rateNote", "term", "condition", "summary")))
    type_cls = BANK_TYPE_CLASS.get(it["type"], "is-parking")
    badges = bank_flag_badges(it) + [
        f'<span class="bank-badge {type_cls}">{btype}</span>',
        f'<span class="bank-badge is-sector">{sector}</span>',
    ]
    if ended:
        badges.append('<span class="bank-badge is-ended">종료</span>')
    badges_html = "".join(badges)
    base_html = f'<span class="bank-rate-base">기본 연 {base_rate:.2f}%</span>' if base_rate is not None else ""
    checked_label = checked.replace("-", ".")
    share_title = esc(f"{it['bank']} · {it['name']}")
    share_meta = esc(f"최고 연 {max_rate:.2f}% · {it['type']} · {checked_label} 확인")
    share_url = esc(f"https://todayevent.github.io/bank/#bank-{it['id']}")
    save_title = esc(f"{it['bank']} {it['name']}")
    save_sub = esc(f"최고 연 {max_rate:.2f}% · {it['type']}")
    save_btn = (
        f'<button type="button" class="save-btn" data-save-id="bank:{iid}" data-save-page="bank" data-save-title="{save_title}" '
        f'data-save-sub="{save_sub}" data-save-url="{url}" aria-pressed="false" aria-label="{save_title} 찜하기" title="찜하기">♡</button>'
    )
    # 진행 중 예적금·파킹통장 → /calc/ 세후 이자 계산기로 최고금리·상품유형을 넘겨 바로 계산
    calc_type = {"적금": "saving", "예금": "deposit", "파킹통장": "deposit"}.get(it["type"], "deposit")
    calc_html = ""
    if not ended:
        calc_html = (
            f'<a class="bank-calc-link" href="/calc/?rate={max_rate:.2f}&type={calc_type}" '
            f'aria-label="{save_title} 최고 연 {max_rate:.2f}%로 세후 이자 계산하기">이자 계산 →</a>'
        )
    alt_html = ''
    if ended:
        alt_html = '\n        <a class="bank-alt" href="#bankPanel" data-bank-alt="deposit">대체 상품 보기 → 진행 중인 예적금</a>'
    return (
        f'      <article class="bank-item{" is-ended" if ended else ""}" id="bank-{iid}" data-id="{iid}" data-type="{btype}" data-sector="{sector}" '
        f'data-status="{status}" data-max="{max_rate:.2f}" data-bank="{bank}" data-name="{name}" data-url="{url}" '
        f'data-deadline="{deadline}" data-updated="{checked}" data-hay="{hay}">\n'
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{save_btn}</span></div>\n'
        f'        <h3 class="bank-name"><span class="bank-bank">{bank}</span><span class="bank-sep" aria-hidden="true"> · </span>{name}</h3>\n'
        f'        <div class="bank-rate-row"><strong class="bank-rate-max">최고 연 {max_rate:.2f}%</strong>{base_html}{calc_html}</div>\n'
        f'        <p class="bank-rate-note">{rate_note}</p>\n'
        f'        <dl class="bank-meta">\n'
        f'          <div class="bank-meta-row"><dt>기간</dt><dd>{term}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>한도</dt><dd>{limit}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>우대</dt><dd>{condition}</dd></div>\n'
        f'          <div class="bank-meta-row"><dt>판매</dt><dd>{period}</dd></div>\n'
        f'        </dl>\n'
        f'        <p class="bank-sum">{summary}</p>{alt_html}\n'
        f'        <div class="bank-actions">\n'
        f'          <button type="button" class="bank-share" data-share-url="{share_url}" data-share-title="{share_title}" data-share-meta="{share_meta}" data-share-note="{esc(BANK_PROMO_NOTE)}" aria-label="{share_title} 공유"><span aria-hidden="true">🔗</span> 공유</button>\n'
        f'          <a class="bank-go" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{bank} {name} 공식 안내 보기">공식 안내 보기 →</a>\n'
        f'        </div>\n'
        f'      </article>'
    )


def build_bank_page(rates, cards=None, mvno=None):
    """bank/index.html 정적 스냅샷(검색 크롤러용)을 bank/rates.json·bank/cards.json·bank/mvno.json에서 다시 쓴다.
    종료(status=ended) 상품은 삭제하지 않고 진행 중 상품 뒤에 그대로 싣는다(기본 화면은 '종료' 칩을 눌러야 보임)."""
    if not BANK_INDEX_PATH.exists():
        raise SystemExit("bank/index.html is missing")
    html = BANK_INDEX_PATH.read_text(encoding="utf-8")
    cards = cards or []
    mvno = mvno or []
    active_rates = [it for it in rates if it["status"] != "ended"]
    ended_rates = [it for it in rates if it["status"] == "ended"]
    active_cards = [c for c in cards if c["status"] != "ended"]
    ended_cards = [c for c in cards if c["status"] == "ended"]
    active_mvno = [m for m in mvno if m["status"] != "ended"]
    ended_mvno = [m for m in mvno if m["status"] == "ended"]
    all_items = list(rates) + list(cards) + list(mvno)
    active_count = len(active_rates) + len(active_cards) + len(active_mvno)
    ended_count = len(ended_rates) + len(ended_cards) + len(ended_mvno)
    rows = "\n".join(
        [bank_item_html(it) for it in active_rates + ended_rates]
        + [bank_card_html(c) for c in active_cards + ended_cards]
        + [bank_mvno_html(m) for m in active_mvno + ended_mvno]
    )
    html, n = re.subn(
        re.escape(BANK_START) + r".*?" + re.escape(BANK_END),
        lambda m: BANK_START + "\n" + rows + "\n      " + BANK_END,
        html,
        count=1,
        flags=re.S,
    )
    if n != 1:
        raise SystemExit("BANK_ITEMS_START / BANK_ITEMS_END markers not found in bank/index.html")
    stamp = max(str(it["checkedAt"]) for it in all_items).replace("-", ".")
    for pattern, value in (
        (r'(<span id="bankUpdated">)[^<]*(</span>)', stamp),
        (r'(<span id="bankTotalCount">)\d+(</span>)', str(len(all_items))),
        (r'(<span id="bankActiveCount">)\d+(</span>)', str(active_count)),
        (r'(<span id="bankEndedCount">)\d+(</span>)', str(ended_count)),
        (r'(<span id="bankCount" aria-live="polite">)\d+(개</span>)', str(active_count)),
    ):
        html, c = re.subn(pattern, lambda m, v=value: f"{m.group(1)}{v}{m.group(2)}", html, count=1)
        if c != 1:
            raise SystemExit(f"bank/index.html snapshot marker not found: {pattern}")
    html = ensure_ga4(html)
    if '/bank/" aria-current="page"' not in html or '>💰</span>재테크</a>' not in html:
        raise SystemExit("bank/index.html is missing the 8-tab nav current link")
    BANK_INDEX_PATH.write_text(html, encoding="utf-8")
    return len(all_items)


# ---------------------------------------------------------------------------
# 홈 상단 '오늘 꼭 챙길 TOP 3' · 통합 검색 인덱스 · 공통 도구(검색/찜/TOP5) 주입
# ---------------------------------------------------------------------------
TOP3_START = "<!-- TOP3_START -->"
TOP3_END = "<!-- TOP3_END -->"
TOP3_TAG = {"event": ("이벤트", "is-event"), "hotdeal": ("핫딜", "is-hot"), "bank": ("재테크", "is-bank")}
SAVED_PAGES = ("index.html", "hotdeal/index.html", "bank/index.html")
TOP5_PAGES = ("hotdeal/index.html", "sale/index.html", "bank/index.html")
SITE_PAGES = (
    "index.html", "hotdeal/index.html", "sale/index.html", "cvs/index.html", "bank/index.html",
    "guide/index.html", "calc/index.html", "quiz/index.html", "compare/index.html",
    "calendar/index.html", "checklist/index.html",
)
SEARCH_CSS = '<link rel="stylesheet" href="/assets/search.css">'
SEARCH_JS = '<script src="/assets/search.js" defer></script>'
SAVED_CSS = '<link rel="stylesheet" href="/assets/saved.css">'
SAVED_JS = '<script src="/assets/saved.js" defer></script>'
TOP5_CSS = '<link rel="stylesheet" href="/assets/top5.css">'
TOP5_JS = '<script src="/assets/top5.js" defer></script>'
SEARCH_BTN_HTML = (
    '<button type="button" class="search-btn" id="globalSearchBtn" aria-haspopup="dialog" '
    'aria-controls="globalSearchModal" aria-label="통합 검색" title="통합 검색">🔎</button>'
)
PIN_BTN_RE = re.compile(r'([ \t]*)(<button type="button" class="pin-btn" id="pinHomeBtn"[^>]*>📌 홈 화면 추가</button>)')


def deals_of(data):
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and isinstance(data.get("deals"), list):
        return data["deals"]
    return []


def pick_top3(events, deals, rates, today):
    """라이브 JSON만 보고 오늘의 TOP 3를 고른다(하드코딩·추측 0).
    ① 가장 빨리 마감하는 진행 중 무로그인 이벤트 ② isHot→isNew→최신 확인 핫딜 ③ 최고금리 진행 중 예적금/파킹통장."""
    today_s = today.isoformat()
    # ① 이벤트
    ev_pick = None
    dated = [ev for ev in events if not is_ended(ev, today) and ev.get("deadline")]
    if dated:
        ev_pick = sorted(dated, key=lambda ev: (days_left(ev.get("deadline"), today), str(ev.get("title") or "")))[0]
    else:
        undated = [ev for ev in events if not is_ended(ev, today)]
        ev_pick = sorted(undated, key=lambda ev: str(ev.get("title") or ""))[0] if undated else None
    # ② 핫딜
    deal_pick = None
    active_deals = []
    for i, d in enumerate(deals):
        if not isinstance(d, dict) or not d.get("title"):
            continue
        if str(d.get("status") or "").lower() == "ended":
            continue
        dl = d.get("deadline")
        if dl and str(dl) < today_s:
            continue
        active_deals.append((i, d))
    if active_deals:
        ordered = sorted(active_deals, key=lambda x: x[0])
        ordered.sort(key=lambda x: str(x[1].get("verifiedAt") or ""), reverse=True)
        ordered.sort(key=lambda x: (0 if x[1].get("isHot") else 1, 0 if x[1].get("isNew") else 1))
        deal_pick = ordered[0][1]
    # ③ 재테크(최고금리 진행 중)
    rate_pick = None
    active_rates = [
        (i, r) for i, r in enumerate(rates or [])
        if isinstance(r, dict) and r.get("status") != "ended" and float(r.get("maxRate") or 0) > 0
    ]
    if active_rates:
        active_rates.sort(key=lambda x: (-float(x[1]["maxRate"]), 0 if x[1].get("isHot") else 1, x[0]))
        rate_pick = active_rates[0][1]
    return {"event": ev_pick, "deal": deal_pick, "rate": rate_pick}


def top3_row_html(idx, kind, title, meta, href, ext):
    label, cls = TOP3_TAG[kind]
    tgt = ' target="_blank" rel="noopener noreferrer"' if ext else ""
    return (
        f'      <li class="top3-row"><a class="top3-link" href="{esc(href)}"{tgt}>'
        f'<span class="top3-rank" aria-hidden="true">{idx}</span>'
        f'<span class="top3-tag {cls}">{label}</span>'
        f'<span class="top3-title">{esc(title)}</span>'
        f'<span class="top3-meta">{esc(meta)}</span></a></li>'
    )


def build_top3(events, deals, rates, today):
    picks = pick_top3(events, deals, rates, today)
    rows = []
    ev = picks["event"]
    if ev:
        _, label = badge_for(ev, days_left(ev.get("deadline"), today))
        rows.append(top3_row_html(len(rows) + 1, "event", ev.get("title") or "", label, ev.get("url") or "#", True))
    d = picks["deal"]
    if d:
        price_bits = [d.get("discount"), d.get("price") or d.get("priceText")]
        meta = " ".join(str(x) for x in price_bits if x) or "특가"
        rows.append(top3_row_html(len(rows) + 1, "hotdeal", d.get("title") or "", meta, "/hotdeal/", False))
    r = picks["rate"]
    if r:
        rows.append(
            top3_row_html(
                len(rows) + 1, "bank", f"{r.get('bank')} {r.get('name')}",
                f"최고 연 {float(r.get('maxRate') or 0):.2f}%", f"/bank/#bank-{r.get('id')}", False,
            )
        )
    return "\n".join(rows)


def clip_text(value, limit):
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def build_search_index(events, high, coupons, always_points, deals, sales, rates, cards, mvno, cvs_data, today):
    """통합 검색용 정적 인덱스(search-index.json). 라이브 JSON에서만 만들고 초기 페이지 로드는 건드리지 않는다.
    이벤트·핫딜·세일·재테크·꿀팁은 객체 배열, 편의점 5,970여 건은 [상품명,브랜드,행사,개당가] 배열로 압축한다."""
    items = []

    def add(t, s, c, u, x=0):
        t = str(t or "").strip()
        u = str(u or "").strip()
        if not t or not u:
            return
        items.append({"t": t, "s": clip_text(s, 110), "c": c, "u": u, "x": 1 if x else 0})

    for ev in list(events or []) + list(high or []) + list(coupons or []):
        sub = " · ".join(str(p) for p in (ev.get("organizer"), ev.get("prize")) if p)
        add(ev.get("title"), sub, "event", ev.get("url"), 1)
    for it in always_points or []:
        add(it.get("title"), it.get("summary"), "event", it.get("url"), 1)
    for d in deals or []:
        if not isinstance(d, dict):
            continue
        price_bits = [d.get("discount"), d.get("price") or d.get("priceText")]
        sub = " · ".join(str(x) for x in [d.get("category"), " ".join(x for x in price_bits if x), d.get("source") or d.get("merchant")] if x)
        # 핫딜 결과는 사이트 안 필터 화면(/hotdeal/?q=)으로 보내 대가성 문구를 함께 보게 한다.
        add(d.get("title"), sub, "hotdeal", "/hotdeal/?q=" + quote(str(d.get("title") or "")), 0)
    for s in sales or []:
        if not isinstance(s, dict):
            continue
        sub = " · ".join(str(x) for x in [s.get("brand"), s.get("category"), s.get("periodLabel")] if x)
        add(s.get("title"), (sub + " · " + str(s.get("brand")) if s.get("brand") else sub), "sale", s.get("url"), 1)
    for r in rates or []:
        sub = f"{r.get('type')} · 최고 연 {float(r.get('maxRate') or 0):.2f}%" + (" · 종료" if r.get("status") == "ended" else "")
        add(f"{r.get('bank')} {r.get('name')}", sub, "bank", f"/bank/#bank-{r.get('id')}", 0)
    for c in cards or []:
        sub = f"{c.get('type')} · {c.get('sector')} · {c.get('benefits')}" + (" · 종료" if c.get("status") == "ended" else "")
        add(f"{c.get('bank')} {c.get('name')}", sub, "bank", f"/bank/#bank-{c.get('id')}", 0)
    for m in mvno or []:
        sub = f"알뜰폰 {m.get('network')}망 · {m.get('priceText')}({m.get('period')})" + (" · 종료" if m.get("status") == "ended" else "")
        add(f"{m.get('carrier')} {m.get('name')}", sub, "bank", f"/bank/#bank-{m.get('id')}", 0)
    for art in read_guide_articles(today):
        link = str(art.get("link") or "")
        u = "/" + link[len(SITE_URL):] if link.startswith(SITE_URL) else link
        add(art.get("title"), art.get("description"), "guide", u, 0)
    cvs = []
    for it in (cvs_data or {}).get("items", []):
        cvs.append([str(it.get("name") or ""), str(it.get("brand") or ""), str(it.get("promo") or ""), int(it.get("unitPrice") or 0)])
    payload = {"v": today.isoformat(), "items": items, "cvs": cvs}
    (ROOT / "search-index.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return len(items), len(cvs)


def ensure_site_tools():
    """전 메인 페이지에 통합 검색(🔎)·찜(saved)·TOP5 복사(top5) 자산 링크와 🔎 버튼을 멱등하게 넣는다.
    - 🔎 버튼은 기존 📌 홈 화면 추가 버튼 바로 옆(같은 줄)에 들어간다.
    - index.html은 빌드 막판에 새로 쓰이므로 이 함수를 main() 맨 끝에서 호출한다."""
    for rel in SITE_PAGES:
        path = ROOT / rel
        if not path.exists():
            raise SystemExit(f"site tools: page missing: {rel}")
        html = path.read_text(encoding="utf-8")
        before = html
        css = [SEARCH_CSS]
        js = [SEARCH_JS]
        if rel in SAVED_PAGES:
            css.append(SAVED_CSS)
            js.append(SAVED_JS)
        if rel in TOP5_PAGES:
            css.append(TOP5_CSS)
            js.append(TOP5_JS)
        for tag in css:
            if tag not in html:
                if "</head>" not in html:
                    raise SystemExit(f"site tools: </head> missing in {rel}")
                html = html.replace("</head>", tag + "\n</head>", 1)
        for tag in js:
            if tag not in html:
                if "</body>" not in html:
                    raise SystemExit(f"site tools: </body> missing in {rel}")
                html = html.replace("</body>", tag + "\n</body>", 1)
        if 'id="globalSearchBtn"' not in html:
            html, n = PIN_BTN_RE.subn(lambda m: m.group(1) + m.group(2) + "\n" + m.group(1) + SEARCH_BTN_HTML, html, count=1)
            if n != 1:
                raise SystemExit(f"site tools: pin button anchor missing in {rel}")
        for tag in css + js:
            if tag not in html:
                raise SystemExit(f"site tools: failed to inject {tag} in {rel}")
        if 'id="globalSearchBtn"' not in html:
            raise SystemExit(f"site tools: failed to inject the search button in {rel}")
        if html != before:
            path.write_text(html, encoding="utf-8")


def ensure_sitemap():
    """sitemap.xml에 /cvs/·/sale/를 추가하되 /compare/·/checklist/ 항목은 절대 지우지 않는다(멱등)."""
    if not SITEMAP_PATH.exists():
        raise SystemExit("sitemap.xml is missing")
    text = SITEMAP_PATH.read_text(encoding="utf-8")
    for required in ("compare", "checklist", "cvs", "sale"):
        if f"<loc>https://todayevent.github.io/{required}/</loc>" not in text and required == "compare":
            raise SystemExit("sitemap.xml is missing /compare/")
        if f"<loc>https://todayevent.github.io/{required}/</loc>" not in text and required == "checklist":
            raise SystemExit("sitemap.xml is missing /checklist/")
    changed = False
    today_stamp = (datetime.now(KST)).date().isoformat()
    for slug in ("cvs", "sale", "bank"):
        loc = f"<loc>https://todayevent.github.io/{slug}/</loc>"
        if loc not in text:
            entry = (
                "  <url>\n"
                f"    {loc}\n"
                f"    <lastmod>{today_stamp}</lastmod>\n"
                "    <changefreq>weekly</changefreq>\n"
                "    <priority>0.9</priority>\n"
                "  </url>\n"
            )
            if "</urlset>" not in text:
                raise SystemExit("sitemap.xml has no closing urlset tag")
            text = text.replace("</urlset>", entry + "</urlset>", 1)
            changed = True
    if changed:
        SITEMAP_PATH.write_text(text, encoding="utf-8")
    return True


# ===== 월별 고정 모음 페이지 (guide/monthly-YYYY-MM.html) =====
# events.json · high-winner.json · coupons.json · sales.json · cvs.json 의 실제 검증 데이터만 요약한다.
# 없는 미래 행사(예: 발표 전인 다음 달 편의점 1+1)는 지어내지 않는다.
MONTHLY_NAV = (
    '        <a href="/"><span class="nav-ico" aria-hidden="true">🎁</span>이벤트</a>\n'
    '        <a href="/hotdeal/"><span class="nav-ico" aria-hidden="true">🔥</span>핫딜</a>\n'
    '        <a href="/sale/"><span class="nav-ico" aria-hidden="true">🏷️</span>세일</a>\n'
    '        <a href="/cvs/"><span class="nav-ico" aria-hidden="true">🏪</span>편의점</a>\n'
    '        <a href="/bank/"><span class="nav-ico" aria-hidden="true">💰</span>재테크</a>\n'
    '        <a href="/guide/" aria-current="page"><span class="nav-ico" aria-hidden="true">💡</span>꿀팁</a>\n'
    '        <a href="/calc/"><span class="nav-ico" aria-hidden="true">🧮</span>계산기</a>\n'
    '        <a href="/quiz/"><span class="nav-ico" aria-hidden="true">🎮</span>게임</a>'
)
MONTHLY_FOOTER_LINKS = (
    '      <a href="/">이벤트</a>\n      <a href="/hotdeal/">핫딜</a>\n      <a href="/sale/">세일</a>\n'
    '      <a href="/cvs/">편의점</a>\n      <a href="/bank/">재테크</a>\n      <a href="/guide/">꿀팁</a>\n'
    '      <a href="/calc/">계산기</a>\n      <a href="/quiz/">게임</a>\n      <a href="/compare/">비교표</a>\n'
    '      <a href="/calendar/">2027 캘린더</a>\n      <a href="/checklist/">체크리스트</a>\n'
    '      <a href="../about.html">사이트 소개</a>\n      <a href="../privacy.html">개인정보 처리 안내</a>\n      <a href="../contact.html">문의 안내</a>'
)


def _md(deadline):
    """YYYY-MM-DD → M/D (표 표기용)."""
    dl = str(deadline or "")
    if len(dl) == 10 and dl[4] == "-":
        return f"{int(dl[5:7])}/{int(dl[8:10])}"
    return dl or "미정"


def _monthly_table(caption, headers, rows):
    th = "".join(f'<th scope="col">{esc(h)}</th>' for h in headers)
    if rows:
        body = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    else:
        body = f'<tr><td colspan="{len(headers)}">해당 항목이 없습니다.</td></tr>'
    return (
        f'<div class="table-wrap"><table class="table-wide"><caption class="sr-only">{esc(caption)}</caption>'
        f"<thead><tr>{th}</tr></thead><tbody>{body}</tbody></table></div>"
    )


def _ordered_month(items, today):
    """진행 중(마감 빠른 순) → 종료(최근 종료 순) 순서."""
    ongoing = [x for x in items if not is_ended(x, today)]
    ended = [x for x in items if is_ended(x, today)]
    ongoing.sort(key=lambda x: (x.get("deadline") or "9999-12-31", x.get("title") or ""))
    ended.sort(key=lambda x: (str(x.get("deadline") or ""),), reverse=True)
    return ongoing, ended


def _ev_rows(items):
    rows = []
    for ev in items:
        url = esc(ev.get("url"))
        title = esc(ev.get("title"))
        link = f'<a href="{url}" target="_blank" rel="noopener noreferrer">{title}</a>'
        rows.append([link, esc(ev.get("organizer") or ""), esc(ev.get("prize") or ""), esc(_md(ev.get("deadline")))])
    return rows


def _hw_rows(items, today):
    rows = []
    for ev in items:
        url = esc(ev.get("url"))
        title = esc(ev.get("title"))
        link = f'<a href="{url}" target="_blank" rel="noopener noreferrer">{title}</a>'
        dl = ev.get("deadlineText") or _md(ev.get("deadline"))
        mark = "종료" if is_ended(ev, today) else "진행"
        rows.append([link, esc(ev.get("organizer") or ""), esc(ev.get("winners") or ""), esc(str(dl)), esc(mark)])
    return rows


def _sale_rows(items):
    rows = []
    for it in items:
        url = esc(it["url"])
        brand = esc(it["brand"])
        title = esc(it["title"])
        link = f'<a href="{url}" target="_blank" rel="noopener noreferrer">{brand} · {title}</a>'
        rows.append([link, esc(it["summary"]), esc(it["periodLabel"]), esc(SALE_STATUS_LABEL.get(it["status"], it["status"]))])
    return rows


def _monthly_shell(slug, title, desc, h1, lede, meta_line, body_html, jsonld, today, back_link, related_html):
    url = f"{SITE_URL}guide/{slug}.html"
    ld = json.dumps(jsonld, ensure_ascii=False, indent=2)
    day = today.strftime("%Y.%m.%d")
    return f'''<!doctype html>
<html lang="ko">
<head>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-P83LCD21WN"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){{dataLayer.push(arguments);}}
    gtag('js', new Date());
    gtag('config', 'G-P83LCD21WN');
  </script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="google-site-verification" content="AqbaOCsPT1JjDfMwFLn4PfGN-3UmJYy6llRPB5SL3qw" />
<meta name="naver-site-verification" content="bd0d36e91e203d7e8b96494fb52dc17eee239d47" />
<title>{esc(title)} | 돈줍는날</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="돈줍는날">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://todayevent.github.io/assets/banner.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="351">
<meta property="og:image:alt" content="돈줍는날 일러스트 — 노트, 선물상자, 커피, 물음표 말풍선">
<meta property="article:published_time" content="{today.isoformat()}">
<meta property="article:modified_time" content="{today.isoformat()}">
<meta property="article:section" content="월별 모음">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="https://todayevent.github.io/assets/banner.png">
<meta name="twitter:image:alt" content="돈줍는날 일러스트 — 노트, 선물상자, 커피, 물음표 말풍선">
<meta name="theme-color" content="#f4f6f9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
<link rel="icon" href="../assets/icon.png" type="image/png" sizes="256x256">
<link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
<link rel="stylesheet" href="guide.css">
<script type="application/ld+json">
{ld}
</script>
<link rel="stylesheet" href="/assets/share-bar.css">
<link rel="stylesheet" href="/assets/related-bar.css">
  <link rel="stylesheet" href="/assets/site-nav.css">
</head>
<body>
<div class="wrap article-wrap">
  <header class="site-head">
    <div class="head-top">
      <a class="brand" href="/" aria-label="돈줍는날 홈으로">
        <img class="brand-icon" src="../assets/icon.png" alt="" width="56" height="56" decoding="async">
        <span class="brand-text">
          <span class="brand-name">돈줍는날</span>
          <span class="brand-sub">꿀팁 가이드</span>
        </span>
      </a>
      <nav class="top-nav" aria-label="주요 메뉴">
{MONTHLY_NAV}
      </nav>
    </div>
  </header>

  <nav class="back-row" aria-label="돌아가기">
    <a class="back-pill" href="/guide/">← 꿀팁 가이드</a>
    <a class="back-pill" href="{back_link}">이벤트 목록</a>
  </nav>

  <article>
    <header class="article-head">
      <span class="badge monthly">월별 모음</span>
      <h1>{esc(h1)}</h1>
      <p class="lede">{esc(lede)}</p>
      <div class="article-meta">
        <span>돈줍는날 편집팀</span>
        <span>{day}</span>
        <span>{esc(meta_line)}</span>
      </div>
    </header>

    <div class="article-body" style="margin-top:12px;">
{body_html}
    </div>
  </article>

{related_html}
  <footer class="footer">
    <nav class="footer-links" aria-label="사이트 안내">
{MONTHLY_FOOTER_LINKS}
    </nav>
    <p class="disclaimer">각 이벤트·세일의 마감·당첨 조건·혜택 내용은 공식 페이지 기준이며 변경될 수 있습니다.</p>
  </footer>
</div>
<script src="/assets/share-bar.js" defer></script>
</body>
</html>
'''


def build_monthly_pages(events, high, coupons, sales, cvs_data, today, cvs_dec=None):
    """guide/monthly-2026-12.html(12월 결산)과 guide/monthly-2027-01.html(2027년 1월 마감 모음)을 실제 데이터로 다시 쓴다.

    12월 결산의 편의점 요약은 전월 아카이브(cvs_dec, cvs-2026-12.json)가 있으면 그 데이터로 고정하고,
    현재 cvs.json(cvs_data)은 2027년 1월 편의점 요약에만 쓴다.
    """
    guide_dir = ROOT / "guide"
    if not guide_dir.is_dir():
        return []
    dec = "2026-12"
    jan = "2027-01"
    day_md = f"{today.month:02d}/{today.day:02d}"

    def dl_of(x):
        return str(x.get("deadline") or "")

    dec_ev = [e for e in events if dl_of(e).startswith(dec)]
    dec_hw = [e for e in high if dl_of(e).startswith(dec)]
    dec_cp = [e for e in coupons if dl_of(e).startswith(dec)]
    dec_sa = [s for s in sales if dl_of(s).startswith(dec)]
    dec_ev_on, dec_ev_end = _ordered_month(dec_ev, today)
    dec_hw_on, dec_hw_end = _ordered_month(dec_hw, today)
    dec_cp_on, dec_cp_end = _ordered_month(dec_cp, today)
    dec_sa_on = [s for s in dec_sa if not is_ended(s, today)]
    dec_sa_end = [s for s in dec_sa if is_ended(s, today)]

    cvs_dec = cvs_dec if isinstance(cvs_dec, dict) and cvs_dec.get("items") else cvs_data
    cvs_items = cvs_dec.get("items") or []
    brand_cnt = {k: 0 for k, _ in CVS_BRANDS}
    promo_cnt = {p: 0 for p in CVS_PROMOS}
    for it in cvs_items:
        b = it.get("brand")
        if b in brand_cnt:
            brand_cnt[b] += 1
        p = it.get("promo")
        if p in promo_cnt:
            promo_cnt[p] += 1
    # 2027년 1월 페이지용 — cvs.json이 2027-01일 때만 싣는다.
    jan_cvs_items = (cvs_data.get("items") or []) if str(cvs_data.get("month") or "") == jan else []
    jan_cvs_brand = {k: 0 for k, _ in CVS_BRANDS}
    jan_cvs_promo = {p: 0 for p in CVS_PROMOS}
    for it in jan_cvs_items:
        if it.get("brand") in jan_cvs_brand:
            jan_cvs_brand[it.get("brand")] += 1
        if it.get("promo") in jan_cvs_promo:
            jan_cvs_promo[it.get("promo")] += 1

    slug12 = "monthly-2026-12"
    title12 = f"2026년 12월 무로그인 이벤트·브랜드 세일 총결산 — 12월 마감 이벤트 {len(dec_ev)}건·편의점 1+1 {len(cvs_items):,}개"
    desc12 = (
        f"2026년 12월 한 달 동안 돈줍는날에 공식 페이지로 확인해 등록한 무로그인 이벤트 {len(dec_ev)}건"
        f"(종료 {len(dec_ev_end)}·진행 {len(dec_ev_on)})과 앱·로그인 500+ 이벤트 {len(dec_hw)}건, 쿠폰·포인트 {len(dec_cp)}건, "
        f"브랜드 세일 {len(dec_sa)}건, 12월 편의점 1+1·2+1 {len(cvs_items):,}개를 한 번에 정리한 12월 결산입니다. "
        f"{today.strftime('%Y.%m.%d')} 기준."
    )
    lede12 = (
        f"{today.strftime('%Y년 %m월 %d일')} 기준, 2026년 12월 안에 마감하는 무로그인 이벤트 {len(dec_ev)}건을 비롯해 "
        f"앱·로그인 500+ 이벤트 {len(dec_hw)}건, 쿠폰·포인트 {len(dec_cp)}건, 브랜드 세일 {len(dec_sa)}건, "
        f"편의점 1+1·2+1 {len(cvs_items):,}개를 실제 등록 데이터 그대로 모았습니다. 종료된 항목도 지우지 않고 '종료'로 표시합니다."
    )
    body12 = []
    body12.append(
        '<section class="card key-card" aria-labelledby="key12"><h2 id="key12">핵심만 먼저</h2><ul>'
        f'<li><strong>12월 마감 무로그인 이벤트 {len(dec_ev)}건</strong> — {day_md} 기준 진행 {len(dec_ev_on)}건 · 종료 {len(dec_ev_end)}건</li>'
        f'<li><strong>12월 마감 앱·로그인 500+ 이벤트 {len(dec_hw)}건</strong> — 진행 {len(dec_hw_on)}건 · 종료 {len(dec_hw_end)}건</li>'
        f'<li><strong>12월 쿠폰·포인트 {len(dec_cp)}건</strong> — 진행 {len(dec_cp_on)}건 · 종료 {len(dec_cp_end)}건</li>'
        f'<li><strong>12월 브랜드 세일 {len(dec_sa)}건</strong> — 진행 {len(dec_sa_on)}건 · 종료 {len(dec_sa_end)}건</li>'
        f'<li><strong>12월 편의점 1+1·2+1 {len(cvs_items):,}개</strong> — CU {brand_cnt.get("cu", 0):,} · GS25 {brand_cnt.get("gs25", 0):,} · 세븐일레븐 {brand_cnt.get("seven", 0):,} · 이마트24 {brand_cnt.get("emart24", 0):,}</li>'
        '</ul></section>'
    )
    body12.append(
        '<section class="card" aria-labelledby="ev12"><h2 id="ev12">1. 12월 마감 무로그인 이벤트 '
        f'{len(dec_ev)}건 (진행 {len(dec_ev_on)} · 종료 {len(dec_ev_end)})</h2>'
        + _monthly_table("2026년 12월 마감 무로그인 이벤트", ["이벤트", "주최", "경품", "마감"], _ev_rows(dec_ev_on + dec_ev_end))
        + '<p>마감 빠른 순으로 진행 중 항목을 먼저, 종료된 항목은 아래에 두었습니다. 전체 목록과 분류 필터는 <a href="/">이벤트 목록</a>에서 볼 수 있습니다.</p></section>'
    )
    body12.append(
        '<section class="card" aria-labelledby="hw12"><h2 id="hw12">2. 12월 마감 앱·로그인 500+ 이벤트 '
        f'{len(dec_hw)}건 (진행 {len(dec_hw_on)} · 종료 {len(dec_hw_end)})</h2>'
        + _monthly_table("2026년 12월 마감 앱·로그인 500+ 이벤트", ["이벤트", "주최", "당첨 인원", "마감", "상태"], _hw_rows(dec_hw_on + dec_hw_end, today))
        + '</section>'
    )
    body12.append(
        '<section class="card" aria-labelledby="cp12"><h2 id="cp12">3. 12월 쿠폰·포인트 '
        f'{len(dec_cp)}건 (진행 {len(dec_cp_on)} · 종료 {len(dec_cp_end)})</h2>'
        + _monthly_table("2026년 12월 마감 쿠폰·포인트", ["쿠폰·포인트", "주최", "혜택", "마감"], _ev_rows(dec_cp_on + dec_cp_end))
        + '</section>'
    )
    body12.append(
        '<section class="card" aria-labelledby="sa12"><h2 id="sa12">4. 12월 마감 브랜드 세일 '
        f'{len(dec_sa)}건 (진행 {len(dec_sa_on)} · 종료 {len(dec_sa_end)})</h2>'
        + _monthly_table("2026년 12월 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(dec_sa_on + dec_sa_end))
        + '<p>각 세일의 공식 페이지 링크와 카테고리 필터는 <a href="/sale/">브랜드 세일 코너</a>에서 확인하세요.</p></section>'
    )
    body12.append(
        '<section class="card" aria-labelledby="cvs12"><h2 id="cvs12">5. 12월 편의점 1+1·2+1 행사 요약 — '
        f'{len(cvs_items):,}개</h2>'
        + _monthly_table(
            "2026년 12월 편의점 1+1·2+1 브랜드별 개수",
            ["브랜드", "상품 수"],
            [[esc(name), f"{brand_cnt.get(key, 0):,}개"] for key, name in CVS_BRANDS],
        )
        + _monthly_table(
            "2026년 12월 편의점 1+1·2+1 행사 유형별 개수",
            ["행사 유형", "상품 수"],
            [[esc(p), f"{promo_cnt.get(p, 0):,}개"] for p in CVS_PROMOS],
        )
        + '<p>상품명·가격·개당 가격까지 전체 목록은 <a href="/cvs/">편의점 1+1·2+1 코너</a>에서 브랜드별로 검색할 수 있습니다. '
        + ('2027년 1월 편의점 행사는 <a href="/cvs/">편의점 코너</a>에 올라와 있습니다.</p></section>' if jan_cvs_items else '2027년 1월 편의점 행사는 발표 후 갱신합니다.</p></section>')
    )
    body12.append(
        '<section class="card" aria-labelledby="src12"><h2 id="src12">기준 및 출처</h2><ul>'
        f'<li>돈줍는날 등록 데이터 — events.json(무로그인 이벤트 {len(events)}건 중 12월 마감 {len(dec_ev)}건), high-winner.json({len(high)}건 중 12월 마감 {len(dec_hw)}건), coupons.json({len(coupons)}건 중 12월 마감 {len(dec_cp)}건), sales.json({len(sales)}건 중 12월 마감 {len(dec_sa)}건), cvs.json({len(cvs_items):,}개)</li>'
        f'<li>기준일 {today.strftime("%Y.%m.%d")} · 각 항목은 공식 페이지에서 확인한 내용만 실었고, 기간·재고·혜택은 변경될 수 있습니다.</li>'
        '<li>바로가기: <a href="/">이벤트</a> · <a href="/sale/">브랜드 세일</a> · <a href="/cvs/">편의점</a> · <a href="/guide/monthly-2027-01.html">2027년 1월 마감 모음</a></li>'
        '</ul></section>'
    )
    rel12 = (
        '  <nav class="related-bar" aria-label="이어서 보기"><span class="related-k">이어서 보기</span>'
        '<a href="/guide/monthly-2027-01.html">🗓 2027년 1월 모음</a><a href="/">🎁 이벤트</a>'
        '<a href="/sale/">🏷️ 세일</a><a href="/cvs/">🏪 편의점</a>'
        '<a href="/bank/">💰 재테크</a><a href="/calendar/">🗓️ 캘린더</a></nav>'
    )
    ld12 = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Article",
                "@id": f"{SITE_URL}guide/{slug12}.html#article",
                "headline": title12,
                "description": desc12,
                "inLanguage": "ko-KR",
                "datePublished": today.isoformat(),
                "dateModified": today.isoformat(),
                "articleSection": "월별 모음",
                "author": {"@type": "Organization", "name": "돈줍는날", "url": SITE_URL},
                "publisher": {"@type": "Organization", "name": "돈줍는날", "logo": {"@type": "ImageObject", "url": SITE_URL + "assets/icon.png"}},
                "image": SITE_URL + "assets/banner.png",
                "mainEntityOfPage": {"@type": "WebPage", "@id": f"{SITE_URL}guide/{slug12}.html"},
                "isPartOf": {"@type": "CollectionPage", "@id": SITE_URL + "guide/", "name": "꿀팁 가이드"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "돈줍는날", "item": SITE_URL},
                    {"@type": "ListItem", "position": 2, "name": "꿀팁 가이드", "item": SITE_URL + "guide/"},
                    {"@type": "ListItem", "position": 3, "name": "2026년 12월 무로그인 이벤트·브랜드 세일 총결산", "item": f"{SITE_URL}guide/{slug12}.html"},
                ],
            },
        ],
    }
    html12 = _monthly_shell(slug12, title12, desc12, title12, lede12, "약 6분", "\n".join(body12), ld12, today, "/", rel12)
    html12 = ensure_ga4(html12)
    (guide_dir / f"{slug12}.html").write_text(html12, encoding="utf-8")

    # ---- 2027년 1월 마감 모음 (2027-01-01 이후 마감만, 100% 현재 등록 데이터) ----
    slug1 = "monthly-2027-01"
    jan_ev = [e for e in events if dl_of(e) >= f"{jan}-01"]
    jan_hw = [e for e in high if dl_of(e) >= f"{jan}-01"]
    jan_cp = [e for e in coupons if dl_of(e) >= f"{jan}-01"]
    jan_sa = [s for s in sales if dl_of(s) >= f"{jan}-01"]
    jan_ev_m = [e for e in jan_ev if dl_of(e).startswith(jan)]
    jan_ev_l = [e for e in jan_ev if dl_of(e) > f"{jan}-31"]
    jan_hw_m = [e for e in jan_hw if dl_of(e).startswith(jan)]
    jan_hw_l = [e for e in jan_hw if dl_of(e) > f"{jan}-31"]
    jan_sa_m = [s for s in jan_sa if dl_of(s).startswith(jan)]
    jan_sa_l = [s for s in jan_sa if dl_of(s) > f"{jan}-31"]
    jan_ev_m.sort(key=lambda x: (dl_of(x), x.get("title") or ""))
    jan_hw_m.sort(key=lambda x: (dl_of(x), x.get("title") or ""))
    jan_cp.sort(key=lambda x: (dl_of(x), x.get("title") or ""))
    jan_sa_m.sort(key=lambda x: (dl_of(x), x.get("brand") or ""))
    jan_ev_l.sort(key=lambda x: (dl_of(x), x.get("title") or ""))
    jan_hw_l.sort(key=lambda x: (dl_of(x), x.get("title") or ""))
    jan_sa_l.sort(key=lambda x: (dl_of(x), x.get("brand") or ""))

    jan_cvs_title_bit = f"·편의점 1+1 {len(jan_cvs_items):,}개" if jan_cvs_items else ""
    title1 = f"2027년 1월 마감 무로그인 이벤트·브랜드 세일 모음 — 1월 마감 이벤트 {len(jan_ev_m)}건·세일 {len(jan_sa_m)}건{jan_cvs_title_bit}"
    desc1 = (
        f"{today.strftime('%Y.%m.%d')} 기준 돈줍는날에 등록된 이벤트 중 2027년 1월에 마감하는 무로그인 이벤트 {len(jan_ev_m)}건"
        f"(2월 이후 마감 {len(jan_ev_l)}건 별도), 앱·로그인 500+ 이벤트 {len(jan_hw_m)}건, 쿠폰·포인트 {len(jan_cp)}건, "
        f"브랜드 세일 {len(jan_sa_m)}건(2월 이후 마감 {len(jan_sa_l)}건 별도)을 마감 빠른 순으로 정리했습니다. "
        + (f"2027년 1월 편의점 1+1·2+1 행사 {len(jan_cvs_items):,}개를 브랜드별로 함께 정리했습니다." if jan_cvs_items else "2027년 1월 편의점 1+1 행사는 발표 전이라 싣지 않았습니다.")
    )
    lede1 = (
        f"2027년 1월에 마감하는 이벤트만 골라 마감 빠른 순으로 모았습니다. {today.strftime('%Y.%m.%d')} 기준 등록 데이터가 "
        "유일한 기준이며, "
        + (f"2027년 1월 편의점 1+1·2+1 행사 {len(jan_cvs_items):,}개도 브랜드별로 정리했습니다." if jan_cvs_items else "2027년 1월 편의점 1+1·2+1 행사는 1월 1일 발표 전이라 아직 싣지 않았습니다.")
    )
    jan_cvs_key_li = (
        f'<li><strong>2027년 1월 편의점 1+1·2+1 {len(jan_cvs_items):,}개</strong> — CU {jan_cvs_brand.get("cu", 0):,} · GS25 {jan_cvs_brand.get("gs25", 0):,} · 세븐일레븐 {jan_cvs_brand.get("seven", 0):,} · 이마트24 {jan_cvs_brand.get("emart24", 0):,} · <a href="/cvs/">편의점 코너</a>에서 검색</li>'
        if jan_cvs_items else
        '<li>2027년 1월 편의점 1+1·2+1 행사는 1월 1일 공개 전이라 아직 목록에 없습니다. 12월 행사는 <a href="/guide/monthly-2026-12.html">12월 결산</a> 참고.</li>'
    )
    body1 = []
    body1.append(
        '<section class="card key-card" aria-labelledby="key1"><h2 id="key1">핵심만 먼저</h2><ul>'
        f'<li><strong>2027년 1월 마감 무로그인 이벤트 {len(jan_ev_m)}건</strong> — 2월 이후 마감 {len(jan_ev_l)}건은 아래에 따로 정리</li>'
        f'<li><strong>2027년 1월 마감 앱·로그인 500+ 이벤트 {len(jan_hw_m)}건</strong> — 2월 이후 마감 {len(jan_hw_l)}건</li>'
        f'<li><strong>2027년 1월 마감 쿠폰·포인트 {len(jan_cp)}건</strong></li>'
        f'<li><strong>2027년 1월 마감 브랜드 세일 {len(jan_sa_m)}건</strong> — 2월 이후까지 {len(jan_sa_l)}건</li>'
        + jan_cvs_key_li
        + '</ul></section>'
    )
    body1.append(
        '<section class="card" aria-labelledby="ev1"><h2 id="ev1">1. 2027년 1월 마감 무로그인 이벤트 '
        f'{len(jan_ev_m)}건</h2>'
        + _monthly_table("2027년 1월 마감 무로그인 이벤트", ["이벤트", "주최", "경품", "마감"], _ev_rows(jan_ev_m))
        + '</section>'
    )
    body1.append(
        '<section class="card" aria-labelledby="hwev1"><h2 id="hwev1">2. 2027년 1월 마감 앱·로그인 500+ 이벤트 '
        f'{len(jan_hw_m)}건</h2>'
        + _monthly_table("2027년 1월 마감 앱·로그인 500+ 이벤트", ["이벤트", "주최", "당첨 인원", "마감", "상태"], _hw_rows(jan_hw_m, today))
        + '</section>'
    )
    body1.append(
        '<section class="card" aria-labelledby="cp1"><h2 id="cp1">3. 2027년 1월 마감 쿠폰·포인트 '
        f'{len(jan_cp)}건</h2>'
        + _monthly_table("2027년 1월 마감 쿠폰·포인트", ["쿠폰·포인트", "주최", "혜택", "마감"], _ev_rows(jan_cp))
        + '</section>'
    )
    body1.append(
        '<section class="card" aria-labelledby="sa1"><h2 id="sa1">4. 2027년 1월 마감 브랜드 세일 '
        f'{len(jan_sa_m)}건</h2>'
        + _monthly_table("2027년 1월 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(jan_sa_m))
        + '</section>'
    )
    if jan_cvs_items:
        body1.append(
            '<section class="card" aria-labelledby="cvs1"><h2 id="cvs1">5. 2027년 1월 편의점 1+1·2+1 행사 — '
            f'{len(jan_cvs_items):,}개</h2>'
            + _monthly_table(
                "2027년 1월 편의점 1+1·2+1 브랜드별 개수",
                ["브랜드", "상품 수"],
                [[esc(name), f"{jan_cvs_brand.get(key, 0):,}개"] for key, name in CVS_BRANDS],
            )
            + _monthly_table(
                "2027년 1월 편의점 1+1·2+1 행사 유형별 개수",
                ["행사 유형", "상품 수"],
                [[esc(p), f"{jan_cvs_promo.get(p, 0):,}개"] for p in CVS_PROMOS],
            )
            + '<p>행사 기간은 1월 1일~31일이며 주류·담배·의약품·건강기능식품·성인용품·반려동물용품은 뺀 목록입니다. 상품명·가격·개당 가격까지 전체 목록은 <a href="/cvs/">편의점 1+1·2+1 코너</a>에서 브랜드별로 검색할 수 있습니다.</p></section>'
        )
    extra_bits = []
    if jan_ev_l:
        extra_bits.append(
            f'<h3>2월 이후 마감 무로그인 이벤트 {len(jan_ev_l)}건</h3>'
            + _monthly_table("2027년 2월 이후 마감 무로그인 이벤트", ["이벤트", "주최", "경품", "마감"], _ev_rows(jan_ev_l))
        )
    if jan_hw_l:
        extra_bits.append(
            f'<h3>2월 이후 마감 앱·로그인 500+ 이벤트 {len(jan_hw_l)}건</h3>'
            + _monthly_table("2027년 2월 이후 마감 앱·로그인 500+ 이벤트", ["이벤트", "주최", "당첨 인원", "마감", "상태"], _hw_rows(jan_hw_l, today))
        )
    if jan_sa_l:
        extra_bits.append(
            f'<h3>2월 이후까지 진행하는 브랜드 세일 {len(jan_sa_l)}건</h3>'
            + _monthly_table("2027년 2월 이후 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(jan_sa_l))
        )
    if extra_bits:
        later_no = "6" if jan_cvs_items else "5"
        body1.append(
            f'<section class="card" aria-labelledby="later1"><h2 id="later1">{later_no}. 2월 이후에도 이어지는 항목</h2>'
            + "".join(extra_bits)
            + '</section>'
        )
    body1.append(
        '<section class="card" aria-labelledby="src1"><h2 id="src1">기준 및 출처</h2><ul>'
        f'<li>돈줍는날 등록 데이터 — events.json(2027년 1월 이후 마감 {len(jan_ev)}건), high-winner.json({len(jan_hw)}건), coupons.json({len(jan_cp)}건), sales.json({len(jan_sa)}건)</li>'
        f'<li>기준일 {today.strftime("%Y.%m.%d")} · 새 이벤트가 등록되면 목록이 바뀔 수 있으니 참여 전 공식 페이지에서 마감일·조건을 확인하세요.</li>'
        '<li>바로가기: <a href="/">이벤트</a> · <a href="/sale/">브랜드 세일</a> · <a href="/guide/monthly-2026-12.html">2026년 12월 결산</a></li>'
        '</ul></section>'
    )
    rel1 = (
        '  <nav class="related-bar" aria-label="이어서 보기"><span class="related-k">이어서 보기</span>'
        '<a href="/guide/monthly-2026-12.html">📅 12월 결산</a><a href="/">🎁 이벤트</a>'
        '<a href="/sale/">🏷️ 세일</a><a href="/bank/">💰 재테크</a>'
        '<a href="/calendar/">🗓️ 캘린더</a></nav>'
    )
    ld1 = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Article",
                "@id": f"{SITE_URL}guide/{slug1}.html#article",
                "headline": title1,
                "description": desc1,
                "inLanguage": "ko-KR",
                "datePublished": today.isoformat(),
                "dateModified": today.isoformat(),
                "articleSection": "월별 모음",
                "author": {"@type": "Organization", "name": "돈줍는날", "url": SITE_URL},
                "publisher": {"@type": "Organization", "name": "돈줍는날", "logo": {"@type": "ImageObject", "url": SITE_URL + "assets/icon.png"}},
                "image": SITE_URL + "assets/banner.png",
                "mainEntityOfPage": {"@type": "WebPage", "@id": f"{SITE_URL}guide/{slug1}.html"},
                "isPartOf": {"@type": "CollectionPage", "@id": SITE_URL + "guide/", "name": "꿀팁 가이드"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "돈줍는날", "item": SITE_URL},
                    {"@type": "ListItem", "position": 2, "name": "꿀팁 가이드", "item": SITE_URL + "guide/"},
                    {"@type": "ListItem", "position": 3, "name": "2027년 1월 마감 무로그인 이벤트·브랜드 세일 모음", "item": f"{SITE_URL}guide/{slug1}.html"},
                ],
            },
        ],
    }
    html1 = _monthly_shell(slug1, title1, desc1, title1, lede1, "약 5분", "\n".join(body1), ld1, today, "/", rel1)
    html1 = ensure_ga4(html1)
    (guide_dir / f"{slug1}.html").write_text(html1, encoding="utf-8")
    return [slug12, slug1]


def ensure_monthly_sitemap(monthly_pages):
    """월별 고정 모음 페이지를 sitemap.xml에 추가(멱등)."""
    if not monthly_pages:
        return
    if not SITEMAP_PATH.exists():
        raise SystemExit("sitemap.xml is missing")
    text = SITEMAP_PATH.read_text(encoding="utf-8")
    today_stamp = (datetime.now(KST)).date().isoformat()
    changed = False
    for slug in monthly_pages:
        u = f"{SITE_URL}guide/{slug}.html"
        loc = f"<loc>{u}</loc>"
        if loc not in text:
            entry = (
                "  <url>\n"
                f"    {loc}\n"
                f"    <lastmod>{today_stamp}</lastmod>\n"
                "    <changefreq>weekly</changefreq>\n"
                "    <priority>0.8</priority>\n"
                "  </url>\n"
            )
            if "</urlset>" not in text:
                raise SystemExit("sitemap.xml has no closing urlset tag")
            text = text.replace("</urlset>", entry + "</urlset>", 1)
            changed = True
    if changed:
        SITEMAP_PATH.write_text(text, encoding="utf-8")


def main():
    events = json.loads(EVENTS_PATH.read_text(encoding="utf-8"))
    if not isinstance(events, list):
        raise SystemExit("events.json must be a JSON array")
    today = datetime.now(KST).date()
    ordered = sorted(events, key=lambda ev: sort_key(ev, today))
    # 종료된 이벤트는 삭제하지 않고 기본 문제(진행 중) 뒤에 그대로 싣는다.
    # 브라우저는 기본 화면에서 진행 중만 보여 주고, '종료' 칩을 누르면 종료 목록을 다시 그린다.
    cut_ongoing = [ev for ev in ordered if not is_ended(ev, today)]
    cut_ended = [ev for ev in ordered if is_ended(ev, today)]
    first_page = cut_ongoing[:PAGE_SIZE]
    row_blocks = [row_html(ev, today) for ev in first_page]
    if row_blocks:
        row_blocks.insert(min(BANNER_AFTER_ROW, len(row_blocks)), COUPANG_BANNER_HTML)
    row_blocks.extend(row_html(ev, today) for ev in cut_ended)
    rows = "\n".join(row_blocks)

    high = json.loads(HIGH_WINNER_PATH.read_text(encoding="utf-8"))
    if not isinstance(high, list):
        raise SystemExit("high-winner.json must be a JSON array")
    hw_ordered = sorted(high, key=lambda ev: hw_sort_key(ev, today))
    hw_ongoing = [ev for ev in hw_ordered if not is_ended(ev, today)]
    hw_ended = [ev for ev in hw_ordered if is_ended(ev, today)]
    hw_rows = "\n".join(
        hw_row_html(ev, today) for ev in (hw_ongoing[:PAGE_SIZE] + hw_ended)
    )

    coupons = json.loads(COUPONS_PATH.read_text(encoding="utf-8"))
    if not isinstance(coupons, list):
        raise SystemExit("coupons.json must be a JSON array")
    # 무로그인 이벤트(events.json)와 쿠폰·포인트(coupons.json)는 독립 관리한다.
    if any(ev.get("category") == "쿠폰·포인트" for ev in events):
        raise SystemExit("events.json still contains a 쿠폰·포인트 entry; move it to coupons.json")
    overlap = sorted(
        {str(ev.get("id")) for ev in events} & {str(ev.get("id")) for ev in coupons}
    )
    if overlap:
        raise SystemExit(f"duplicate ids across events.json and coupons.json: {overlap[:5]}")
    coupon_ordered = sorted(coupons, key=lambda ev: sort_key(ev, today))
    coupon_ongoing = [ev for ev in coupon_ordered if not is_ended(ev, today)]
    coupon_ended = [ev for ev in coupon_ordered if is_ended(ev, today)]
    coupon_rows = "\n".join(
        row_html(ev, today, "cp") for ev in (coupon_ongoing[:PAGE_SIZE] + coupon_ended)
    )

    html = INDEX_PATH.read_text(encoding="utf-8")
    html = ensure_ga4(html)
    html = ensure_share_bar(html)
    html = ensure_naver_verification(html)
    html = ensure_rss_alternate(html)
    assert_eight_tab_nav(html)
    assert_event_subtabs(html)
    new_html, count = re.subn(
        r"(<!-- EVENTS_START -->).*?(<!-- EVENTS_END -->)",
        lambda m: m.group(1) + "\n" + rows + "\n    " + m.group(2),
        html,
        count=1,
        flags=re.S,
    )
    if count != 1:
        raise SystemExit("EVENTS_START / EVENTS_END markers not found in index.html")

    new_html, hw_count = re.subn(
        r"(<!-- HW_EVENTS_START -->).*?(<!-- HW_EVENTS_END -->)",
        lambda m: m.group(1) + "\n" + hw_rows + "\n    " + m.group(2),
        new_html,
        count=1,
        flags=re.S,
    )
    if hw_count != 1:
        raise SystemExit("HW_EVENTS_START / HW_EVENTS_END markers not found in index.html")

    if coupon_rows:
        coupon_body = "\n" + coupon_rows + "\n    "
    else:
        coupon_body = "\n    "
    new_html, coupon_count = re.subn(
        r"(<!-- COUPON_EVENTS_START -->).*?(<!-- COUPON_EVENTS_END -->)",
        lambda m: m.group(1) + coupon_body + m.group(2),
        new_html,
        count=1,
        flags=re.S,
    )
    if coupon_count != 1:
        raise SystemExit("COUPON_EVENTS_START / COUPON_EVENTS_END markers not found in index.html")

    always_points = json.loads(ALWAYS_POINTS_PATH.read_text(encoding="utf-8"))
    if not isinstance(always_points, list) or not always_points:
        raise SystemExit("always-points.json must be a non-empty JSON array")
    always_section = always_points_section(always_points)
    new_html, always_count = re.subn(
        r"(<!-- ALWAYS_POINTS_START -->).*?(<!-- ALWAYS_POINTS_END -->)",
        lambda m: m.group(1) + "\n" + always_section + "\n  " + m.group(2),
        new_html,
        count=1,
        flags=re.S,
    )
    if always_count != 1:
        raise SystemExit("ALWAYS_POINTS_START / ALWAYS_POINTS_END markers not found in index.html")

    ongoing = sum(1 for ev in ordered if not is_ended(ev, today))
    urgent = sum(1 for ev in ordered if (days_left(ev.get("deadline"), today) is not None and 0 <= days_left(ev.get("deadline"), today) <= 3) and not is_ended(ev, today))
    latest = max((ev.get("updatedAt") for ev in ordered if ev.get("updatedAt")), default=today.isoformat())

    new_html = re.sub(r'(<div class="stat-value" id="statOngoing">)\d+(</div>)', rf"\g<1>{ongoing}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value" id="statUrgent">)\d+(</div>)', rf"\g<1>{urgent}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value date" id="statUpdated">)[^<]*(</div>)', rf"\g<1>{latest.replace('-', '.')}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<span id="listCount">)[^<]*(</span>)', rf"\g<1>{len(cut_ongoing)}개\g<2>", new_html, count=1)
    new_html = re.sub(r'(<span id="hwListCount">)[^<]*(</span>)', rf"\g<1>{len(hw_ongoing)}개\g<2>", new_html, count=1)
    new_html = re.sub(r'(<span id="couponListCount">)[^<]*(</span>)', rf"\g<1>{len(coupon_ongoing)}개\g<2>", new_html, count=1)

    cvs_data = load_cvs()
    cvs_counts = build_cvs_page(cvs_data)
    sales_data = load_sales()
    sale_count = build_sale_page(sales_data)
    bank_rates = load_bank_rates()
    bank_cards = load_bank_cards()
    bank_mvno = load_bank_mvno()
    bank_count = build_bank_page(bank_rates, bank_cards, bank_mvno)
    # 12월 결산 페이지는 전월 아카이브(cvs-2026-12.json)가 있으면 그 데이터로 고정한다.
    cvs_dec_data = cvs_data
    cvs_arch_path = ROOT / "cvs-2026-12.json"
    if str(cvs_data.get("month") or "") != "2026-12" and cvs_arch_path.exists():
        try:
            _arch = json.loads(cvs_arch_path.read_text(encoding="utf-8"))
            if isinstance(_arch, dict) and _arch.get("items"):
                cvs_dec_data = _arch
        except Exception:
            pass
    monthly_pages = build_monthly_pages(events, high, coupons, sales_data, cvs_data, today, cvs_dec=cvs_dec_data)
    ensure_monthly_sitemap(monthly_pages)
    ensure_sitemap()

    # 홈 상단 '오늘 꼭 챙길 TOP 3' 정적 스냅샷(브라우저 스크립트가 라이브 JSON으로 다시 그린다) + 통합 검색 인덱스
    deals_data = json.loads((ROOT / "hotdeal" / "deals.json").read_text(encoding="utf-8"))
    deals_list = deals_of(deals_data)
    top3_rows = build_top3(events, deals_list, bank_rates, today)
    new_html, top3_count = re.subn(
        re.escape(TOP3_START) + r".*?" + re.escape(TOP3_END),
        lambda m: TOP3_START + "\n" + top3_rows + "\n      " + TOP3_END,
        new_html,
        count=1,
        flags=re.S,
    )
    if top3_count != 1:
        raise SystemExit("TOP3_START / TOP3_END markers not found in index.html")
    new_html, top3_asof = re.subn(
        r'(<span class="top3-asof" id="top3Asof">)[^<]*(</span>)',
        lambda m: f"{m.group(1)}{today.strftime('%Y.%m.%d')} 기준{m.group(2)}",
        new_html,
        count=1,
    )
    if top3_asof != 1:
        raise SystemExit("top3Asof marker not found in index.html")
    search_items, search_cvs = build_search_index(
        events, high, coupons, always_points, deals_list, sales_data, bank_rates, bank_cards, bank_mvno, cvs_data, today
    )

    new_html = ensure_ga4(new_html)
    new_html = ensure_share_bar(new_html)
    new_html = ensure_naver_verification(new_html)
    new_html = ensure_rss_alternate(new_html)
    assert_eight_tab_nav(new_html)
    assert_event_subtabs(new_html)
    INDEX_PATH.write_text(new_html, encoding="utf-8")
    ensure_site_tools()
    rss_items = build_rss(events, high, coupons, today)
    print(
        f"Built index.html: {len(events)} events, high-winner={len(high)}, coupons={len(coupons)}, "
        f"always-points={len(always_points)}, ongoing={ongoing}, urgent={urgent}, updated={latest} (KST {today})"
    )
    print(f"Built rss.xml: {rss_items} items (RSS 2.0, KST +0900)")
    print(
        f"Built cvs/index.html: {len(cvs_data['items'])} items (CU {cvs_counts['cu']} · GS25 {cvs_counts['gs25']} "
        f"· 세븐 {cvs_counts['seven']} · 이마트24 {cvs_counts['emart24']}), month={cvs_data['month']}, updatedAt={cvs_data['updatedAt']}"
    )
    print(f"Built sale/index.html: {sale_count} brand sales")
    print(
        f"Built bank/index.html: {bank_count} items (rates={len(bank_rates)}, cards={len(bank_cards)}, mvno={len(bank_mvno)}, "
        f"active={sum(1 for it in bank_rates + bank_cards + bank_mvno if it['status'] != 'ended')}, "
        f"ended={sum(1 for it in bank_rates + bank_cards + bank_mvno if it['status'] == 'ended')})"
    )
    print(f"Built monthly pages: {', '.join(monthly_pages)}")
    print(f"Built TOP 3 snapshot: {top3_rows.count('<li class=')} rows; search-index.json: {search_items} items + {search_cvs} cvs")
    print("Ensured site tools: global search button/assets on", len(SITE_PAGES), "pages")


if __name__ == "__main__":
    main()
