"""McConnell's menu for today. Kept separate so a broken site only affects one hall."""

from bonappetit.bonappetit import scrape

URL = "https://pitzer.cafebonappetit.com/"
RAW, MENU = scrape(URL, "McConnel")   # menu_database.py's HALL_NAMES maps this to "mcconnell"
