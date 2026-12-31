"""Where to sell a product, who competes, at what price and duty.

Argentina, Colombia and Peru are added up from customs files that list shipments, valued before freight. The UK and the EU
come from national statistics, valued with freight and insurance, which say how goods were treated but not the duty paid.
Duty is what customs charged, as a share of the goods' value including freight and insurance (in Argentina, whose files do
not give that value, before freight). It already reflects trade agreements and exemptions.
Goods a country made itself and took back are left out, because they are not a market for anyone else.
"""
from . import store
from .countries import EU, HOME

# Product ideas: a market worth at least this much a month, where the home country has next to nothing...
MARKET_MIN, SHARE_HERE_MAX = 100_000, 0.05
# ...although it already sells the same product in other loaded countries.
PROVEN_MIN, PROVEN_SHARE = 20_000, 0.10
SUMS = ", ".join(f"SUM({c}) {c}" for c in ("usd", "net_kg", "priced_usd", "duty_usd", "dutied_usd", "vat_usd", "known_usd",
                                           "free_usd", "lower_usd", "missed_usd"))


def proof_needed(countries):
    """In how many other countries the product must already sell. With many loaded, one small market proves little."""
    return 3 if countries >= 10 else 1


def periods(db, statistics=store.STATISTICS):
    """{country: (first month, last month, months covered)} for the countries with values loaded."""
    found = {}
    for r in db.execute("SELECT dataset, MIN(first_month), MAX(last_month), COUNT(*) FROM sources GROUP BY dataset"):
        dataset, first, last, files = r
        # Peru's files cover one week each, the others a month.
        months = files * 7 / 30.44 if dataset == "PE" else files
        for country in statistics.get(dataset, (dataset,) if dataset in store.VALUED else ()):
            found[country] = (first, last, months)
    return found


def _share(part, whole):
    return part / whole if part is not None and whole else None


def _rates(row):
    """Shares and averages worked out from summed amounts."""
    return {"price": _share(row["priced_usd"], row["net_kg"]), "duty_rate": _share(row["duty_usd"], row["dutied_usd"]),
            "free": _share(row["free_usd"], row["known_usd"]), "missed": _share(row["missed_usd"], row["lower_usd"])}


def report(db, code, home=HOME):
    """One entry per country, the most room to grow first. Uses at most 6 digits: longer codes differ between countries."""
    code = store.clean_code(code)[:6]
    if len(code) < 4:
        raise store.CodeError("Use at least 4 digits for a market report")
    span, covered, markets = (code, code + ":"), periods(db), {}
    for r in db.execute(f"SELECT country, origin, {SUMS} FROM trade WHERE hs6 >= ? AND hs6 < ? AND origin != country "
                        "GROUP BY country, origin HAVING SUM(usd) > 0 ORDER BY SUM(usd) DESC", span):
        markets.setdefault(r["country"], []).append({**dict(r), **_rates(r)})
    named = dict(db.execute("""SELECT i.country, COUNT(DISTINCT i.id) FROM records r CROSS JOIN importers i ON i.id = r.importer_id
                               WHERE r.hs >= ? AND r.hs < ? GROUP BY i.country""", span).fetchall())
    found = []
    for country, origins in markets.items():
        months, usd = covered[country][2], sum(o["usd"] for o in origins)
        for place, origin in enumerate(origins, 1):
            origin.update(rank=place, share=_share(origin["usd"], usd) or 0, per_month=origin["usd"] / months)
        mine = next((o for o in origins if o["origin"] == home), None)
        taxed = [o for o in origins if o["vat_usd"] is not None]
        found.append({
            "country": country, "per_month": usd / months, "origins": origins, "home": mine, "buyers": named.get(country, 0),
            "room": (usd - (mine["usd"] if mine else 0)) / months,
            "vat_rate": _share(sum(o["vat_usd"] for o in taxed), sum(o["dutied_usd"] + o["duty_usd"] for o in taxed))})
    return {"code": code, "markets": sorted(found, key=lambda m: -m["room"])}


def companies(db, code, country, home=HOME):
    """(largest buyers, largest foreign suppliers) of a product, where the country's files name them and give values."""
    source = "FROM records r CROSS JOIN importers i ON i.id = r.importer_id WHERE r.hs >= ? AND r.hs < ? AND i.country = ?"
    span = (code, code + ":", country)
    if country not in store.VALUED:
        return [], []
    buyers = db.execute(f"""SELECT i.name, SUM(r.fob_usd) usd, SUM(CASE WHEN r.origin = ? THEN r.fob_usd ELSE 0 END) home_usd
                            {source} GROUP BY i.id ORDER BY usd DESC LIMIT 10""", (home, *span))
    suppliers = db.execute(f"""SELECT r.supplier name, SUM(r.fob_usd) usd, COUNT(DISTINCT i.id) buyers,
                                      GROUP_CONCAT(DISTINCT r.origin) origins {source} AND r.supplier IS NOT NULL
                               GROUP BY r.supplier ORDER BY usd DESC LIMIT 15""", span)
    return [dict(r) for r in buyers], [dict(r) for r in suppliers]


def ideas(db, country, home=HOME, limit=40):
    """Products this country buys a lot of, hardly any from home, that home already sells in other loaded countries."""
    covered, totals = periods(db), {}
    for r in db.execute(f"SELECT hs6, country, {SUMS}, SUM(CASE WHEN origin = ? THEN usd ELSE 0 END) home_usd "
                        "FROM trade WHERE origin != country GROUP BY hs6, country HAVING SUM(usd) > 0 AND (country = ? OR home_usd >= ? * SUM(usd))",
                        (home, country, PROVEN_SHARE)):
        months = covered[r["country"]][2]
        totals.setdefault(r["hs6"], {})[r["country"]] = {
            "country": r["country"], "per_month": r["usd"] / months, "home_per_month": r["home_usd"] / months,
            "share": _share(r["home_usd"], r["usd"]) or 0, **_rates(r)}
    found = []
    for code, places in totals.items():
        here = places.get(country)
        if not here or here["per_month"] < MARKET_MIN or here["share"] > SHARE_HERE_MAX:
            continue
        proven = sorted((p for c, p in places.items()
                         if c != country and p["home_per_month"] >= PROVEN_MIN and p["share"] >= PROVEN_SHARE),
                        key=lambda p: -p["home_per_month"])
        if len(proven) >= proof_needed(len(covered)):
            found.append({"code": code, **here, "proven": proven})
    found.sort(key=lambda r: -(r["per_month"] - r["home_per_month"]))
    return found[:limit]


def savings(db, home=HOME):
    """What home's goods lost by paying the full duty where a lower rate existed: {place: (total, [product, ...])}.

    A place is a country, or "EU" for all its members together. Amounts are monthly averages. The most extra duty comes first.
    """
    covered, places = periods(db, store.TAXED), {}
    for r in db.execute("""SELECT country, hs6, lower_usd, missed_usd, rated_usd, full_duty_usd, lower_duty_usd FROM trade
                           WHERE origin = ? AND lower_usd > 0""", (home,)):
        country, code, *amounts = r
        for place in (country, "EU") if country in EU else (country,):
            sums = places.setdefault(place, {}).setdefault(code, [0.0] * len(amounts))
            for n, amount in enumerate(amounts):
                sums[n] += (amount or 0) / covered[country][2]

    def summary(sums, code=None):
        lower, missed, rated, full, reduced = sums
        return {"code": code, "lower": lower, "missed": missed, "share": _share(missed, lower), "rated": _share(rated, missed),
                "full_rate": _share(full, rated), "lower_rate": _share(reduced, rated), "extra": full - reduced if rated else None}
    return {place: (summary([sum(column) for column in zip(*codes.values())]),
                    sorted((summary(sums, code) for code, sums in codes.items() if sums[1]),
                           key=lambda p: (-(p["extra"] or 0), -p["missed"])))
            for place, codes in places.items()}
