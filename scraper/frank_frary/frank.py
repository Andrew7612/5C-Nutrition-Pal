"""Frank's menu. Kept separate from frary.py so a broken feed only affects one hall."""

from frank_frary.pomona import scrape

URL = "https://api.pomona.edu/eatec/Frank.json"


def scrape_day(day):
    """one day's parsed items, for menu_database.py; returns (parsed items, None)"""
    return scrape(URL, day), None
