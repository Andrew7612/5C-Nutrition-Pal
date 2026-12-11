"""Which days each scrape run fetches.

GitHub's scheduled runs start hours late or not at all, so every run fetches today
and tomorrow. Then a run at any hour leaves the app with the next morning's menu.
Days are in Pacific time, the dining halls' own time: GitHub's runners use UTC,
which is already tomorrow after 4pm Pacific.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

PACIFIC = ZoneInfo("America/Los_Angeles")
DAYS_AHEAD = 1   # 0 = today only, 1 = today and tomorrow


def today() -> date:
    return datetime.now(PACIFIC).date()


def serve_days() -> list[date]:
    start = today()
    return [start + timedelta(days=n) for n in range(DAYS_AHEAD + 1)]
