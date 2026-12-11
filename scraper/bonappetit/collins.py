"""Collins's menu. Kept separate so a broken site only affects one hall."""

from bonappetit.bonappetit import scrape

URL = "https://collins-cmc.cafebonappetit.com/cafe/collins/"   # day pages live under this: <URL>2026-12-10/


def scrape_day(day):
    """one day's menu, for menu_database.py; returns (parsed items, raw menu)"""
    raw, menu = scrape(URL, "Collins", day)
    return menu, raw
