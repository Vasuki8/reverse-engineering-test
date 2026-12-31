"""Official duty rates for Indian goods, saved next to the statistics files so that loading works offline.

UK: the Department for Business and Trade's "Tariffs to trade with the UK", under the Open Government Licence v3.0.
EU: the European Commission's monthly "Duties Import 01-99" spreadsheets, a public copy of its TARIC database.
"""
import csv
import functools
import io
import json
import math
import re
import urllib.request

from .countries import HOME
from .spreadsheet import read_sheet

FILE = "duty_rates_{}.csv"  # GB or EU
COLUMNS = ("code", "kind", "percent", "start", "end")  # percent is empty when the duty is not a plain percentage
EVERYONE = "1011"  # the area code for all countries
UK = "https://data.api.trade.gov.uk/v1/datasets/uk-tariff-2021-01-01/versions/latest/tables/measures-on-declarable-commodities/data"
UK_LOWER = (HOME, "1060")  # India's own rates, and the Developing Countries Trading Scheme's standard ones
EU = "https://circabc.europa.eu/"
EU_LIBRARY = "64db9d0f-e7c9-4084-afe9-f47e70e53c10"
EU_FIRST = "202507"  # the library starts here, so older statistics get no estimate of the extra duty
EU_LOWER = (HOME, "2020")  # India's own rates, once there are any, and the general ones for developing countries


class Duties:
    def __init__(self, folder):
        self.folder, self.tables = folder, {}
        self.find = functools.lru_cache(maxsize=None)(self._find)

    def _table(self, place):
        if place not in self.tables:
            path, table = self.folder / FILE.format(place), {}
            if not path.exists():
                raise ValueError(f"{path} is missing. The fetch command saves it with the statistics")
            for row in read(path):
                table.setdefault((row["kind"], row["code"][:8]), []).append(row)
            self.tables[place] = table
        return self.tables[place]

    def _rates(self, place, kind, code, date):
        """[(code, rate), ...] of the products under an 8-digit code, or of the nearest larger group that has rates."""
        for length in range(8, 1, -1):
            group, found = code[:length].ljust(8, "0"), []
            for row in self._table(place).get((kind, group), ()):
                if (length == 8 or row["code"] == group + "00") and row["start"] <= date <= (row["end"] or date):
                    found.append((row["code"], float(row["percent"]) / 100 if row["percent"] else math.inf))
            if found:
                return found
        return []

    def _find(self, place, code, month):
        """(full rate, lower rate) on the first of the month for Indian goods that paid the full rate.

        None when the files give no single percentage for the 8-digit code.
        """
        date = f"{month[:4]}-{month[4:]}-01"
        # These goods paid duty, so a zero belongs to another product or to medicines with an exemption.
        full = {rate for _, rate in self._rates(place, "full", code[:8], date) if rate}
        best = {}
        for product, rate in self._rates(place, "lower", code[:8], date):
            best[product] = min(rate, best.get(product, math.inf))  # the UK has two schemes that cover India
        lower = set(best.values())
        if len(full) != 1 or len(lower) != 1 or not min(lower) < min(full) < math.inf:
            return None
        return full.pop(), lower.pop()


def read(path):
    with path.open(newline="") as file:
        return list(csv.DictReader(file))


def _percent(text):
    found = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*%\s*", text)
    return f"{float(found[1]):g}" if found else ""


def _open(url):
    return urllib.request.urlopen(url, timeout=120)


def british():
    """The rates in force now. The file leaves out those that have ended."""
    for kind, column, wanted in (("full", "measure__type__id", "103"),
                                 *(("lower", "measure__geographical_area__id", area) for area in UK_LOWER)):
        with _open(f"{UK}?format=csv&query-simple=&{column}={wanted}") as response:
            for row in csv.DictReader(io.TextIOWrapper(response, encoding="utf-8-sig", newline="")):
                if (row["measure__type__id"] != ("103" if kind == "full" else "142")
                        or kind == "full" and row["measure__geographical_area__id"] != EVERYONE
                        or HOME in row["measure__excluded_geographical_areas__ids"].split("|")):
                    continue
                end = row["measure__effective_end_date"]
                yield (row["commodity__code"], kind, _percent(row["measure__duty_expression"]),
                       row["measure__effective_start_date"], "" if end == "#NA" else end)


def european(month):
    """The rates on the first of a month, from that month's own spreadsheet."""
    folder = _pick(_pick(EU_LIBRARY, month[:4]), f"{month[4:]} - ")
    with _open(f"{EU}rest/download/{_pick(folder, 'Duties Import')}") as response:
        rows = read_sheet(response, ("Goods code", "Add code", "Order No.", "Start date", "End date", "Origin code",
                                     "Meas. type code", "Duty"))
        date = f"{month[:4]}-{month[4:]}-01"
        for code, extra, quota, start, end, area, kind, duty in rows:
            kind = {("103", EVERYONE): "full", **{("142", a): "lower" for a in EU_LOWER}}.get((kind, area))
            if kind and not quota and (kind == "full" or not extra) and _iso(start) <= date <= (_iso(end) or date):
                yield code, kind, _percent(duty), date, date


def _iso(date):
    return "-".join(reversed(date.split("-")))


def _pick(folder, start):
    """The id of the one item in a folder of the Commission's file library whose name starts like this."""
    with _open(f"{EU}service/circabc/spaces/{folder}/children?language=en&page=1&limit=100&order=name_ASC&guest=true") as response:
        found = [item["id"] for item in json.loads(response.read(), strict=False)["data"] if item["name"].startswith(start)]
    if len(found) != 1:
        raise ValueError(f"the EU's duty rate library has {len(found)} items called {start!r}, so it may have changed")
    return found[0]


def download(place, folder, months=()):
    """Save the rates for the UK, or for the EU in the given months. Months saved earlier are kept."""
    path = folder / FILE.format(place)
    rows = []
    if place == "EU":
        rows = [tuple(row.values()) for row in read(path)] if path.exists() else []
        saved = {row[3][:7].replace("-", "") for row in rows}
        for month in sorted(set(months) - saved):
            if month >= EU_FIRST:
                rows += european(month)
    else:
        rows += british()
    part = path.with_suffix(".part")
    with part.open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(COLUMNS)
        writer.writerows(rows)
    part.replace(path)
