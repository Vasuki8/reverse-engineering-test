"""Where to sell a product, who competes, at what price and duty. All of it comes from the loaded customs files.

Duty is what customs charged, as a share of the goods' value including freight and insurance (in Argentina,
whose files do not give that value, before freight). It already reflects trade agreements and exemptions, so the
same product can show different rates for different origins.
"""
from . import store

HOME = "IN"
# Product ideas: a market worth at least this much a month, where the home country has next to nothing...
MARKET_MIN, SHARE_HERE_MAX = 100_000, 0.05
# ...although it already sells the same product in another loaded country.
PROVEN_MIN, PROVEN_SHARE = 20_000, 0.10


def months_covered(db):
    """Months of trade loaded for each country. Peru's files cover one week each, the others a month."""
    return {r["country"]: r["files"] * 7 / 30.44 if r["country"] == "PE" else r["files"]
            for r in db.execute("SELECT country, COUNT(*) files FROM sources GROUP BY country")}


def periods(db):
    """First and last month loaded for each country that publishes values, as (country, YYYYMM, YYYYMM)."""
    return [tuple(r) for r in db.execute("""SELECT country, MIN(first_month), MAX(last_month) FROM sources
                                            WHERE country != 'GB' GROUP BY country""")]


def _share(part, whole):
    return part / whole if part is not None and whole else None


def report(db, code, home=HOME):
    """One entry per country that publishes values, the most room to grow first."""
    code = store.clean_code(code)
    if len(code) < 4:
        raise store.CodeError("Use at least 4 digits for a market report")
    months, span = months_covered(db), (code, code + ":")
    # CROSS JOIN makes SQLite read the product's records first, instead of once per importer.
    source = "FROM records r CROSS JOIN importers i ON i.id = r.importer_id WHERE r.hs >= ? AND r.hs < ? AND r.fob_usd IS NOT NULL"
    markets = {}
    for r in db.execute(f"""
            SELECT i.country, r.origin, SUM(r.fob_usd) usd, SUM(CASE WHEN r.net_kg > 0 THEN r.net_kg END) kg,
                   SUM(CASE WHEN r.net_kg > 0 THEN r.fob_usd END) priced, SUM(r.duty_usd) duty, SUM(r.vat_usd) vat,
                   SUM(CASE WHEN r.duty_usd IS NOT NULL THEN COALESCE(r.cif_usd, r.fob_usd) END) dutied
            {source} GROUP BY i.country, r.origin ORDER BY usd DESC""", span):
        market = markets.setdefault(r["country"], {"country": r["country"], "usd": 0, "origins": [], "vat": 0, "vat_base": 0})
        market["usd"] += r["usd"]
        market["vat"] += r["vat"] or 0
        market["vat_base"] += (r["dutied"] or 0) + (r["duty"] or 0)
        market["origins"].append({**dict(r), "price": _share(r["priced"], r["kg"]), "duty_rate": _share(r["duty"], r["dutied"])})
    for country, buyers in db.execute(f"SELECT i.country, COUNT(DISTINCT i.id) {source} GROUP BY i.country", span):
        market, covered = markets[country], months[country]
        for place, origin in enumerate(market["origins"], 1):
            origin.update(rank=place, share=_share(origin["usd"], market["usd"]) or 0, per_month=origin["usd"] / covered)
        mine = next((o for o in market["origins"] if o["origin"] == home), None)
        others = [o for o in market["origins"] if o is not mine]
        market.update(
            buyers=buyers, per_month=market["usd"] / covered, home=mine, vat_rate=_share(market["vat"], market["vat_base"]),
            room=sum(o["usd"] for o in others) / covered,
            others_price=_share(sum(o["priced"] or 0 for o in others), sum(o["kg"] or 0 for o in others)),
            others_duty=_share(sum(o["duty"] or 0 for o in others), sum(o["dutied"] or 0 for o in others)),
            top_buyers=[dict(r) for r in db.execute(
                f"""SELECT i.name, SUM(r.fob_usd) usd, SUM(CASE WHEN r.origin = ? THEN r.fob_usd ELSE 0 END) home_usd
                    {source} AND i.country = ? GROUP BY i.id ORDER BY usd DESC LIMIT 10""", (home, *span, country))],
            suppliers=[dict(r) for r in db.execute(
                f"""SELECT r.supplier name, SUM(r.fob_usd) usd, COUNT(DISTINCT i.id) buyers, GROUP_CONCAT(DISTINCT r.origin) origins
                    {source} AND i.country = ? AND r.supplier IS NOT NULL
                    GROUP BY r.supplier ORDER BY usd DESC LIMIT 15""", (*span, country))])
    return {"code": code, "markets": sorted(markets.values(), key=lambda m: -m["room"])}


def ideas(db, country, home=HOME, limit=40):
    """Products this country buys a lot of, hardly any from home, that home already sells in another loaded country."""
    months, totals = months_covered(db), {}
    for r in db.execute("""SELECT country, hs6, SUM(fob_usd) usd, SUM(CASE WHEN origin = ? THEN fob_usd ELSE 0 END) home_usd,
                           SUM(CASE WHEN origin = ? THEN duty_usd END) home_duty, SUM(CASE WHEN origin = ? THEN dutied_usd END) home_dutied,
                           MAX(CASE WHEN fob_usd >= 10000 THEN duty_usd / dutied_usd END) top_duty FROM flows GROUP BY country, hs6""", (home, home, home)):
        covered = months[r["country"]]
        totals.setdefault(r["hs6"], {})[r["country"]] = {
            "country": r["country"], "per_month": r["usd"] / covered, "home_per_month": r["home_usd"] / covered,
            "share": _share(r["home_usd"], r["usd"]) or 0, "home_duty": _share(r["home_duty"], r["home_dutied"]), "top_duty": r["top_duty"]}
    found = []
    for code, places in totals.items():
        here = places.get(country)
        if not here or here["per_month"] < MARKET_MIN or here["share"] > SHARE_HERE_MAX:
            continue
        proven = [p for c, p in places.items()
                  if c != country and p["home_per_month"] >= PROVEN_MIN and p["share"] >= PROVEN_SHARE]
        if proven:
            found.append({"code": code, **here, "proven": max(proven, key=lambda p: p["home_per_month"])})
    found.sort(key=lambda r: -(r["per_month"] - r["home_per_month"]))
    return found[:limit]
