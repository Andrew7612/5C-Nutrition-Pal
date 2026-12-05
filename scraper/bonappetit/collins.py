"""Collins's menu for today. Kept separate so a broken site only affects one hall."""

from bonappetit.bonappetit import scrape

URL = "https://collins-cmc.cafebonappetit.com/cafe/collins/"
RAW, MENU = scrape(URL, "Collins")
