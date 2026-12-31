"""Product names for the 4- and 6-digit codes.

products.csv comes from HMRC's uktradeinfo.com commodity list (Open Government Licence v3.0).
"""
import csv
import re
from functools import cache
from pathlib import Path

EVERYDAY = {"medicine": "medicament", "drug": "medicament", "tablet": "medicament", "tire": "tyre", "jewelry": "jewellery",
            "bike": "motorcycle", "cloth": "fabric", "clothe": "garment", "phone": "telephone", "auto": "motor"}


@cache
def table():
    with open(Path(__file__).with_name("products.csv"), encoding="utf-8", newline="") as file:
        return {row["code"]: row["description"] for row in csv.DictReader(file)}


def name(code):
    """The description of a code, or of the closest shorter one."""
    for length in (6, 4):
        if len(code) >= length and code[:length] in table():
            return table()[code[:length]]
    return ""


def find(db, words, limit=30):
    """Six-digit products matching every word, those traded most in the loaded files first."""
    wanted = [re.sub(r"(?<=\w{3})s$", "", re.sub(r"(?<=x|h|s)es$", "", w)) for w in re.findall(r"\w+", words.lower())]
    wanted = [EVERYDAY.get(w, w) for w in wanted]
    if not wanted:
        return []
    traded = dict(db.execute("SELECT hs6, SUM(usd) FROM trade GROUP BY hs6 HAVING SUM(usd) > 0").fetchall())
    found = []
    for code, text in table().items():
        # Words inside "(excl. ...)" describe what the code does not cover.
        full = re.sub(r"\(excl\..*?(\)|$)", "", f"{text} {table().get(code[:4], '')}".lower())
        if len(code) == 6 and code in traded and all(re.search(rf"\b{re.escape(w)}", full) for w in wanted):
            found.append({"code": code, "product": text, "usd": traded[code]})
    found.sort(key=lambda r: -r["usd"])
    return found[:limit]
