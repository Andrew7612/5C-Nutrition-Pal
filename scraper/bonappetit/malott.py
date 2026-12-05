"""Malott's menu for today. Kept separate so a broken site only affects one hall."""

from bonappetit.bonappetit import scrape

URL = "https://scripps.cafebonappetit.com/"
RAW, MENU = scrape(URL, "Malott")
