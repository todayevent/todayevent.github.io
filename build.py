#!/usr/bin/env python3
"""events.json을 기준으로 index.html의 정적 목록(검색 노출용)과 요약 숫자를 갱신합니다.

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


COUPANG_BANNER_HTML = (
    '      <section class="coupang-deals coupang-inline" aria-label="쿠팡 파트너스 골드박스 특가 배너">\n'
    '        <a href="https://link.coupang.com/a/jOMHn3wBa0" target="_blank" rel="sponsored noopener" referrerpolicy="unsafe-url"><img src="https://ads-partners.coupang.com/banners/1072985?trackingCode=AF2507357&subId=&traceId=V0-301-969b06e95b87326d-I1072985&w=728&h=90" alt="쿠팡 골드박스 특가 보기"></a>\n'
    '        <p class="coupang-note">✱ 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>\n'
    '      </section>'
)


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
    row_blocks = [row_html(ev, today) for ev in ordered]
    if row_blocks:
        # Same placement rule as the JS renderer in index.html: after the 10th row,
        # or halfway down when 10 or fewer rows are shown.
        split = 10 if len(row_blocks) > 10 else max(1, len(row_blocks) // 2)
        row_blocks = row_blocks[:split] + [COUPANG_BANNER_HTML] + row_blocks[split:]
    rows = "\n".join(row_blocks)

    html = INDEX_PATH.read_text(encoding="utf-8")
    new_html, count = re.subn(
        r"(<!-- EVENTS_START -->).*?(<!-- EVENTS_END -->)",
        lambda m: m.group(1) + "\n" + rows + "\n    " + m.group(2),
        html,
        count=1,
        flags=re.S,
    )
    if count != 1:
        raise SystemExit("EVENTS_START / EVENTS_END markers not found in index.html")

    ongoing = sum(1 for ev in ordered if (days_left(ev.get("deadline"), today) is None or days_left(ev.get("deadline"), today) >= 0))
    urgent = sum(1 for ev in ordered if (days_left(ev.get("deadline"), today) is not None and 0 <= days_left(ev.get("deadline"), today) <= 3))
    latest = max((ev.get("updatedAt") for ev in ordered if ev.get("updatedAt")), default=today.isoformat())

    new_html = re.sub(r'(<div class="stat-value" id="statOngoing">)\d+(</div>)', rf"\g<1>{ongoing}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value" id="statUrgent">)\d+(</div>)', rf"\g<1>{urgent}\g<2>", new_html, count=1)
    new_html = re.sub(r'(<div class="stat-value date" id="statUpdated">)[^<]*(</div>)', rf"\g<1>{latest.replace('-', '.')}\g<2>", new_html, count=1)

    INDEX_PATH.write_text(new_html, encoding="utf-8")
    print(f"Built index.html: {len(events)} events, ongoing={ongoing}, urgent={urgent}, updated={latest} (KST {today})")


if __name__ == "__main__":
    main()
