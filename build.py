#!/usr/bin/env python3
"""events.json(1분컷 이벤트)과 high-winner.json(앱·로그인 500+ 이벤트)을 기준으로
index.html의 정적 목록(검색 노출용)과 요약 숫자를 갱신합니다.

사용법:
    python3 build.py

브라우저에서는 index.html이 events.json을 읽어 D-day를 실시간으로 다시 계산하므로,
events.json만 갱신해도 사이트 내용은 바로 바뀝니다. 이 스크립트는 JavaScript 없이
페이지를 읽는 검색 크롤러를 위한 초기 HTML 스냅샷을 최신 상태로 맞출 때 실행합니다.
"""
import json
import re
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EVENTS_PATH = ROOT / "events.json"
HIGH_WINNER_PATH = ROOT / "high-winner.json"
INDEX_PATH = ROOT / "index.html"
KST = timezone(timedelta(hours=9))


def days_left(deadline, today):
    if not deadline:
        return None
    y, m, d = map(int, deadline.split("-"))
    return (datetime(y, m, d, tzinfo=timezone.utc).date() - today).days


def badge_for(ev, d):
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


def action_label(d):
    return "바로가기" if d is not None and d < 0 else "참여"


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
    # Buckets: 0 = ongoing (d >= 0), 1 = undated, 2 = ended (d < 0).
    # Ended events always sit at the very bottom, most recently ended first.
    d = days_left(ev.get("deadline"), today)
    if d is None:
        return (1, 0, ev.get("title", ""))
    if d >= 0:
        return (0, d, ev.get("title", ""))
    return (2, -d, ev.get("title", ""))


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

# 상단 4탭 내비게이션(이벤트 · 핫딜 · 꿀팁 · 계산기). build.py는 이벤트 목록·요약 숫자만
# 다시 쓰므로 내비게이션은 그대로 남아야 한다. 혹시 사라지면 빌드를 멈추고 알린다.
NAV_LINKS = (
    'href="/" aria-current="page"><span class="nav-ico" aria-hidden="true">🎁</span>이벤트</a>',
    'href="/hotdeal/"><span class="nav-ico" aria-hidden="true">🔥</span>핫딜</a>',
    'href="/guide/"><span class="nav-ico" aria-hidden="true">💡</span>꿀팁</a>',
    'href="/calc/"><span class="nav-ico" aria-hidden="true">🧮</span>계산기</a>',
)


def assert_four_tab_nav(html):
    for link in NAV_LINKS:
        if link not in html:
            raise SystemExit(f"index.html is missing the 4-tab nav link: {link}")


# 메인 이벤트 탭 안의 2개 서브탭(1분컷 이벤트 | 앱·로그인 500+ 이벤트).
# build.py는 목록만 다시 쓰므로 서브탭과 패널 골격은 그대로 남아야 한다.
SUBTAB_MARKERS = (
    'data-subtab="cut">1분컷 이벤트</button>',
    'data-subtab="hw" tabindex="-1">앱·로그인 500+ 이벤트</button>',
    'id="panelCut"',
    'id="panelHw"',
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
    # 진행 중 → 마감일 미정 → 종료(하단) 순, 같은 묶음에서는 당첨 인원 많은 순.
    # 동률은 마감일 → id 순으로 고정해 브라우저 스크립트(hwSort)와 순서가 같아지게 한다.
    d = days_left(ev.get("deadline"), today)
    if d is None:
        bucket = 1
    elif d < 0:
        bucket = 2
    else:
        bucket = 0
    winner = -int(ev.get("winnerCount") or 0)
    return (bucket, winner, ev.get("deadline") or "", ev.get("id") or "")


def hw_row_html(ev, today):
    d = days_left(ev.get("deadline"), today)
    cls, label = badge_for(ev, d)
    closed_class = " is-closed" if d is not None and d < 0 else ""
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
        f'aria-label="{title} 공식 페이지에서 참여하기">참여하기</a>'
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
    return (
        f'      <article class="hw-card{closed_class}" data-id="{esc(ev.get("id"))}" data-tags="{tag_attr}">\n'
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


# 이벤트(1분컷·앱·로그인 500+) [공유] 버튼이 복사·공유하는 문구 맨 아래에 붙는 사이트 홍보 1줄.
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


def row_html(ev, today):
    d = days_left(ev.get("deadline"), today)
    cls, label = badge_for(ev, d)
    closed_class = " is-closed" if d is not None and d < 0 else ""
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
        f'      <article class="event-row{closed_class}" data-id="{esc(ev.get("id"))}">\n'
        f'        <div class="row-top">\n'
        f'          <a class="ev-title" href="{url}" target="_blank" rel="noopener noreferrer" title="{title}">{title}</a>\n'
        f'          <span class="dday {cls}">{esc(label)}</span>\n'
        f'        </div>\n'
        f'        <div class="row-bottom">\n'
        f'          <div class="ev-meta">{meta}</div>\n'
        f'          <button type="button" class="share-mini" data-share-url="{url}" data-share-title="{title}" data-share-meta="{esc(share_meta_for(ev))}" data-share-note="{esc(SITE_PROMO_NOTE)}" aria-label="{title} 공유"><span class="share-ico" aria-hidden="true">🔗</span>공유</button>\n'
        f'          <a class="ev-link" href="{url}" target="_blank" rel="noopener noreferrer" aria-label="{title} 공식 페이지 열기">{action_label(d)}</a>\n'
        f'        </div>\n'
        f'      </article>'
    )


def main():
    events = json.loads(EVENTS_PATH.read_text(encoding="utf-8"))
    if not isinstance(events, list):
        raise SystemExit("events.json must be a JSON array")
    today = datetime.now(KST).date()
    ordered = sorted(events, key=lambda ev: sort_key(ev, today))
    # 정적 HTML 스냅샷은 첫 페이지(20개)만 싣는다. 브라우저 스크립트가 events.json을
    # 읽어 현재 페이지에 맞춰 다시 그리므로 페이지 번호·개수 규칙은 index.html과 같다.
    first_page = ordered[:PAGE_SIZE]
    row_blocks = [row_html(ev, today) for ev in first_page]
    if row_blocks:
        row_blocks.insert(min(BANNER_AFTER_ROW, len(row_blocks)), COUPANG_BANNER_HTML)
    rows = "\n".join(row_blocks)

    high = json.loads(HIGH_WINNER_PATH.read_text(encoding="utf-8"))
    if not isinstance(high, list):
        raise SystemExit("high-winner.json must be a JSON array")
    hw_ordered = sorted(high, key=lambda ev: hw_sort_key(ev, today))
    hw_rows = "\n".join(hw_row_html(ev, today) for ev in hw_ordered[:PAGE_SIZE])

    html = INDEX_PATH.read_text(encoding="utf-8")
    html = ensure_share_bar(html)
    html = ensure_naver_verification(html)
    assert_four_tab_nav(html)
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

    ongoing = sum(1 for ev in ordered if (days_left(ev.get("deadline"), today) is None or days_left(ev.get("deadline"), today) >= 0))
    urgent = sum(1 for ev in ordered if (days_left(ev.get("deadline"), today) is not None and 0 <= days_left(ev.get("deadline"), today) <= 3))
    latest = max((ev.get("updatedAt") for ev in ordered if ev.get("updatedAt")), default=today.isoformat())

    new_html = re.sub(r'(<div class="stat-value" id="statOngoing">)\d+(</div>)', rf"\g<1>{ongoing}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value" id="statUrgent">)\d+(</div>)', rf"\g<1>{urgent}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value date" id="statUpdated">)[^<]*(</div>)', rf"\g<1>{latest.replace('-', '.')}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<span id="listCount">)[^<]*(</span>)', rf"\g<1>{len(events)}개\g<2>", new_html, count=1)
    new_html = re.sub(r'(<span id="hwListCount">)[^<]*(</span>)', rf"\g<1>{len(high)}개\g<2>", new_html, count=1)

    new_html = ensure_share_bar(new_html)
    new_html = ensure_naver_verification(new_html)
    assert_four_tab_nav(new_html)
    assert_event_subtabs(new_html)
    INDEX_PATH.write_text(new_html, encoding="utf-8")
    print(
        f"Built index.html: {len(events)} events, high-winner={len(high)}, "
        f"ongoing={ongoing}, urgent={urgent}, updated={latest} (KST {today})"
    )


if __name__ == "__main__":
    main()
