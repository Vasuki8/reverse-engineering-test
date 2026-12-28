"""HMRC "trade by preference" files: BDSPref2610.csv and so on.

One line per 8-digit code, country of origin, customs regime and tariff treatment. Values are in pounds and include
freight and insurance. No company names. Published under the Open Government Licence v3.0.
"""
import csv
import io
import re

from .countries import HOME

COLUMNS = ("cooalpha", "comcode", "statreg", "eligibility", "use", "perref", "statvalue", "netmass")
# The tariff treatment used. Eurostat uses the same codes. U21 and U31 are lower rates above zero.
FREE, FULL, KNOWN = {"U10", "U20", "U30"}, "U11", {"U10", "U11", "U20", "U21", "U30", "U31"}
LOWER_EXISTS = {"E2", "E3", "E5"}  # a developing-country or trade-agreement rate was available
ORIGINS = {"XS": "RS"}  # HMRC's own code for Serbia


def treatment(usd, regime, eligible, use, origin="", rates=None):
    """(known, free, lower, missed, rated, full duty, lower duty): what counts towards each total in store.SCHEMA.

    rates() gives the full and the lower duty rate of the goods, or None. It is only asked about India's missed goods.
    """
    # Goods brought in for processing owe no duty at all, so only normal imports show whether a lower rate was used.
    lower = usd if regime == "1" and eligible in LOWER_EXISTS and use in KNOWN and use != "U10" else 0.0
    missed = lower if use == FULL else 0.0
    found = rates() if missed and rates and origin == HOME else None
    duty = (missed, missed * found[0], missed * found[1]) if found else (0.0, 0.0, 0.0)
    return usd if use in KNOWN else 0.0, usd if use in FREE else 0.0, lower, missed, *duty


def parse(stream, rates, duties):
    """Yield (country, 6-digit code, origin, month, usd, kg, priced, *treatment()), or None for a bad line."""
    reader = csv.reader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
    header = [name.strip().lower() for name in next(reader, [])]
    missing = [name for name in COLUMNS if name not in header]
    if missing:
        raise ValueError(f"the file has no column {', '.join(missing)}")
    places = [header.index(name) for name in COLUMNS]
    for line in reader:
        try:
            origin, code, regime, eligible, use, month, value, kg = (line[n].strip().upper() for n in places)
            value, kg = float(value or 0), float(kg or 0)
        except (IndexError, ValueError):
            yield None
            continue
        if not re.match(r"\d{6}", code) or not re.fullmatch(r"20\d{4}", month):
            yield None
            continue
        usd = value * rates.usd("GBP", month)
        yield ("GB", code[:6], ORIGINS.get(origin, origin), month, usd, kg, usd if kg > 0 else 0.0,
               *treatment(usd, regime, eligible, use, origin, lambda: duties.find("GB", code, month)))
