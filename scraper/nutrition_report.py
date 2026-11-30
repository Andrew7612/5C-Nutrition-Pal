"""
Nutrition issues report for Frank and Frary, to send to Pomona dining.

    python scraper/nutrition_report.py                          Markdown report to the screen
    python scraper/nutrition_report.py --out report.md          ...or to a file
    python scraper/nutrition_report.py --csv issues.csv         also save a CSV (keep it for --compare)
    python scraper/nutrition_report.py --compare issues.csv     also list what's been fixed since that CSV

It reads every day Pomona's feed currently publishes (usually the next week), not
just today, and runs each item through the same check the daily upload uses
(menu_database.nutrition_check). Items are grouped by name with every date and
meal they're served, like the list Andrew sent Frank's manager in October.

Whole bars and stations ("PASTA BAR", "Breakfast Bar - ...") are left out: the
manager confirmed those stand for an entire pan or station, so they can't have
single-plate numbers.
"""

import argparse
import csv
import io
import sys
from contextlib import redirect_stdout
from datetime import datetime

import menu_database as md

HALLS = ("frank", "frary")
FIELDS = ["hall", "item", "station", "serving", "problem", "listed_kcal", "served"]


def load_week_rows():
    """Standard rows for every date in Frank's and Frary's feeds."""
    with redirect_stdout(io.StringIO()):   # pomona prints a line per skipped item
        from frank_frary import pomona
        rows = []
        for menu in (pomona.menu_frank, pomona.menu_frary):
            for location in menu:
                for record in pomona.parseLocation(location) or []:
                    rows.extend(md.to_row(record))
    return [r for r in rows if r["dining_hall"] in HALLS]


def served_label(serve_date, meal):
    return f"{serve_date.month}/{serve_date.day} {(meal or '').title()}".strip()


def collect_issues(rows):
    """One entry per (hall, item, problem), with every time it's served."""
    issues = {}
    for row in rows:
        if row["nutrition_status"] not in ("missing", "suspect"):
            continue
        problem = row["nutrition_issue"] or "no nutrition info"
        key = (row["dining_hall"], row["name"], problem)
        entry = issues.setdefault(key, {
            "hall": row["dining_hall"].title(),
            "item": row["name"],
            "station": row["station"] or "",
            "serving": row["serving"] or "",
            "problem": problem,
            "status": row["nutrition_status"],
            "listed_kcal": row["_listed"]["calories"],
            "served": [],
        })
        label = served_label(row["serve_date"], row["meal"])
        if label not in entry["served"]:
            entry["served"].append(label)
    return sorted(issues.values(), key=lambda e: (e["status"], e["hall"], e["item"].lower()))


def table(entries, with_problem):
    head = ["Item", "Hall", "Station", "Serving"] + (["Problem"] if with_problem else []) + ["Served"]
    lines = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    for e in entries:
        cells = [e["item"], e["hall"], e["station"], e["serving"]]
        if with_problem:
            cells.append(e["problem"])
        cells.append(", ".join(e["served"]))
        lines.append("| " + " | ".join(c.replace("|", "/") for c in cells) + " |")
    return "\n".join(lines)


def read_previous(path):
    with open(path, newline="") as f:
        return {(r["hall"], r["item"]): r for r in csv.DictReader(f)}


def markdown(issues, rows, fixed):
    dates = sorted({r["serve_date"] for r in rows})
    span = f"{dates[0]:%b %-d} – {dates[-1]:%b %-d, %Y}" if dates else "no dates"
    missing = [e for e in issues if e["status"] == "missing"]
    wrong = [e for e in issues if e["status"] == "suspect"]

    out = [f"# Frank and Frary nutrition data issues: {span}", ""]
    out.append(f"{len(missing)} items have no nutrition info and {len(wrong)} items list "
               f"numbers that look wrong. Generated {datetime.now():%b %-d, %Y}.")
    out.append("")
    if fixed is not None:
        out += [f"## Fixed since the last report ({len(fixed)})", ""]
        out += [f"- {f['item']} ({f['hall']})" for f in fixed] or ["- none yet"]
        out.append("")
    out += [f"## Numbers that look wrong ({len(wrong)})", ""]
    out.append("Most over-1,000 kcal items use pan-sized servings or whole cakes and sheets, so the "
               "value is likely for the whole batch. Items listed as only a few kcal for several "
               "ounces look like per-gram values.")
    out += ["", table(wrong, with_problem=True), ""]
    out += [f"## No nutrition info ({len(missing)})", "", table(missing, with_problem=False), ""]
    return "\n".join(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", help="write the Markdown report here instead of the screen")
    parser.add_argument("--csv", help="also write the issues as CSV")
    parser.add_argument("--compare", help="a CSV from an earlier run; lists items fixed since then")
    args = parser.parse_args()

    rows = load_week_rows()
    issues = collect_issues(rows)

    fixed = None
    if args.compare:
        now = {(e["hall"], e["item"]) for e in issues}
        # Only count an item as fixed if it's still on the menu, so it isn't just off this week.
        on_menu = {(r["dining_hall"].title(), r["name"]) for r in rows}
        fixed = [p for k, p in read_previous(args.compare).items() if k not in now and k in on_menu]

    report = markdown(issues, rows, fixed)
    if args.out:
        with open(args.out, "w") as f:
            f.write(report)
        print(f"Wrote {args.out}")
    else:
        print(report)

    if args.csv:
        with open(args.csv, "w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=FIELDS)
            writer.writeheader()
            for e in issues:
                writer.writerow({**{k: e[k] for k in FIELDS if k != "served"}, "served": "; ".join(e["served"])})
        print(f"Wrote {args.csv}", file=sys.stderr)


if __name__ == "__main__":
    main()
