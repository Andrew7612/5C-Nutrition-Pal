"""Frank's menu for today. Kept separate from frary.py so a broken feed only affects one hall."""

from frank_frary.pomona import scrape

URL = "https://api.pomona.edu/eatec/Frank.json"
MENU = scrape(URL)
