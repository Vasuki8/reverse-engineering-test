"""Eurostat's monthly Comext files: full_v2_202609.7z (all trade) and tariff_202609.7z (how imports were taxed).

One line per member state, partner, 8-digit code and customs procedure. Values are in euros and include freight and
insurance. No company names. For goods from outside the EU the partner is the country of origin; for trade between
member states it is the country they were sent from, wherever they were made.
"""
import re

from .countries import EU
from .uk_statistics import treatment

PARTNERS = {"XS": "RS"}  # Serbia
NO_TREATMENT = (0.0,) * 7


def _rows(stream, *names):
    """Yield the wanted columns of each line. The files hold no quoted text, so splitting on commas is safe and fast."""
    header = stream.readline().decode("ascii", "replace").strip().split(",")
    missing = [name for name in names if name not in header]
    if missing:
        raise ValueError(f"the file has no column {', '.join(missing)}")
    places = [header.index(name) for name in names]
    for line in stream:
        cells = line.decode("ascii", "replace").rstrip().split(",")
        yield [cells[n] for n in places] if len(cells) == len(header) else None


def _partner(code):
    return "" if code[:1] == "Q" else PARTNERS.get(code, code)  # Q codes stand for secret or unknown partners


def _product(code):
    """The first 6 digits, or None for totals and for secret products such as 30XXXXXX."""
    return code[:6] if re.match(r"\d{6}", code) else None


def parse(stream, rates, duties=None):
    """Imports from the full_v2 files, in the shape described in uk_statistics.parse."""
    internal, usd, period = set(), 0, None
    for row in _rows(stream, "REPORTER", "PARTNER", "TRADE_TYPE", "PRODUCT_NC", "FLOW", "PERIOD", "VALUE_EUR", "QUANTITY_KG"):
        if row is None:
            yield None
            continue
        country, partner, kind, product, flow, month, value, kg = row
        if flow != "1":  # 2 is exports
            continue
        if kind == "I":
            internal.add(country)
        code = _product(product)
        if code is None:
            continue
        if month != period:
            usd, period = rates.usd("EUR", month), month
        value, kg = float(value or 0) * usd, float(kg or 0)
        yield country, code, _partner(partner), month, value, kg, value if kg > 0 else 0.0, *NO_TREATMENT
    late = sorted(set(EU) - internal)
    if late:
        raise ValueError(f"trade between EU countries is still missing for {', '.join(late)}. Eurostat adds it a month later")


def parse_tariff(stream, rates, duties):
    """How imports from outside the EU were taxed. Values are left at zero, because parse() already counts them."""
    usd, period = 0, None
    for row in _rows(stream, "REPORTER", "PARTNER", "PRODUCT", "STAT_PROCEDURE", "ELIGIBILITY", "IMPORT_REGIME", "PERIOD",
                     "VALUE_EUR"):
        if row is None:
            yield None
            continue
        country, partner, product, regime, eligible, use, month, value = row
        code = _product(product)
        if code is None:
            continue
        if month != period:
            usd, period = rates.usd("EUR", month), month
        yield country, code, _partner(partner), month, 0.0, 0.0, 0.0, *treatment(
            float(value or 0) * usd, regime, eligible, use, partner, lambda: duties.find("EU", product, month))
