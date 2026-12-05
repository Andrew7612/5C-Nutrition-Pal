"""Frary's menu for today. Kept separate from frank.py so a broken feed only affects one hall."""

from frank_frary.pomona import scrape

URL = "https://api.pomona.edu/eatec/Frary.json"
MENU = scrape(URL)
