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
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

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
    "오늘 안 챙기면 손해! 이벤트·파격 핫딜·브랜드 세일·편의점 1+1·재테크(특판·카드·알뜰폰)·꿀팁 가이드·생활 계산기·게임을 "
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


# 마감일로 쓰이는 필드 후보(코너마다 이름이 달라 공통 헬퍼로 판정한다).
DEADLINE_FIELDS = ("deadline", "eventEnd", "endDate", "expiresAt", "end")


def parse_ymd(value):
    """'YYYY-MM-DD' → date. 형식이 아니면 None."""
    s = str(value or "").strip()[:10]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return None
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        return None


def deadline_date(item, fields=DEADLINE_FIELDS):
    if not isinstance(item, dict):
        return None
    for key in fields:
        d = parse_ymd(item.get(key))
        if d is not None:
            return d
    return None


def deadline_passed(item, today, fields=DEADLINE_FIELDS):
    """KST 오늘 기준 마감일이 지났는지. 당일(== today)은 아직 진행 중(D-0)으로 남긴다."""
    d = deadline_date(item, fields)
    return d is not None and d < today


def is_ended(ev, today):
    """종료 여부: status=ended 이거나, 마감일이 KST 오늘보다 이전이면 자동 종료.
    당일 마감(d==0)은 진행 중으로 유지하고, 상시·미정(마감일 없음)은 status=ended일 때만 종료.
    종료 항목은 삭제하지 않고 '종료' 칩/섹션에서만 보여 준다."""
    if str(ev.get("status") or "").strip().lower() == "ended":
        return True
    d = days_left(ev.get("deadline"), today)
    return d is not None and d < 0


def sale_is_ended(it, today):
    """브랜드 세일 종료 판정: status=ended 또는 마감일이 KST 오늘보다 이전."""
    if str(it.get("status") or "").strip().lower() == "ended":
        return True
    d = days_left(it.get("deadline"), today)
    return d is not None and d < 0


def bank_is_ended(it, today, fields=DEADLINE_FIELDS):
    """재테크 상품 종료 판정: status=ended 또는 마감일(deadline·eventEnd 등)이 지남."""
    if str(it.get("status") or "").strip().lower() == "ended":
        return True
    return deadline_passed(it, today, fields)


def _write_json(path, data, orig_text):
    text = json.dumps(data, ensure_ascii=False, indent=2)
    if orig_text.endswith("\n"):
        text += "\n"
    path.write_text(text, encoding="utf-8")


def sync_expired_statuses(today):
    """KST 오늘 날짜 기준으로 마감일이 지난 항목을 JSON 원본에서도 status=ended로 자동 전환한다.
    (매일 build.py만 돌리면 손으로 찾아 바꾸지 않아도 자동 반영 · 항목은 절대 삭제하지 않는다.)
    반환: 바뀐 항목 리스트[(파일라벨, id, 마감일)]"""
    changed = []
    for path, label in ((EVENTS_PATH, "events"), (HIGH_WINNER_PATH, "high-winner"), (COUPONS_PATH, "coupons")):
        if not path.exists():
            continue
        orig = path.read_text(encoding="utf-8")
        data = json.loads(orig)
        if not isinstance(data, list):
            continue
        dirty = False
        for it in data:
            if not isinstance(it, dict):
                continue
            if deadline_passed(it, today, ("deadline",)) and str(it.get("status") or "").strip().lower() != "ended":
                it["status"] = "ended"
                dirty = True
                changed.append((label, str(it.get("id")), str(it.get("deadline"))))
        if dirty:
            _write_json(path, data, orig)
    if SALES_PATH.exists():
        orig = SALES_PATH.read_text(encoding="utf-8")
        data = json.loads(orig)
        dirty = False
        for it in data:
            if isinstance(it, dict) and sale_is_ended(it, today) and str(it.get("status") or "").strip() != "ended":
                it["status"] = "ended"
                dirty = True
                changed.append(("sales", str(it.get("id")), str(it.get("deadline"))))
        if dirty:
            _write_json(SALES_PATH, data, orig)
    for path, label, fields in (
        (BANK_RATES_PATH, "bank/rates", ("deadline",)),
        (BANK_MVNO_PATH, "bank/mvno", ("eventEnd",)),
        (BANK_CARDS_PATH, "bank/cards", DEADLINE_FIELDS),
    ):
        if not path.exists():
            continue
        orig = path.read_text(encoding="utf-8")
        data = json.loads(orig)
        if not isinstance(data, list):
            continue
        dirty = False
        for it in data:
            if not isinstance(it, dict):
                continue
            if bank_is_ended(it, today, fields) and str(it.get("status") or "").strip().lower() != "ended":
                it["status"] = "ended"
                if it.get("isNew"):
                    it["isNew"] = False
                if it.get("isHot"):
                    it["isHot"] = False
                dirty = True
                changed.append((label, str(it.get("id")), str(deadline_date(it, fields))))
        if dirty:
            _write_json(path, data, orig)
    return changed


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
    # 월간 BEST 20 링크(현재 월 기준 · build_cvs_best_page가 같은 슬러그를 만든다)
    # 상단에서 바로 눈에 띄는 배지 버튼으로 둔다(냠냠님: BEST 페이지를 못 찾겠다는 지적).
    best_href = f"best-{data['month']}.html"
    html = re.sub(r"best-\d{4}-\d{2}\.html", best_href, html)
    best_block = (
        "<!-- CVS_BEST_LINK_START -->\n"
        f'    <a class="cvs-best-link" href="{best_href}" aria-label="{month_label} 편의점 1+1 BEST 20 보기">'
        f'<span class="cvs-best-badge"><span aria-hidden="true">🏆</span> {int(month)}월 BEST 20</span>'
        '<span class="cvs-best-text"><b>커피·우유·탄산·라면·간식 알짜 20선</b><small>편의점 1+1 대표 상품만 골라 개당 가격으로</small></span>'
        '<span class="cvs-best-arrow" aria-hidden="true">→</span></a>\n'
        "    <!-- CVS_BEST_LINK_END -->"
    )
    html, bl = re.subn(re.escape("<!-- CVS_BEST_LINK_START -->") + r".*?" + re.escape("<!-- CVS_BEST_LINK_END -->"), lambda m: best_block, html, count=1, flags=re.S)
    if bl != 1:
        raise SystemExit("CVS_BEST_LINK markers not found in cvs/index.html")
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


def sale_item_html(it, ended=None):
    is_end = (str(it.get("status") or "") == "ended") if ended is None else bool(ended)
    status_key = "ended" if is_end else it["status"]
    badge_cls = SALE_STATUS_CLASS[status_key]
    brand = esc(it["brand"])
    title = esc(it["title"])
    period = esc(it["periodLabel"])
    summary = esc(it["summary"])
    url = esc(it["url"])
    category = esc(it["category"])
    status = esc(status_key)
    status_label = esc(SALE_STATUS_LABEL.get(status_key, status_key))
    deadline_attr = esc(it.get("deadline") or "")
    updated_attr = esc(it.get("updatedAt") or "")
    hay = esc(" ".join(str(it[k]) for k in ("brand", "title", "category", "summary", "periodLabel")))
    ended_cls = " is-ended" if is_end else ""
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


def build_sale_page(sales, today=None):
    """sale/index.html 정적 스냅샷(검색 크롤러용)을 sales.json에서 다시 쓴다. 브라우저 스크립트는 DOM 카드를 필터링만 한다.
    종료 판정은 status=ended 또는 마감일이 KST 오늘보다 이전이면 자동 종료(당일은 진행 중).
    종료 행사는 삭제하지 않고 진행 중 행사 뒤에 그대로 싣는다(기본 화면은 '종료' 칩을 눌러야 보임)."""
    if today is None:
        today = datetime.now(KST).date()
    if not SALE_INDEX_PATH.exists():
        raise SystemExit("sale/index.html is missing")
    html = SALE_INDEX_PATH.read_text(encoding="utf-8")
    ongoing_sales = [it for it in sales if not sale_is_ended(it, today)]
    ended_sales = [it for it in sales if sale_is_ended(it, today)]
    ordered_sales = ongoing_sales + ended_sales
    rows = "\n".join(sale_item_html(it, ended=sale_is_ended(it, today)) for it in ordered_sales)
    html, n = re.subn(
        re.escape(SALE_START) + r".*?" + re.escape(SALE_END),
        lambda m: SALE_START + "\n" + rows + "\n      " + SALE_END,
        html,
        count=1,
        flags=re.S,
    )
    if n != 1:
        raise SystemExit("SALE_ITEMS_START / SALE_ITEMS_END markers not found in sale/index.html")
    # 메타 설명·공유 문구·JSON-LD의 '브랜드 세일 N개'도 실제 진행 중 건수로 자동 일치시킨다.
    html, cnt_hits = re.subn(
        r"(브랜드 세일 )[\d,]+(개)",
        lambda m: f"{m.group(1)}{len(ongoing_sales):,}{m.group(2)}",
        html,
    )
    if cnt_hits < 1:
        raise SystemExit("sale/index.html count labels not found")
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
    cmp_btn = (
        f'<button type="button" class="bank-cmp-btn" data-cmp-id="{iid}" aria-pressed="false" aria-label="{save_title} 비교에 담기" title="2개까지 비교">비교</button>'
    )
    alt_html = ''
    if ended:
        alt_html = '\n        <a class="bank-alt" href="#bankPanel" data-bank-alt="mvno">대체 상품 보기 → 진행 중인 알뜰폰 요금제</a>'
    return (
        f'      <article class="bank-item bank-mvno{" is-ended" if ended else ""}" id="bank-{iid}" data-id="{iid}" data-card="mvno" data-type="{ntype}" data-sector="{network}" data-status="{status}" data-max="{price_num}" data-bank="{carrier}" data-name="{name}" data-url="{url}" data-deadline="{event_end}" data-updated="{checked}" data-hay="{hay}">\n'
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{cmp_btn}{save_btn}</span></div>\n'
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
    cmp_btn = (
        f'<button type="button" class="bank-cmp-btn" data-cmp-id="{iid}" aria-pressed="false" aria-label="{save_title} 비교에 담기" title="2개까지 비교">비교</button>'
    )
    alt_html = ''
    if ended:
        alt_tab = "credit" if card["type"] == "신용카드" else "check"
        alt_html = f'\n        <a class="bank-alt" href="#bankPanel" data-bank-alt="{alt_tab}">대체 상품 보기 → 진행 중인 카드</a>'
    return (
        f'      <article class="bank-item bank-card{" is-ended" if ended else ""}" id="bank-{iid}" data-id="{iid}" data-card="1" data-type="{ctype}" data-sector="{sector}" '
        f'data-status="{status}" data-max="0.00" data-bank="{bank}" data-name="{name}" data-url="{url}" '
        f'data-deadline="" data-updated="{checked}" data-hay="{hay}">\n'
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{cmp_btn}{save_btn}</span></div>\n'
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
    cmp_btn = (
        f'<button type="button" class="bank-cmp-btn" data-cmp-id="{iid}" aria-pressed="false" aria-label="{save_title} 비교에 담기" title="2개까지 비교">비교</button>'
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
        f'        <div class="bank-item-top">{badges_html}<span class="bank-item-end"><span class="bank-checked">{checked_label} 확인</span>{cmp_btn}{save_btn}</span></div>\n'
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


def _bank_effective(it, today, fields=DEADLINE_FIELDS):
    """마감일이 지난 상품은 status=ended · NEW/HOT 배지 없음으로 정적 렌더링한다."""
    if not bank_is_ended(it, today, fields):
        return it
    eff = dict(it)
    eff["status"] = "ended"
    if eff.get("isNew"):
        eff["isNew"] = False
    if eff.get("isHot"):
        eff["isHot"] = False
    return eff


def build_bank_page(rates, cards=None, mvno=None, today=None):
    """bank/index.html 정적 스냅샷(검색 크롤러용)을 bank/rates.json·bank/cards.json·bank/mvno.json에서 다시 쓴다.
    종료 판정은 status=ended 또는 마감일(deadline·eventEnd 등)이 KST 오늘보다 이전이면 자동 종료(당일은 진행 중).
    종료 상품은 삭제하지 않고 진행 중 상품 뒤에 그대로 싣는다(기본 화면은 '종료' 칩을 눌러야 보임)."""
    if today is None:
        today = datetime.now(KST).date()
    if not BANK_INDEX_PATH.exists():
        raise SystemExit("bank/index.html is missing")
    html = BANK_INDEX_PATH.read_text(encoding="utf-8")
    cards = cards or []
    mvno = mvno or []
    rates = [_bank_effective(it, today, ("deadline",)) for it in rates]
    cards = [_bank_effective(c, today) for c in cards]
    mvno = [_bank_effective(m, today, ("eventEnd",)) for m in mvno]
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
    # 메타 설명·JSON-LD의 상품 건수도 실제(진행 중) 건수로 자동 일치시킨다.
    n_rate = len(active_rates)
    n_credit = sum(1 for c in active_cards if c.get("type") == "신용카드")
    n_check = sum(1 for c in active_cards if c.get("type") == "체크카드")
    n_cards = len(active_cards)
    n_mvno = len(active_mvno)
    for pat, val in (
        (r"(파킹통장·특판 예금·적금 )\d+(건)", n_rate),
        (r"(특판·파킹통장 예적금 )\d+(건)", n_rate),
        (r"(특판 예금·적금·파킹통장 )\d+(건)", n_rate),
        (r"(특판 예금·특판 적금 )\d+(건)", n_rate),
        (r"(예적금 )\d+(건)", n_rate),
        (r"(신용카드 )\d+(종·체크카드 )\d+(종)", None),
        (r"(신용카드 )\d+(·체크카드 )\d+(종)", None),
        (r"(신용·체크카드 )\d+(종)", n_cards),
        (r"(알뜰폰 특가 요금제 )\d+(종)", n_mvno),
    ):
        if val is None:
            if "종·체크카드" in pat:
                html = re.sub(pat, lambda m: f"{m.group(1)}{n_credit}{m.group(2)}{n_check}{m.group(3)}", html)
            else:
                html = re.sub(pat, lambda m: f"{m.group(1)}{n_credit}{m.group(2)}{n_check}{m.group(3)}", html)
        else:
            html = re.sub(pat, lambda m, v=val: f"{m.group(1)}{v}{m.group(2)}", html)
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
        if isinstance(r, dict) and not bank_is_ended(r, today, ("deadline",)) and float(r.get("maxRate") or 0) > 0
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
    이벤트·핫딜·세일·재테크·꿀팁은 객체 배열, 편의점 5,970여 건은 [상품명,브랜드,행사,개당가] 배열로 압축한다.
    KST 오늘 기준 종료된 항목(status=ended 또는 마감일 경과)은 인덱스에서 빼고,
    각 항목에 마감일 d(YYYY-MM-DD)를 실어 브라우저에서도 당일 자정이 지나면 즉시 결과에서 뺄 수 있게 한다."""
    items = []
    seen_keys = set()

    def add(t, s, c, u, x=0, d=""):
        t = str(t or "").strip()
        u = str(u or "").strip()
        if not t or not u:
            return
        key = (c, re.sub(r"[\s\W_]+", "", t.lower()), u.rstrip("/").lower())
        if key in seen_keys:
            return
        seen_keys.add(key)
        rec = {"t": t, "s": clip_text(s, 110), "c": c, "u": u, "x": 1 if x else 0}
        if d:
            rec["d"] = str(d)[:10]
        items.append(rec)

    for ev in list(events or []) + list(high or []) + list(coupons or []):
        if is_ended(ev, today):
            continue
        sub = " · ".join(str(p) for p in (ev.get("organizer"), ev.get("prize")) if p)
        add(ev.get("title"), sub, "event", ev.get("url"), 1, ev.get("deadline") or "")
    for it in always_points or []:
        add(it.get("title"), it.get("summary"), "event", it.get("url"), 1)
    for d in deals or []:
        if not isinstance(d, dict):
            continue
        if str(d.get("status") or "").lower() == "ended":
            continue
        if deadline_passed(d, today):
            continue
        price_bits = [d.get("discount"), d.get("price") or d.get("priceText")]
        sub = " · ".join(str(x) for x in [d.get("category"), " ".join(x for x in price_bits if x), d.get("source") or d.get("merchant")] if x)
        # 핫딜 결과는 사이트 안 필터 화면(/hotdeal/?q=)으로 보내 대가성 문구를 함께 보게 한다.
        add(d.get("title"), sub, "hotdeal", "/hotdeal/?q=" + quote(str(d.get("title") or "")), 0)
    for s in sales or []:
        if not isinstance(s, dict) or sale_is_ended(s, today):
            continue
        sub = " · ".join(str(x) for x in [s.get("brand"), s.get("category"), s.get("periodLabel")] if x)
        add(s.get("title"), (sub + " · " + str(s.get("brand")) if s.get("brand") else sub), "sale", s.get("url"), 1, s.get("deadline") or "")
    for r in rates or []:
        if bank_is_ended(r, today, ("deadline",)):
            continue
        sub = f"{r.get('type')} · 최고 연 {float(r.get('maxRate') or 0):.2f}%"
        add(f"{r.get('bank')} {r.get('name')}", sub, "bank", f"/bank/#bank-{r.get('id')}", 0, r.get("deadline") or "")
    for c in cards or []:
        if bank_is_ended(c, today):
            continue
        sub = f"{c.get('type')} · {c.get('sector')} · {c.get('benefits')}"
        add(f"{c.get('bank')} {c.get('name')}", sub, "bank", f"/bank/#bank-{c.get('id')}", 0)
    for m in mvno or []:
        if bank_is_ended(m, today, ("eventEnd",)):
            continue
        sub = f"알뜰폰 {m.get('network')}망 · {m.get('priceText')}({m.get('period')})"
        add(f"{m.get('carrier')} {m.get('name')}", sub, "bank", f"/bank/#bank-{m.get('id')}", 0, m.get("eventEnd") or "")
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


def ensure_site_tools(extra_pages=None):
    """전 메인 페이지에 통합 검색(🔎)·찜(saved)·TOP5 복사(top5) 자산 링크와 🔎 버튼을 멱등하게 넣는다.
    - 🔎 버튼은 기존 📌 홈 화면 추가 버튼 바로 옆(같은 줄)에 들어간다.
    - index.html은 빌드 막판에 새로 쓰이므로 이 함수를 main() 맨 끝에서 호출한다."""
    for rel in tuple(SITE_PAGES) + tuple(extra_pages or ()):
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


def _sale_rows(items, today=None):
    rows = []
    for it in items:
        url = esc(it["url"])
        brand = esc(it["brand"])
        title = esc(it["title"])
        link = f'<a href="{url}" target="_blank" rel="noopener noreferrer">{brand} · {title}</a>'
        ended = sale_is_ended(it, today) if today is not None else str(it.get("status") or "") == "ended"
        label = "종료" if ended else SALE_STATUS_LABEL.get(it["status"], it["status"])
        rows.append([link, esc(it["summary"]), esc(it["periodLabel"]), esc(label)])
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
<meta property="og:image" content="https://todayevent.github.io/assets/logo-512.png">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:image:alt" content="돈줍는날 캐릭터 — 돈비를 맞으며 동전을 줍는 곰돌이">
<meta property="article:published_time" content="{today.isoformat()}">
<meta property="article:modified_time" content="{today.isoformat()}">
<meta property="article:section" content="월별 모음">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="https://todayevent.github.io/assets/logo-512.png">
<meta name="twitter:image:alt" content="돈줍는날 캐릭터 — 돈비를 맞으며 동전을 줍는 곰돌이">
<meta name="theme-color" content="#f4f6f9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
<link rel="icon" href="../assets/favicon-32.png" type="image/png" sizes="32x32">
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
        + _monthly_table("2026년 12월 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(dec_sa_on + dec_sa_end, today))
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
        f'<li>돈줍는날 등록 데이터 — 무로그인 이벤트(전체 {len(events)}건 중 12월 마감 {len(dec_ev)}건), 앱·로그인 500+(전체 {len(high)}건 중 12월 마감 {len(dec_hw)}건), 쿠폰·포인트(전체 {len(coupons)}건 중 12월 마감 {len(dec_cp)}건), 브랜드 세일(전체 {len(sales)}건 중 12월 마감 {len(dec_sa)}건), 편의점 1+1·2+1({len(cvs_items):,}개)</li>'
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
                "image": SITE_URL + "assets/logo-512.png",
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
        + _monthly_table("2027년 1월 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(jan_sa_m, today))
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
            + _monthly_table("2027년 2월 이후 마감 브랜드 세일", ["브랜드 · 세일", "혜택", "기간", "상태"], _sale_rows(jan_sa_l, today))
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
        f'<li>돈줍는날 등록 데이터 — 무로그인 이벤트(2027년 1월 이후 마감 {len(jan_ev)}건), 앱·로그인 500+({len(jan_hw)}건), 쿠폰·포인트({len(jan_cp)}건), 브랜드 세일({len(jan_sa)}건)</li>'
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
                "image": SITE_URL + "assets/logo-512.png",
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




# ===========================================================================
# Wave B: 편의점 월간 BEST 20 · 이번 주 마감(/deadline/) · 꿀팁 관련 도구 2줄
# ===========================================================================
WEEKDAY_KR = ("월", "화", "수", "목", "금", "토", "일")
NAV_ITEMS = (
    ("/", "🎁", "이벤트", "event"),
    ("/hotdeal/", "🔥", "핫딜", "hotdeal"),
    ("/sale/", "🏷️", "세일", "sale"),
    ("/cvs/", "🏪", "편의점", "cvs"),
    ("/bank/", "💰", "재테크", "bank"),
    ("/guide/", "💡", "꿀팁", "guide"),
    ("/calc/", "🧮", "계산기", "calc"),
    ("/quiz/", "🎮", "게임", "quiz"),
)
CALC_SVG_ICO = (
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="3"/>'
    '<rect x="7.5" y="5.5" width="9" height="4" rx="1"/><circle cx="9" cy="13.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="12" cy="13.5" r=".9" fill="currentColor" stroke="none"/><circle cx="15" cy="13.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="9" cy="17.5" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="17.5" r=".9" fill="currentColor" stroke="none"/>'
    '<circle cx="15" cy="17.5" r=".9" fill="currentColor" stroke="none"/></svg>'
)
FOOTER_LIST = (
    ("/", "이벤트"), ("/hotdeal/", "핫딜"), ("/cvs/", "편의점"), ("/sale/", "세일"), ("/bank/", "재테크"),
    ("/guide/", "꿀팁"), ("/calc/", "계산기"), ("/quiz/", "게임"), ("/compare/", "비교표"),
    ("/calendar/", "2027 캘린더"), ("/checklist/", "체크리스트"), ("../about.html", "사이트 소개"),
    ("../privacy.html", "개인정보 처리 안내"), ("../contact.html", "문의 안내"),
)
QUICK_LINKS = (
    ("/", "🎁", " 간편 응모"), ("/hotdeal/", "🔥", " 핫딜"), ("/bank/", "💰", " 재테크"), ("/guide/", "💡", " 꿀팁"),
    ("/calc/", "CALC", "계산기"), ("/quiz/", "🎮", " 게임"), ("/compare/", "📊", " 손익 비교표"),
    ("/calendar/", "🗓️", " 2027 캘린더"), ("/checklist/", "✅", " 체크리스트"), ("/deadline/", "⏳", " 이번 주 마감"),
)


def _page_nav(active_slug):
    rows = []
    for href, ico, label, slug in NAV_ITEMS:
        cur = ' aria-current="page"' if slug == active_slug else ""
        if slug == "calc":
            ico_html = f'<span class="nav-ico" aria-hidden="true">{CALC_SVG_ICO}</span>'
        else:
            ico_html = f'<span class="nav-ico" aria-hidden="true">{ico}</span>'
        rows.append(f'        <a href="{href}"{cur}>{ico_html}{label}</a>\n')
    return "".join(rows)


def _page_footer_links():
    return "\n".join(f'      <a href="{href}">{label}</a>' for href, label in FOOTER_LIST)


def _page_quick_links():
    out = ['    <nav class="quick-links" aria-label="돈줍는날 바로가기">', '      <span class="quick-title">더 둘러보기</span>']
    for href, ico, label in QUICK_LINKS:
        if ico == "CALC":
            out.append(f'      <a href="{href}"><span class="ql-ico" aria-hidden="true">{CALC_SVG_ICO}</span>{label}</a>')
        else:
            out.append(f'      <a href="{href}"><span class="nav-ico" aria-hidden="true">{ico}</span>{label}</a>')
    out.append("    </nav>")
    return "\n".join(out)


def _subpage_head(title, desc, url, extra_jsonld=None, section="돈줍는날"):
    ld = ""
    if extra_jsonld is not None:
        ld = '<script type="application/ld+json">\n' + json.dumps(extra_jsonld, ensure_ascii=False, indent=2) + "\n</script>\n"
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
<title>{esc(title)} | 돈줍는날</title>
<meta name="description" content="{esc(desc)}">
<meta name="google-site-verification" content="AqbaOCsPT1JjDfMwFLn4PfGN-3UmJYy6llRPB5SL3qw" />
<meta name="naver-site-verification" content="bd0d36e91e203d7e8b96494fb52dc17eee239d47" />
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="돈줍는날">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{esc(title)} | 돈줍는날">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://todayevent.github.io/assets/logo-512.png">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:image:alt" content="돈줍는날 캐릭터 — 돈비를 맞으며 동전을 줍는 곰돌이">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)} | 돈줍는날">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="https://todayevent.github.io/assets/logo-512.png">
<meta name="twitter:image:alt" content="돈줍는날 캐릭터 — 돈비를 맞으며 동전을 줍는 곰돌이">
<meta name="theme-color" content="#f4f6f9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)">
<link rel="icon" href="../assets/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="../assets/icon.png" type="image/png" sizes="256x256">
<link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="돈줍는날">
<link rel="stylesheet" href="/assets/extra.css">
<link rel="stylesheet" href="/assets/share-bar.css">
<link rel="stylesheet" href="/assets/related-bar.css">
<link rel="stylesheet" href="/assets/site-nav.css">
<link rel="stylesheet" href="/assets/a2hs.css">
{ld}</head>
'''


def _subpage_header(sub_label, active_slug):
    return f'''<body>
<div class="wrap">
  <header class="site-head">
    <div class="head-top">
      <a class="brand" href="/" aria-label="돈줍는날 홈으로">
        <img class="brand-icon" src="../assets/icon.png" alt="" width="56" height="56" decoding="async">
        <span class="brand-text">
          <span class="brand-name">돈줍는날</span>
          <span class="brand-sub">{sub_label}</span>
        </span>
      </a>
      <button type="button" class="pin-btn" id="pinHomeBtn" aria-haspopup="dialog" aria-controls="pinModal">📌 홈 화면 추가</button>
      <nav class="top-nav" aria-label="주요 메뉴">
{_page_nav(active_slug)}      </nav>
    </div>
  </header>
'''


# ----- 1) 편의점 월간 BEST 20 (cvs/best-YYYY-MM.html) -----
CVS_BEST_BRAND_NAMES = {"cu": "CU", "gs25": "GS25", "seven": "세븐일레븐", "emart24": "이마트24"}
CVS_BEST_BRANDS = ("cu", "gs25", "seven", "emart24")


def _cvs_food_kind(name):
    """상품명 키워드로 품목을 결정적으로 분류한다(1+1 행사 소개용 · 판매량·인기 순위 아님)."""
    import re as _re
    n = str(name or "")
    rules = (
        ("커피", r"커피|카페라떼|아메리카노", r"우유"),
        ("우유", r"우유", r"커피"),
        ("탄산·제로", r"제로|콜라|사이다|스파클링|탄산수", r"젤리|푸쉬팝|주물러|캔디|아이스|콤부차|비니거"),
        ("라면·간편식", r"라면|소컵|대컵|큰컵|컵우동|우동|떡볶이|파스타|짬뽕", r"프레첼|스낵|과자|크런치|젤리|빙수|사탕|껌|초코|빵|케익|샌드"),
        ("아이스크림", r"아이스크림|아이스바|요거트바|빙수|빙과|파인트|메로나|월드콘|싸만코|투게더", r"에너지"),
        ("과자·간식", r"과자|스낵|젤리|초코|쿠키|껌|캔디|칩|맥스봉|포카칩|새우깡|빼빼로|오예스|몽쉘", r"우유|커피|음료|ml|ML"),
        ("생수", r"샘물|생수|삼다수", r"$^"),
    )
    for label, inc, exc in rules:
        if _re.search(inc, n) and not _re.search(exc, n):
            return label
    return "기타"


def pick_cvs_best20(cvs_data):
    """cvs.json의 1+1 상품에서 브랜드별 5개씩, 품목(커피→우유→탄산·제로→라면·간편식→아이스크림→과자·간식→생수) 순서로
    결정적으로 20개를 고른다. 판매량·인기 순위 주장은 하지 않는다."""
    items = cvs_data.get("items") or []
    picks = []
    for brand in CVS_BEST_BRANDS:
        pool = [it for it in items if it.get("brand") == brand and it.get("promo") == "1+1"]
        used = set()
        brand_picks = []
        for label in ("커피", "우유", "탄산·제로", "라면·간편식", "아이스크림", "과자·간식", "생수"):
            for it in pool:
                if it.get("id") in used:
                    continue
                if _cvs_food_kind(it.get("name")) != label:
                    continue
                used.add(it.get("id"))
                brand_picks.append({
                    "brand": brand, "kind": label, "id": it.get("id"), "name": it.get("name"),
                    "price": int(it.get("price") or 0), "unitPrice": int(it.get("unitPrice") or 0),
                })
                break
            if len(brand_picks) >= 5:
                break
        picks.extend(brand_picks)
    return picks


CVS_BEST_CSS = '''
<style>
.best-hero-note { margin: 6px 0 0; font-size: 11.5px; line-height: 1.55; color: var(--muted); }
.best-sum { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin-top: 10px; }
.best-sum a { display: flex; flex-direction: column; gap: 1px; padding: 8px 4px; border-radius: 12px; border: 1px solid var(--divider); background: var(--surface-2); text-align: center; text-decoration: none; color: var(--text); }
.best-sum b { font-size: 13px; font-weight: 800; letter-spacing: -.02em; white-space: nowrap; }
.best-sum span { font-size: 10px; font-weight: 700; color: var(--muted); white-space: nowrap; }
.best-sec { margin-top: 10px; }
.best-brand-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; min-width: 0; }
.best-brand-chip { display: inline-flex; align-items: center; justify-content: center; min-width: 54px; height: 28px; padding: 0 10px; border-radius: 999px; background: var(--text); color: var(--surface); font-size: 12px; font-weight: 800; letter-spacing: -.02em; white-space: nowrap; }
.best-brand-head h2 { margin: 0; font-size: 15px; font-weight: 800; letter-spacing: -.025em; }
.best-brand-head span.best-brand-sub { margin-left: auto; font-size: 10.5px; font-weight: 700; color: var(--faint); white-space: nowrap; }
.best-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.best-item { display: flex; align-items: center; gap: 9px; padding: 9px 10px; border-radius: 12px; border: 1px solid var(--divider); background: var(--surface-2); min-width: 0; }
.best-no { flex: 0 0 auto; width: 26px; height: 26px; border-radius: 9px; background: #fff1d6; color: #8a4b00; font-size: 11.5px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
.best-body { flex: 1 1 auto; min-width: 0; }
.best-name { display: block; font-size: 13px; font-weight: 800; letter-spacing: -.02em; line-height: 1.35; color: var(--text); overflow-wrap: anywhere; }
.best-meta { display: block; margin-top: 2px; font-size: 11px; font-weight: 700; line-height: 1.4; color: var(--muted); }
.best-kind { display: inline-block; margin-right: 5px; padding: 1px 6px 2px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 10px; font-weight: 800; letter-spacing: -.01em; }
.best-price { flex: 0 0 auto; text-align: right; white-space: nowrap; }
.best-unit { display: block; font-size: 14px; font-weight: 800; letter-spacing: -.03em; color: var(--good); }
.best-orig { display: block; margin-top: 1px; font-size: 10px; font-weight: 700; color: var(--faint); }
.best-tip { margin: 10px 0 0; padding: 9px 11px; border-radius: 11px; background: var(--surface-2); border: 1px solid var(--border); font-size: 11.5px; line-height: 1.55; color: var(--muted); }
.best-tip strong { color: var(--text); }
.best-faq-item { padding: 8px 0 9px; border-top: 1px solid var(--divider); }
.best-faq-item:first-of-type { border-top: 0; padding-top: 0; }
.best-faq-item h3 { margin: 0; font-size: 12.5px; font-weight: 800; letter-spacing: -.02em; line-height: 1.45; color: var(--text); }
.best-faq-item p { margin: 4px 0 0; font-size: 12px; line-height: 1.6; color: var(--muted); word-break: keep-all; }
@media (max-width: 360px) {
  .best-sum { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .best-name { font-size: 12.5px; }
}
@media print { .site-head, .hero, .quick-links, .back-home, .footer, .share-toast, .best-tip { display: none !important; } }
</style>
'''


def build_cvs_best_page(cvs_data, today):
    """cvs/best-YYYY-MM.html — 2027년 1월 편의점 1+1 BEST 20 (실값만 · 판매량 주장 0)."""
    month = str(cvs_data.get("month") or "")
    if len(month) != 7 or "-" not in month:
        return None
    year_s, mon_s = month.split("-")
    month_label = f"{year_s}년 {int(mon_s)}월"
    slug = f"best-{month}"
    out_path = ROOT / "cvs" / f"{slug}.html"
    picks = pick_cvs_best20(cvs_data)
    if len(picks) < 4:
        return None
    by_brand = {b: [p for p in picks if p["brand"] == b] for b in CVS_BEST_BRANDS}
    total_11 = sum(1 for it in (cvs_data.get("items") or []) if it.get("promo") == "1+1")
    page_url = f"{SITE_URL}cvs/{slug}.html"
    title = f"{month_label} 편의점 1+1 BEST 20 — 커피·우유·탄산·라면·아이스크림·간식 알짜 20선"
    desc = (
        f"{month_label} CU·GS25·세븐일레븐·이마트24 1+1 행사 {total_11:,}개 중에서 커피·우유·탄산·제로·라면·아이스크림·과자·간식 "
        f"대표 상품을 브랜드별 5개씩 고른 BEST 20. 정가와 개당 가격(1+1 = 정가÷2)을 {today.strftime('%Y.%m.%d')} 기준 실값으로 정리했습니다. "
        "판매량·인기 순위가 아닌 편집 목록입니다."
    )
    faq = [
        ("2027년 1월 편의점 1+1 행사는 언제까지인가요?",
         f"{month_label} 1월 1일~31일이에요. 각 사 공식 행사 목록과 편의점도감 공개 집계를 {today.strftime('%Y년 %m월 %d일')} 확인해 정리했어요."),
        ("BEST 20은 어떤 기준으로 골랐나요?",
         "판매량이나 인기 순위가 아니라, 1+1 행사 상품 중 커피·우유·탄산·제로·라면·간편식·아이스크림·과자·간식·생수 품목에서 브랜드별 대표 상품 5개씩을 돈줍는날이 고른 편집 목록이에요."),
        ("개당 가격은 어떻게 계산했나요?",
         "1+1 행사는 정가를 2로 나눈 개당 가격이에요. 가격은 돈줍는날이 정리한 편의점 행사 상품 정가 기준이며 점포별 실제 판매가와 다를 수 있어요."),
    ]
    jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": page_url + "#webpage",
                "url": page_url,
                "name": title + " | 돈줍는날",
                "description": desc,
                "inLanguage": "ko-KR",
                "datePublished": today.isoformat(),
                "dateModified": today.isoformat(),
                "isPartOf": {"@type": "WebSite", "name": SITE_NAME, "url": SITE_URL},
                "publisher": {"@type": "Organization", "name": SITE_NAME, "url": SITE_URL,
                              "logo": {"@type": "ImageObject", "url": SITE_URL + "assets/logo-512.png"}},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": SITE_URL},
                    {"@type": "ListItem", "position": 2, "name": "편의점 1+1·2+1 행사", "item": SITE_URL + "cvs/"},
                    {"@type": "ListItem", "position": 3, "name": f"{month_label} 편의점 1+1 BEST 20", "item": page_url},
                ],
            },
            {
                "@type": "FAQPage",
                "@id": page_url + "#faq",
                "mainEntity": [
                    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq
                ],
            },
        ],
    }
    items_ld = []
    pos = 0
    for b in CVS_BEST_BRANDS:
        for p in by_brand[b]:
            pos += 1
            items_ld.append({"@type": "ListItem", "position": pos, "name": f"{CVS_BEST_BRAND_NAMES[b]} {p['name']}"})
    jsonld["@graph"][0]["mainEntity"] = {"@type": "ItemList", "name": f"{month_label} 편의점 1+1 BEST 20", "numberOfItems": pos, "itemListElement": items_ld}

    sections = []
    for b in CVS_BEST_BRANDS:
        rows = []
        for i, p in enumerate(by_brand[b], start=1):
            rows.append(
                f'''        <li class="best-item">
          <span class="best-no">{i}</span>
          <span class="best-body">
            <span class="best-name">{esc(p["name"])}</span>
            <span class="best-meta"><span class="best-kind">{esc(p["kind"])}</span>1+1 행사</span>
          </span>
          <span class="best-price"><strong class="best-unit">개당 {p["unitPrice"]:,}원</strong><span class="best-orig">정가 {p["price"]:,}원</span></span>
        </li>'''
            )
        sections.append(
            f'''    <section class="card best-sec" aria-labelledby="best-{b}">
      <div class="best-brand-head">
        <span class="best-brand-chip">{CVS_BEST_BRAND_NAMES[b]}</span>
        <h2 id="best-{b}">{CVS_BEST_BRAND_NAMES[b]} 1+1 대표 5선</h2>
        <span class="best-brand-sub">1+1 · 개당가</span>
      </div>
      <ol class="best-list">
{chr(10).join(rows)}
      </ol>
    </section>'''
        )

    sum_links = "\n".join(
        f'        <a href="/cvs/" aria-label="{CVS_BEST_BRAND_NAMES[b]} 1+1 전체 목록 보기"><b>{CVS_BEST_BRAND_NAMES[b]}</b><span>{len(by_brand[b])}선</span></a>'
        for b in CVS_BEST_BRANDS
    )
    faq_html = "\n".join(
        f'      <div class="best-faq-item">\n        <h3>Q. {esc(q)}</h3>\n        <p>{esc(a)}</p>\n      </div>' for q, a in faq
    )

    html = _subpage_head(title, desc, page_url, jsonld) + CVS_BEST_CSS + _subpage_header("편의점 1+1 BEST 20", "cvs")
    html += f'''
  <main>
    <section class="hero" aria-labelledby="bestHeading">
      <h1 id="bestHeading">🏪 {month_label} 편의점 1+1 BEST 20</h1>
      <p>CU·GS25·세븐일레븐·이마트24 1+1 행사 중 커피·우유·탄산·라면·아이스크림·간식 대표 20선</p>
      <p class="best-hero-note">※ 판매량·인기 순위가 아니에요. 1+1 행사 상품 <b>{total_11:,}개</b> 중 품목별 대표 상품을 브랜드별 5개씩 골라 <b>정가·개당 가격(1+1 = 정가÷2)</b>을 그대로 정리한 편집 목록입니다.</p>
    </section>

    <section class="card" aria-label="브랜드별 5선 요약">
      <div class="best-sum">
{sum_links}
      </div>
      <p class="best-tip"><strong>이렇게 보세요:</strong> 1+1은 두 개를 사면 정가의 절반 값으로 한 개를 더 받는 것과 같아요. 표시된 <b>개당 가격</b>은 정가÷2로 계산했고, 점포별 재고·행사 여부는 다를 수 있어요. <a href="/cvs/">전체 {total_11:,}개 1+1·2+1 목록 보기 →</a></p>
    </section>

{chr(10).join(sections)}

    <section class="card" aria-labelledby="bestFaqTitle">
      <div class="card-head">
        <span class="card-ico" aria-hidden="true">❓</span>
        <div><h2 id="bestFaqTitle">자주 묻는 질문</h2></div>
      </div>
{faq_html}
    </section>

    <nav class="related-bar" aria-label="이어서 보기"><span class="related-k">이어서 보기</span><a href="/cvs/">🏪 편의점 1+1 전체</a><a href="/deadline/">⏳ 이번 주 마감</a><a href="/hotdeal/">🔥 핫딜</a><a href="/sale/">🏷️ 세일</a><a href="/calendar/">🗓️ 캘린더</a></nav>
{_page_quick_links()}
    <p class="back-home"><a href="/cvs/">← 편의점 1+1 전체 목록으로</a></p>
  </main>

  <footer class="footer">
    <nav class="footer-links" aria-label="사이트 안내">
{_page_footer_links()}
    </nav>
    <p class="disclaimer">행사 상품 가격·재고·행사 여부는 점포 사정에 따라 달라질 수 있으며, 표시된 정보는 {today.strftime('%Y.%m.%d')} 확인 시점 기준입니다. 이 목록은 판매량·인기 순위가 아닌 편집 목록입니다.</p>
  </footer>
</div>

<div class="share-toast" data-share-toast role="status" aria-live="polite"></div>
<script src="/assets/share-bar.js" defer></script>
<script src="/assets/a2hs.js" defer></script>
</body>
</html>
'''
    out_path.write_text(html, encoding="utf-8")
    return f"cvs/{slug}.html"


# ----- 2) 이번 주 마감 (/deadline/) -----
DEADLINE_AUTOEND_JS = '<script>\n' + r"""(function () {
  /* KST 오늘 기준 자동 종료: 마감일(data-deadline)이 오늘보다 이전이면 카드·개수를 실시간으로 ‘종료’ 처리한다.
     (당일 마감 == 오늘은 그대로 진행 중으로 남긴다.) */
  function kstToday() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      var pick = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ''; };
      return pick('year') + '-' + pick('month') + '-' + pick('day');
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  var today = kstToday();
  var items = Array.prototype.slice.call(document.querySelectorAll('.dl-item[data-deadline]'));
  if (!items.length) return;
  var counts = {};
  var total = 0, todayN = 0;
  items.forEach(function (li) {
    var dl = li.getAttribute('data-deadline') || '';
    var expired = dl && dl < today;
    li.hidden = !!expired;
    if (expired) return;
    var kind = li.getAttribute('data-kind') || '';
    counts[kind] = (counts[kind] || 0) + 1;
    total++;
    if (dl === today) todayN++;
  });
  ['event', 'high', 'sale', 'rates', 'mvno'].forEach(function (key) {
    var cnt = document.getElementById('dlCnt-' + key);
    var n = counts[key] || 0;
    if (cnt) cnt.textContent = n + '건';
    var list = document.querySelector('[data-dl-list="' + key + '"]');
    var empty = document.querySelector('[data-dl-empty="' + key + '"]');
    if (list) list.hidden = n === 0;
    if (empty) empty.hidden = n !== 0;
  });
  var setPill = function (id, n, suffix) {
    var el = document.getElementById(id);
    if (!el) return;
    var b = el.querySelector('b');
    if (b) b.textContent = n + (suffix || '');
  };
  setPill('dlPillTotal', total, '건');
  setPill('dlPillToday', todayN, '건');
  setPill('dlPillEvent', counts.event || 0, '');
  setPill('dlPillHigh', counts.high || 0, '');
  setPill('dlPillSale', counts.sale || 0, '');
})();
""" + '</script>\n'


DEADLINE_CSS = '''
<style>
.dl-lead { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
.dl-pill { display: inline-flex; align-items: center; gap: 3px; padding: 3px 9px 4px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-2); font-size: 11px; font-weight: 800; letter-spacing: -.02em; color: var(--muted); white-space: nowrap; }
.dl-pill b { color: var(--text); }
.dl-pill.is-hot { border-color: #f3c56e; background: #fff6e5; color: #8a4b00; }
.dl-sec { margin-top: 0; }
.dl-sec .card-head { margin-bottom: 4px; }
.dl-sec .card-head h2 { display: flex; align-items: baseline; gap: 5px; }
.dl-cnt { font-size: 12px; font-weight: 800; color: var(--accent); }
.dl-more { margin-left: auto; flex: 0 0 auto; font-size: 11px; font-weight: 800; color: var(--accent); text-decoration: none; white-space: nowrap; }
.dl-more:hover { text-decoration: underline; text-underline-offset: 2px; }
.dl-list { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.dl-item { border-top: 1px solid var(--divider); }
.dl-item:first-child { border-top: 0; }
.dl-link { display: flex; align-items: flex-start; gap: 8px; padding: 8px 0 9px; text-decoration: none; color: var(--text); min-width: 0; }
.dl-link:hover .dl-title { color: var(--accent); }
.dl-dday { flex: 0 0 auto; min-width: 50px; height: 24px; padding: 0 7px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; letter-spacing: -.02em; white-space: nowrap; background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); }
.dl-dday.is-today { background: var(--today-bg); color: var(--today); border-color: rgba(180,35,24,.25); }
.dl-dday.is-soon { background: var(--warn-bg); color: var(--warn-text); border-color: var(--warn-border); }
.dl-body { flex: 1 1 auto; min-width: 0; }
.dl-title { display: block; font-size: 13px; font-weight: 800; letter-spacing: -.025em; line-height: 1.4; color: var(--text); overflow-wrap: anywhere; }
.dl-meta { display: block; margin-top: 2px; font-size: 11px; font-weight: 600; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
.dl-go { flex: 0 0 auto; font-size: 12px; font-weight: 800; color: var(--faint); padding-top: 3px; }
.dl-empty { margin: 6px 0 2px; font-size: 12px; line-height: 1.55; color: var(--muted); }
.dl-empty a { color: var(--accent); font-weight: 800; text-decoration: none; }
.dl-note { margin: 0; padding: 9px 11px; border-radius: 11px; background: var(--surface-2); border: 1px solid var(--border); font-size: 11.5px; line-height: 1.55; color: var(--muted); }
.dl-note strong { color: var(--text); }
.dl-note a { color: var(--accent); font-weight: 800; text-decoration: none; }
@media print { .site-head, .hero, .quick-links, .back-home, .footer, .share-toast { display: none !important; } }
</style>
'''


def _dl_date(value):
    s = str(value or "")[:10]
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        return None


def _dl_label(d):
    return f"{d.month}월 {d.day}일({WEEKDAY_KR[d.weekday()]})"


def _dl_badge(d, today):
    left = (d - today).days
    if left <= 0:
        return '<span class="dl-dday is-today">오늘 마감</span>', "오늘 마감"
    cls = " is-soon" if left <= 3 else ""
    return f'<span class="dl-dday{cls}">D-{left}</span>', f"D-{left}"


def build_deadline_page(events, high, sales, rates, mvno, today, best_page=None):
    """deadline/index.html — 오늘부터 7일 안에 마감하는 이벤트·대박 500+·세일·특판·알뜰폰을 한 페이지에 모은다."""
    end = today + timedelta(days=7)
    week_end = end.strftime("%Y.%m.%d")

    def in_window(item, key):
        if str(item.get("status") or "").strip().lower() == "ended":
            return None
        d = _dl_date(item.get(key))
        # KST 오늘보다 이전(마감 지난) 항목은 절대 싣지 않는다. 당일 마감은 포함.
        if not d or d < today or d > end:
            return None
        return d

    sec_events, sec_high, sec_sales, sec_rates, sec_mvno = [], [], [], [], []
    for ev in events:
        d = in_window(ev, "deadline")
        if not d:
            continue
        sec_events.append((d, ev.get("title") or "", ev.get("organizer") or "", ev.get("prize") or "", ev.get("deadlineLabel") or _dl_label(d), ev.get("url") or "/", ev.get("winners") or ""))
    for ev in high:
        d = in_window(ev, "deadline")
        if not d:
            continue
        sec_high.append((d, ev.get("title") or "", ev.get("organizer") or "", ev.get("prize") or "", ev.get("deadlineText") or _dl_label(d), ev.get("url") or "/", ev.get("winners") or ""))
    for it in sales:
        d = in_window(it, "deadline")
        if not d:
            continue
        sec_sales.append((d, it.get("title") or "", it.get("brand") or "", it.get("summary") or "", it.get("periodLabel") or _dl_label(d), it.get("url") or "/", it.get("status") or ""))
    for it in rates:
        d = in_window(it, "deadline")
        if not d:
            continue
        meta = f"{it.get('bank','')} · {it.get('type','')} · 최고 연 {float(it.get('maxRate') or 0):.2f}%"
        sec_rates.append((d, it.get("name") or "", it.get("bank") or "", it.get("summary") or "", it.get("periodLabel") or _dl_label(d), it.get("url") or "/", meta))
    for it in mvno:
        d = in_window(it, "eventEnd")
        if not d:
            continue
        meta = f"{it.get('carrier','')} · {it.get('network','')}망 · {it.get('priceText','')}({it.get('period','')})"
        sec_mvno.append((d, it.get("name") or "", it.get("carrier") or "", it.get("summary") or "", f"{it.get('eventPeriod','')} 마감" if it.get("eventPeriod") else _dl_label(d), it.get("url") or "/", meta))

    for lst in (sec_events, sec_high, sec_sales, sec_rates, sec_mvno):
        lst.sort(key=lambda r: (r[0], r[1]))

    def render_section(icon, key, title, sub, rows, more_href, more_label, corner, empty_text):
        if rows:
            items_html = []
            for d, name, org, meta2, dlabel, url, extra in rows:
                badge, badge_text = _dl_badge(d, today)
                meta_bits = [b for b in (org, meta2, extra if key in ("sales", "rates", "mvno") else "") if b]
                meta_line = " · ".join(str(x) for x in meta_bits if str(x).strip())
                dtext = str(dlabel or "").strip() or _dl_label(d)
                if not dtext.endswith("마감"):
                    dtext += " 마감" 
                items_html.append(
                    f'''        <li class="dl-item" data-kind="{key}" data-deadline="{d.isoformat()}">
          <a class="dl-link" href="{esc(url)}" target="_blank" rel="noopener noreferrer">
            {badge}
            <span class="dl-body">
              <span class="dl-title">{esc(name)}</span>
              <span class="dl-meta">{esc(meta_line)}</span>
              <span class="dl-meta">{esc(dtext)}</span>
            </span>
            <span class="dl-go" aria-hidden="true">↗</span>
          </a>
        </li>'''
                )
            body = '      <ul class="dl-list" data-dl-list="' + key + '">\n' + "\n".join(items_html) + "\n      </ul>"
        else:
            body = ""
        empty_hidden = " hidden" if rows else ""
        body += f'      <p class="dl-empty" data-dl-empty="{key}"{empty_hidden}>{esc(empty_text)} <a href="{corner}">전체 보기 →</a></p>'
        return f'''    <section class="card dl-sec" id="dl-{key}" data-dl-key="{key}" aria-labelledby="dlTitle-{key}">
      <div class="card-head">
        <span class="card-ico" aria-hidden="true">{icon}</span>
        <div><h2 id="dlTitle-{key}">{title} <span class="dl-cnt" id="dlCnt-{key}">{len(rows)}건</span></h2><p class="card-sub">{sub}</p></div>
        <a class="dl-more" href="{more_href}">{more_label} →</a>
      </div>
{body}
    </section>'''

    total = len(sec_events) + len(sec_high) + len(sec_sales) + len(sec_rates) + len(sec_mvno)
    today_n = sum(1 for lst in (sec_events, sec_high, sec_sales, sec_rates, sec_mvno) for r in lst if r[0] == today)

    page_url = SITE_URL + "deadline/"
    title = "이번 주 마감 — 7일 안에 끝나는 이벤트·세일·재테크 특판·알뜰폰"
    desc = (
        f"오늘({today.strftime('%Y.%m.%d')})부터 7일 안({week_end}까지)에 마감하는 무로그인 이벤트 {len(sec_events)}건, "
        f"대박 인원 500+ 이벤트 {len(sec_high)}건, 브랜드 세일 {len(sec_sales)}건, 재테크 특판·알뜰폰 특가를 마감 빠른 순으로 모았어요. "
        "공식 페이지에서 확인하고 마감 직전에 놓치지 마세요."
    )
    top_ld = []
    for d, name, org, meta2, dlabel, url, extra in (sec_events + sec_high + sec_sales + sec_rates + sec_mvno)[:20]:
        top_ld.append({"@type": "ListItem", "position": len(top_ld) + 1, "name": name, "url": url})
    jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": page_url + "#webpage",
                "url": page_url,
                "name": title + " | 돈줍는날",
                "description": desc,
                "inLanguage": "ko-KR",
                "datePublished": today.isoformat(),
                "dateModified": today.isoformat(),
                "isPartOf": {"@type": "WebSite", "name": SITE_NAME, "url": SITE_URL},
                "publisher": {"@type": "Organization", "name": SITE_NAME, "url": SITE_URL,
                              "logo": {"@type": "ImageObject", "url": SITE_URL + "assets/logo-512.png"}},
                "mainEntity": {"@type": "ItemList", "numberOfItems": len(top_ld), "itemListElement": top_ld},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": SITE_URL},
                    {"@type": "ListItem", "position": 2, "name": "이번 주 마감", "item": page_url},
                ],
            },
        ],
    }

    parts = [
        render_section("🎁", "event", "무로그인 이벤트", "이름·연락처만으로 참여하는 간편 응모", sec_events, "/", "이벤트 전체", "/", "이번 주에 마감하는 무로그인 이벤트가 없어요."),
        render_section("🏆", "high", "대박 인원 500+", "추첨 인원 500명 이상 앱·로그인 이벤트", sec_high, "/", "500+ 전체", "/", "이번 주에 마감하는 대박 인원 이벤트가 없어요."),
        render_section("🏷️", "sale", "브랜드 세일", "공식 확인 브랜드 할인·프로모션", sec_sales, "/sale/", "세일 전체", "/sale/", "이번 주에 마감하는 브랜드 세일이 없어요."),
        render_section("💰", "rates", "재테크 특판·예적금", "은행 공식 공지 기준 판매 기간", sec_rates, "/bank/", "재테크 전체", "/bank/", "이번 주에 판매가 끝나는 특판·예적금이 없어요."),
        render_section("📱", "mvno", "알뜰폰 특가", "알뜰폰허브 공식 이벤트 기준", sec_mvno, "/bank/", "알뜰폰 전체", "/bank/", "이번 주에 끝나는 알뜰폰 특가가 없어요."),
    ]

    best_link_html = ""
    if best_page:
        _bp = str(best_page).lstrip("/")
        _bm = re.search(r"best-\d{4}-(\d{2})\.html", _bp)
        _bl = f"{int(_bm.group(1))}월 " if _bm else ""
        best_link_html = f'<a href="/{_bp}">🏆 {_bl}편의점 1+1 BEST 20</a>'
    html = _subpage_head(title, desc, page_url, jsonld) + DEADLINE_CSS + _subpage_header("⏳ 이번 주 마감", "")
    html += f'''
  <main>
    <section class="hero" aria-labelledby="dlHeading">
      <h1 id="dlHeading">⏳ 이번 주 마감</h1>
      <p>{today.strftime('%Y.%m.%d')} 기준 · {week_end}까지 7일 안에 끝나는 이벤트·세일·특판·알뜰폰을 모았어요</p>
      <div class="dl-lead">
        <span class="dl-pill is-hot" id="dlPillTotal">🔥 마감 임박 총 <b>{total}건</b></span>
        <span class="dl-pill" id="dlPillToday">⏰ 오늘 마감 <b>{today_n}건</b></span>
        <span class="dl-pill" id="dlPillEvent">🎁 이벤트 <b>{len(sec_events)}</b></span>
        <span class="dl-pill" id="dlPillHigh">🏆 500+ <b>{len(sec_high)}</b></span>
        <span class="dl-pill" id="dlPillSale">🏷️ 세일 <b>{len(sec_sales)}</b></span>
      </div>
    </section>

{chr(10).join(parts)}

    <p class="dl-note"><strong>확인해 두세요:</strong> 각 항목의 마감일·조건·경품은 공식 페이지 기준이며 조기 종료·변경될 수 있어요. 자세한 일정은 <a href="/calendar/">2027 캘린더</a>와 <a href="/">이벤트 전체 목록</a>에서도 볼 수 있어요.</p>

    <nav class="related-bar" aria-label="이어서 보기"><span class="related-k">이어서 보기</span><a href="/calendar/">🗓️ 2027 캘린더</a><a href="/">🎁 이벤트</a><a href="/sale/">🏷️ 세일</a><a href="/bank/">💰 재테크</a>{best_link_html}</nav>
{_page_quick_links()}
    <p class="back-home"><a href="/">← 돈줍는날 홈으로</a></p>
  </main>

  <footer class="footer">
    <nav class="footer-links" aria-label="사이트 안내">
{_page_footer_links()}
    </nav>
    <p class="disclaimer">각 항목의 마감일·당첨 조건·혜택은 공식 페이지 기준이며 변경될 수 있습니다. 이 페이지는 {today.strftime('%Y.%m.%d')} 기준 공개 데이터로 자동 정리한 참고 자료입니다.</p>
  </footer>
</div>

<div class="share-toast" data-share-toast role="status" aria-live="polite"></div>
{DEADLINE_AUTOEND_JS}<script src="/assets/share-bar.js" defer></script>
<script src="/assets/a2hs.js" defer></script>
</body>
</html>
'''
    out = ROOT / "deadline" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    return total


def url_dedupe_key(url):
    """정규화 URL: http/https·www.·끝 /·추적 파라미터(utm_*, fbclid, gclid, ref)를 무시하고 비교."""
    s = str(url or "").strip()
    if not s:
        return ""
    try:
        sp = urlsplit(s)
    except ValueError:
        return s.lower()
    if not sp.netloc:
        return s.lower()
    host = sp.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    q = [(k, v) for k, v in parse_qsl(sp.query, keep_blank_values=True)
         if not re.match(r"^(utm_|fbclid$|gclid$|ref$|mc_)", k, re.I)]
    return urlunsplit(("https", host, sp.path.rstrip("/"), urlencode(sorted(q)), ""))


def title_dedupe_key(title):
    """제목 비교용: 공백·특수문자·[태그]·(괄호)·연도·'이벤트/무로그인' 같은 꾸밈말을 뺀다."""
    t = str(title or "").lower()
    t = re.sub(r"\[[^\]]*\]|\([^)]*\)|【[^】]*】|<[^>]*>", "", t)
    t = re.sub(r"(2027|2026|2025|무로그인|이벤트|event|안내|공지)", "", t)
    return re.sub(r"[\s\W_]+", "", t)


def dedupe_items(items):
    """같은 id 이거나 '정규화 URL + 정규화 제목'이 완전히 같은 항목만 하나만 남긴다.
    (같은 캠페인 페이지를 쓰는 서로 다른 회차·퀴즈는 제목이 달라서 보존된다.)"""
    out, seen_keys, seen_ids = [], set(), set()
    for it in items or []:
        if not isinstance(it, dict):
            continue
        iid = str(it.get("id") or "")
        ukey = url_dedupe_key(it.get("url"))
        tkey = title_dedupe_key(it.get("title"))
        key = (ukey, tkey) if (ukey and tkey) else ("", iid)
        if (iid and iid in seen_ids) or key in seen_keys:
            continue
        if iid:
            seen_ids.add(iid)
        seen_keys.add(key)
        out.append(it)
    return out


def audit_duplicates(events, high, coupons, sales):
    """정규화 URL·제목 기준 중복을 전수 점검해 경고 문구를 돌려준다(삭제는 하지 않음 · 보고용)."""
    buckets = [("무로그인 이벤트", events), ("앱·로그인 500+", high), ("쿠폰·포인트", coupons), ("브랜드 세일", sales)]
    url_map, title_map = {}, {}
    for name, items in buckets:
        for it in items or []:
            if not isinstance(it, dict):
                continue
            uk = url_dedupe_key(it.get("url"))
            if uk:
                url_map.setdefault(uk, []).append((name, str(it.get("id"))))
            tk = title_dedupe_key(it.get("title"))
            if tk:
                title_map.setdefault((name, tk), []).append(str(it.get("id")))
    warnings = []
    for uk, rows in url_map.items():
        if len(rows) > 1:
            warnings.append(f"같은 URL {len(rows)}건: {uk[:90]} ← " + ", ".join(f"{n}:{i}" for n, i in rows))
    for (name, tk), ids in title_map.items():
        if len(ids) > 1:
            warnings.append(f"같은 제목 {len(ids)}건({name}): {tk[:40]} ← " + ", ".join(ids))
    return warnings


def sync_calendar_counts():
    """calendar/index.html의 생활·세금 일정 개수 표기(칩·안내 문구·메타 설명)를 실제 카드 수로 자동 일치시킨다."""
    cal = ROOT / "calendar" / "index.html"
    if not cal.exists():
        return None
    html = cal.read_text(encoding="utf-8")
    months = re.findall(r'<article class="cal-item" data-month="(\d+)"', html)
    total = len(months)
    if not total:
        return None
    per = {}
    for m in months:
        per[int(m)] = per.get(int(m), 0) + 1
    before = html
    html = re.sub(r'(data-month="0"[^>]*>전체 \()\d+(\))', lambda m: f"{m.group(1)}{total}{m.group(2)}", html, count=1)
    html = re.sub(r'>(\d{1,2})월 \(\d+\)(</button>)', lambda m: f">{m.group(1)}월 ({per.get(int(m.group(1)), 0)}){m.group(2)}", html)
    html = re.sub(r'(id="calCount"[^>]*>)\d+(\s*개 일정[^<]*</p>)', lambda m: f"{m.group(1)}{total}{m.group(2)}", html, count=1)
    html = re.sub(r'(일정 )\d+(개)', lambda m: f"{m.group(1)}{total}{m.group(2)}", html)
    if html != before:
        cal.write_text(html, encoding="utf-8")
    return total


def sync_best_links(best_page, cvs_data):
    """홈·꿀팁 허브 '이어서 보기'의 편의점 BEST 20 링크를 현재 월 페이지로 자동 갱신한다."""
    if not best_page:
        return 0
    month = str(cvs_data.get("month") or "")
    m = int(month.split("-")[1]) if "-" in month else ""
    href = "/" + str(best_page).lstrip("/")
    label = f"🏆 {m}월 편의점 BEST 20" if m else "🏆 편의점 BEST 20"
    anchor = f'<a href="{href}">{label}</a>'
    n = 0
    for rel, key in (("index.html", "CVS_BEST_LINK_INDEX"), ("guide/index.html", "CVS_BEST_LINK_GUIDE")):
        p = ROOT / rel
        if not p.exists():
            continue
        html = p.read_text(encoding="utf-8")
        s_tag, e_tag = f"<!-- {key}_START -->", f"<!-- {key}_END -->"
        if s_tag not in html or e_tag not in html:
            continue
        new_html = re.sub(re.escape(s_tag) + r".*?" + re.escape(e_tag), lambda _m: s_tag + anchor + e_tag, html, count=1, flags=re.S)
        if new_html != html:
            p.write_text(new_html, encoding="utf-8")
            n += 1
    return n


def ensure_sitemap_extra(extra_locs):
    """새 페이지(/deadline/, /cvs/best-YYYY-MM.html)를 sitemap.xml에 멱등하게 추가한다."""
    if not SITEMAP_PATH.exists():
        return
    text = SITEMAP_PATH.read_text(encoding="utf-8")
    today_stamp = (datetime.now(KST)).date().isoformat()
    changed = False
    for loc_url in extra_locs:
        loc = f"<loc>{loc_url}</loc>"
        if loc in text:
            continue
        entry = (
            "  <url>\n"
            f"    {loc}\n"
            f"    <lastmod>{today_stamp}</lastmod>\n"
            "    <changefreq>daily</changefreq>\n"
            "    <priority>0.8</priority>\n"
            "  </url>\n"
        )
        if "</urlset>" not in text:
            break
        text = text.replace("</urlset>", entry + "</urlset>", 1)
        changed = True
    if changed:
        SITEMAP_PATH.write_text(text, encoding="utf-8")


# ----- 3) 꿀팁 글 하단 '관련 계산기·코너' 2줄 자동 연결 -----
GUIDE_TOOLS_START = "<!-- GUIDE_TOOLS_START -->"
GUIDE_TOOLS_END = "<!-- GUIDE_TOOLS_END -->"
GUIDE_TOOLS_RULES = (
    # (파일명 키워드, 1번째 줄 도구, 2번째 줄 코너)
    (("tax", "rent", "refund", "checklist", "hidden-money", "car-tax", "inspection", "scholarship", "pension", "insurance", "wage", "savings", "card-point"),
     (("/calc/", "🧮 세후 이자·주휴수당 계산기"), ("/bank/", "💰 특판·파킹통장 금리 비교")),
     (("/bank/", "💰 재테크 특판·카드·알뜰폰"), ("/calc/", "🧮 할인율·단가 계산기"))),
    (("ktx", "seollal", "no-login", "event", "monthly", "telecom", "subscription"),
     (("/", "🎁 무로그인 이벤트"), ("/hotdeal/", "🔥 핫딜")),
     (("/cvs/", "🏪 편의점 1+1"), ("/calendar/", "🗓️ 2027 캘린더"))),
)


def guide_tools_html(filename, title):
    low = (filename + " " + title).lower()
    line1 = (("/calc/", "🧮 생활 계산기"), ("/bank/", "💰 재테크"))
    line2 = (("/", "🎁 이벤트"), ("/hotdeal/", "🔥 핫딜"))
    if any(k in low for k in ("tax", "rent", "refund", "checklist", "hidden-money", "car-tax", "inspection", "scholarship", "pension", "insurance", "wage", "savings", "card-point")):
        line1 = (("/calc/", "🧮 세후 이자·할인율 계산기"), ("/bank/", "💰 특판·파킹통장 금리"))
        line2 = (("/", "🎁 무로그인 이벤트"), ("/hotdeal/", "🔥 핫딜"))
    elif any(k in low for k in ("ktx", "seollal", "no-login", "event", "monthly", "telecom", "subscription")):
        line1 = (("/", "🎁 무로그인 이벤트"), ("/hotdeal/", "🔥 핫딜"))
        line2 = (("/cvs/", "🏪 편의점 1+1"), ("/calendar/", "🗓️ 2027 캘린더"))
    elif any(k in low for k in ("bank", "parking", "card", "telecom", "subscription", "youth", "savings")):
        line1 = (("/bank/", "💰 재테크 특판·카드·알뜰폰"), ("/calc/", "🧮 세후 이자 계산기"))
        line2 = (("/cvs/", "🏪 편의점 1+1"), ("/deadline/", "⏳ 이번 주 마감"))
    rows = (
        f'      <div class="gt-row"><span class="gt-k">관련 계산기·코너</span>'
        f'<a href="{line1[0][0]}">{esc(line1[0][1])}</a><a href="{line1[1][0]}">{esc(line1[1][1])}</a></div>\n'
        f'      <div class="gt-row"><span class="gt-k">이어 보기</span>'
        f'<a href="{line2[0][0]}">{esc(line2[0][1])}</a><a href="{line2[1][0]}">{esc(line2[1][1])}</a></div>'
    )
    return (
        f'{GUIDE_TOOLS_START}\n'
        '    <nav class="guide-tools" aria-label="관련 계산기·코너">\n'
        f'{rows}\n'
        '    </nav>\n'
        f'    {GUIDE_TOOLS_END}'
    )


def ensure_guide_tools():
    """모든 꿀팁 글(월별 모음 포함) 하단에 '관련 계산기·코너' 2줄 박스를 멱등하게 넣는다."""
    guide_dir = ROOT / "guide"
    if not guide_dir.is_dir():
        return 0
    count = 0
    block_re = re.compile(re.escape(GUIDE_TOOLS_START) + r".*?" + re.escape(GUIDE_TOOLS_END), re.S)
    for path in sorted(guide_dir.glob("*.html")):
        if path.name == "index.html":
            continue
        html = path.read_text(encoding="utf-8")
        title = read_title(html) or path.stem
        block = guide_tools_html(path.name, title)
        if GUIDE_TOOLS_START in html and GUIDE_TOOLS_END in html:
            new_html = block_re.sub(lambda m: block, html, count=1)
        else:
            # 글 본문이 끝나는 </article> 바로 앞에 넣는다(없으면 </main> 앞).
            anchor = "  </article>"
            if anchor in html:
                new_html = html.replace(anchor, "    " + block + "\n" + anchor, 1)
            elif "</article>" in html:
                new_html = html.replace("</article>", "    " + block + "\n  </article>", 1)
            else:
                continue
        if new_html != html:
            path.write_text(new_html, encoding="utf-8")
            count += 1
    return count


def main():
    events = json.loads(EVENTS_PATH.read_text(encoding="utf-8"))
    if not isinstance(events, list):
        raise SystemExit("events.json must be a JSON array")
    today = datetime.now(KST).date()
    expired = sync_expired_statuses(today)
    if expired:
        events = json.loads(EVENTS_PATH.read_text(encoding="utf-8"))
        print(f"Auto-expired {len(expired)} items (KST {today}): " + ", ".join(f"{f}:{i}" for f, i, _ in expired[:12]) + (" …" if len(expired) > 12 else ""))
    _n_ev = len(events)
    events = dedupe_items(events)
    if len(events) != _n_ev:
        print(f"Deduped events: {_n_ev} → {len(events)}")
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
    high = dedupe_items(high)
    hw_ordered = sorted(high, key=lambda ev: hw_sort_key(ev, today))
    hw_ongoing = [ev for ev in hw_ordered if not is_ended(ev, today)]
    hw_ended = [ev for ev in hw_ordered if is_ended(ev, today)]
    hw_rows = "\n".join(
        hw_row_html(ev, today) for ev in (hw_ongoing[:PAGE_SIZE] + hw_ended)
    )

    coupons = json.loads(COUPONS_PATH.read_text(encoding="utf-8"))
    if not isinstance(coupons, list):
        raise SystemExit("coupons.json must be a JSON array")
    coupons = dedupe_items(coupons)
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
    _n_sa = len(sales_data)
    sales_data = dedupe_items(sales_data)
    if len(sales_data) != _n_sa:
        print(f"Deduped sales: {_n_sa} → {len(sales_data)}")
    for w in audit_duplicates(events, high, coupons, sales_data):
        print("Duplicate check — " + w)
    sale_count = build_sale_page(sales_data, today)
    bank_rates = load_bank_rates()
    bank_cards = load_bank_cards()
    bank_mvno = load_bank_mvno()
    bank_count = build_bank_page(bank_rates, bank_cards, bank_mvno, today)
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
    sync_calendar_counts()
    # Wave B: 편의점 월간 BEST 20 · 이번 주 마감 · 꿀팁 하단 관련 도구 2줄
    best_page = build_cvs_best_page(cvs_data, today)
    deadline_total = build_deadline_page(events, high, sales_data, bank_rates, bank_mvno, today, best_page=best_page)
    extra_locs = [SITE_URL + "deadline/"]
    if best_page:
        extra_locs.append(SITE_URL + best_page)
    ensure_sitemap_extra(extra_locs)
    guide_tool_pages = ensure_guide_tools()
    extra_pages = ["deadline/index.html"] + ([best_page] if best_page else [])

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
    sync_best_links(best_page, cvs_data)
    ensure_site_tools(extra_pages)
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
    print("Ensured site tools: global search button/assets on", len(SITE_PAGES) + len(extra_pages), "pages")
    print(f"Built cvs best page: {best_page or 'skipped'} · deadline/index.html: {deadline_total} items · guide tools: {guide_tool_pages} pages")


if __name__ == "__main__":
    main()
