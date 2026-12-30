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

ROOT = Path(__file__).resolve().parent
EVENTS_PATH = ROOT / "events.json"
HIGH_WINNER_PATH = ROOT / "high-winner.json"
COUPONS_PATH = ROOT / "coupons.json"
ALWAYS_POINTS_PATH = ROOT / "always-points.json"
CVS_PATH = ROOT / "cvs.json"
CVS_INDEX_PATH = ROOT / "cvs" / "index.html"
SALES_PATH = ROOT / "sales.json"
SALE_INDEX_PATH = ROOT / "sale" / "index.html"
SITEMAP_PATH = ROOT / "sitemap.xml"
INDEX_PATH = ROOT / "index.html"
RSS_PATH = ROOT / "rss.xml"
KST = timezone(timedelta(hours=9))

SITE_URL = "https://todayevent.github.io/"
RSS_URL = SITE_URL + "rss.xml"
SITE_NAME = "오늘의 줍줍노트"
RSS_CHANNEL_DESC = (
    "로그인 없이 참여하는 무로그인 퀴즈·단순응모 이벤트를 마감 빠른 순으로 정리하고, "
    "오늘의 핫딜·특가와 꿀팁 가이드, 생활 계산기, 편의점 1+1·2+1 행사, 손익 비교표, 2027 생활 캘린더, 무료 체크리스트를 함께 제공합니다."
)
RSS_ALTERNATE_LINK = (
    '<link rel="alternate" type="application/rss+xml" title="오늘의 줍줍노트" '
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

# 상단 8탭 내비게이션 최종 순서(1줄: 이벤트·핫딜·편의점·세일 / 2줄: 계산기·캘린더·테스트·꿀팁).
# 2026-12-29 🏷️ 세일(/sale/) 신설과 함께 비교표·체크는 상단 8탭에서 내리고 footer-links·더 둘러보기와 sitemap에 남긴다.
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
    'href="/cvs/"><span class="nav-ico" aria-hidden="true">🏪</span>편의점</a>',
    'href="/sale/"><span class="nav-ico" aria-hidden="true">🏷️</span>세일</a>',
    f'href="/calc/"><span class="nav-ico" aria-hidden="true">{CALC_ICON_SVG}</span>계산기</a>',
    'href="/calendar/"><span class="nav-ico" aria-hidden="true">🗓️</span>캘린더</a>',
    'href="/quiz/"><span class="nav-ico" aria-hidden="true">🧪</span>테스트</a>',
    'href="/guide/"><span class="nav-ico" aria-hidden="true">💡</span>꿀팁</a>',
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
    main_title = read_title(main_html) or "오늘의 줍줍노트 — 무로그인 퀴즈·단순응모 마감순 정리"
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

    extra_sections = (
        ("sale", "브랜드 세일 총정리 — 올리브영·버거킹·스타벅스·이마트 등 진행 중·예정 세일",
         "올리브영·버거킹·KFC·배스킨라빈스·무신사·29CM·W컨셉·이마트·롯데마트·다이소 등 공식 페이지에서 확인한 최신 브랜드 세일을 기간·혜택과 함께 정리했습니다. 카테고리별로 골라 보고 공식 페이지로 바로 이동하세요.", 6),
        ("cvs", "2026년 12월 편의점 1+1·2+1 총정리 — CU·GS25·세븐일레븐·이마트24",
         "CU·GS25·세븐일레븐·이마트24 12월 1+1·2+1 행사 상품 전체를 정가와 개당 가격으로 정리했습니다. 음료·간식·식품·생필품을 4대 편의점 브랜드별로 검색·필터해 비교해 보세요.", 6),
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
    return (
        f'      <article class="hw-card{closed_class}" data-id="{esc(ev.get("id"))}" data-tags="{tag_attr}"{ended_attr}>\n'
        f'        <div class="hw-top">\n'
        f'          <span class="hw-winners">{esc(ev.get("winners"))}</span>\n'
        f'          <span class="dday hw-dday {cls}">{esc(label)}</span>\n'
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
SITE_PROMO_NOTE = "오늘의 줍줍노트: https://todayevent.github.io/"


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


def row_html(ev, today):
    d = days_left(ev.get("deadline"), today)
    cls, label = badge_for(ev, d)
    closed_class = " is-closed" if is_ended(ev, today) else ""
    ended_attr = " data-ended=\"1\"" if is_ended(ev, today) else ""
    url = esc(ev.get("url"))
    title = esc(ev.get("title"))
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
        f'data-deadline="{deadline_attr}" data-updated="{updated_attr}" data-hay="{hay}">\n'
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
    for slug in ("cvs", "sale"):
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
        row_html(ev, today) for ev in (coupon_ongoing[:PAGE_SIZE] + coupon_ended)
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
    ensure_sitemap()

    new_html = ensure_ga4(new_html)
    new_html = ensure_share_bar(new_html)
    new_html = ensure_naver_verification(new_html)
    new_html = ensure_rss_alternate(new_html)
    assert_eight_tab_nav(new_html)
    assert_event_subtabs(new_html)
    INDEX_PATH.write_text(new_html, encoding="utf-8")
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


if __name__ == "__main__":
    main()
