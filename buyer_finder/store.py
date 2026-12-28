"""SQLite storage and search."""
import re
import sqlite3
from datetime import datetime, timezone

from .countries import EU

SCHEMA = """
CREATE TABLE sources(
  id INTEGER PRIMARY KEY, dataset TEXT NOT NULL, filename TEXT NOT NULL,
  sha256 TEXT NOT NULL UNIQUE, loaded_at TEXT NOT NULL, first_month TEXT, last_month TEXT,
  records INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0);
CREATE TABLE importers(
  id INTEGER PRIMARY KEY, country TEXT NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL,
  tax_id TEXT, address TEXT, postcode TEXT, UNIQUE(country, key));
-- One row per importer, code and month in the UK; per customs line elsewhere.
-- The key starts with hs, so a search reads one contiguous part of the table.
CREATE TABLE records(
  hs TEXT NOT NULL, importer_id INTEGER NOT NULL REFERENCES importers(id), month TEXT NOT NULL,
  line TEXT NOT NULL, origin TEXT, goods TEXT, fob_usd REAL, net_kg REAL, supplier TEXT,
  cif_usd REAL, duty_usd REAL, vat_usd REAL,
  PRIMARY KEY(hs, importer_id, month, line)) WITHOUT ROWID;
-- Totals by 6-digit code and origin: added up from records for AR, CO and PE, from national statistics elsewhere.
-- known_usd: goods whose tariff treatment is known. free_usd: of those, goods that entered duty-free.
-- lower_usd: goods for which a lower rate than the full one was available. missed_usd: of those, goods that paid the full rate.
-- For India only: rated_usd is the part of missed_usd with known duty rates, full_duty_usd the duty on it at the full rate,
-- lower_duty_usd the duty at the lower rate.
CREATE TABLE trade(
  hs6 TEXT NOT NULL, country TEXT NOT NULL, origin TEXT NOT NULL, usd REAL NOT NULL, net_kg REAL, priced_usd REAL,
  duty_usd REAL, dutied_usd REAL, vat_usd REAL, known_usd REAL, free_usd REAL, lower_usd REAL, missed_usd REAL,
  rated_usd REAL, full_duty_usd REAL, lower_duty_usd REAL,
  PRIMARY KEY(hs6, country, origin)) WITHOUT ROWID;
"""
VERSION = 3  # raise this when SCHEMA changes
# Countries whose files name importers. All but the UK also give each shipment's value.
COUNTRIES = {"AR": "Argentina", "CO": "Colombia", "PE": "Peru", "GB": "United Kingdom"}
VALUED = ("AR", "CO", "PE")
# National statistics: totals without company names. Each file covers one month.
# EU-TARIFF only adds how the goods in EU-STATS were taxed.
STATISTICS = {"EU-STATS": EU, "EU-TARIFF": (), "GB-STATS": ("GB",)}
TAXED = {"EU-TARIFF": EU, "GB-STATS": ("GB",)}  # the statistics that say whether goods paid the full duty


class CodeError(ValueError):
    """The product code or origin is not usable."""


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version != VERSION:
        if db.execute("SELECT 1 FROM sqlite_master").fetchone():
            db.close()
            raise ValueError(f"{path} was made by another version of this program. Load the downloaded files into a new database")
        db.executescript(f"BEGIN; {SCHEMA} PRAGMA user_version = {VERSION}; COMMIT;")
    return db


def clean_code(text):
    """'0901.21' -> '090121'. Raises CodeError when it is not a usable HS code."""
    code = re.sub(r"[\s.]", "", text or "")
    if not re.fullmatch(r"[0-9]{2,10}", code) or len(code) % 2:
        raise CodeError("Enter a product code of 2, 4, 6, 8 or 10 digits, for example 0901 or 090121.")
    return code


def clean_origin(text):
    origin = (text or "").strip().upper()
    if origin and not re.fullmatch(r"[A-Z]{2}", origin):
        raise CodeError("Enter the origin as a two-letter country code, for example IN for India.")
    return origin


def name_key(name):
    return re.sub(r"[\W_]+", " ", name.upper()).strip()


def load(db, country, filename, digest, rows):
    """Store parsed rows. A row is a dict, or None for a line the parser left out.

    Loading the same file twice does nothing, and a record that appears in two
    overlapping files is stored once. All or nothing: an error undoes the file.
    """
    if _already_loaded(db, country, filename, digest):
        return {"file": filename, "status": "already loaded", "records": 0, "skipped": 0}
    ids = {r["key"]: r["id"] for r in db.execute("SELECT key,id FROM importers WHERE country=?", (country,))}
    db.execute("PRAGMA cache_size = -200000")  # 200 MB while loading
    records = skipped = 0
    months, batch = set(), []

    def flush():
        before = db.total_changes
        batch.sort(key=lambda r: r[:4])  # key order keeps inserts into a large table fast
        db.executemany("INSERT OR IGNORE INTO records(hs,importer_id,month,line,origin,goods,fob_usd,net_kg,supplier,"
                       "cif_usd,duty_usd,vat_usd) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", batch)
        batch.clear()
        return db.total_changes - before

    with db:
        for row in rows:
            if row is None:
                skipped += 1
                continue
            importer = ids.get(row["key"])
            if importer is None:
                importer = ids[row["key"]] = db.execute(
                    "INSERT INTO importers(country,key,name,tax_id,address,postcode) VALUES(?,?,?,?,?,?)",
                    (country, row["key"], row["name"], row.get("tax_id"), row.get("address"),
                     row.get("postcode"))).lastrowid
            months.add(row["month"])
            batch.append((row["hs"], importer, row["month"], row.get("line", ""), row.get("origin"),
                          row.get("goods"), row.get("fob_usd"), row.get("net_kg"), row.get("supplier"),
                          row.get("cif_usd"), row.get("duty_usd"), row.get("vat_usd")))
            if len(batch) >= 50000:
                records += flush()
        records += flush()
        if not months:
            raise ValueError(f"{filename}: no usable records, so the format may have changed")
        _log(db, country, filename, digest, months, records, skipped)
        if country in VALUED:
            db.execute("DELETE FROM trade WHERE country=?", (country,))
            # CROSS JOIN makes SQLite read the records once, in order, instead of once per importer.
            db.execute("""INSERT INTO trade(hs6, country, origin, usd, net_kg, priced_usd, duty_usd, dutied_usd, vat_usd,
                                            known_usd, free_usd)
                          SELECT substr(r.hs, 1, 6), i.country, COALESCE(r.origin, ''), SUM(r.fob_usd),
                          SUM(CASE WHEN r.net_kg > 0 THEN r.net_kg END), SUM(CASE WHEN r.net_kg > 0 THEN r.fob_usd END),
                          SUM(r.duty_usd), SUM(CASE WHEN r.duty_usd IS NOT NULL THEN COALESCE(r.cif_usd, r.fob_usd) END),
                          SUM(r.vat_usd), SUM(CASE WHEN r.duty_usd IS NOT NULL THEN r.fob_usd END),
                          SUM(CASE WHEN r.duty_usd < 0.01 THEN r.fob_usd WHEN r.duty_usd IS NOT NULL THEN 0 END)
                          FROM records r CROSS JOIN importers i ON i.id = r.importer_id
                          WHERE i.country = ? AND r.fob_usd IS NOT NULL GROUP BY 1, 2, 3""", (country,))
    return {"file": filename, "status": "loaded", "records": records, "skipped": skipped}


def load_statistics(db, dataset, filename, digest, rows, since=""):
    """Add one month of national statistics to the totals. See uk_statistics.parse for what a row holds.

    A month that is already loaded is skipped, because yearly files repeat the monthly ones.
    """
    def result(status, records=0, skipped=0):
        return {"file": filename, "status": status, "records": records, "skipped": skipped}

    def flush():
        db.executemany(
            f"""INSERT INTO trade(hs6, country, origin, {", ".join(columns)}) VALUES({",".join("?" * (3 + len(columns)))})
                ON CONFLICT DO UPDATE SET {", ".join(f"{c} = COALESCE({c}, 0) + excluded.{c}" for c in columns)}""",
            ((*key, *totals[key]) for key in sorted(totals)))
        totals.clear()

    if _already_loaded(db, dataset, filename, digest):
        return result("already loaded")
    columns = ("usd", "net_kg", "priced_usd", "known_usd", "free_usd", "lower_usd", "missed_usd",
               "rated_usd", "full_duty_usd", "lower_duty_usd")
    totals, loading, records, skipped = {}, None, 0, 0
    db.execute("PRAGMA cache_size = -200000")  # 200 MB while loading
    with db:
        for row in rows:
            if row is None:
                skipped += 1
                continue
            country, code, origin, month, *amounts = row
            if month != loading:
                if loading:
                    raise ValueError(f"{filename}: holds more than one month, so the format may have changed")
                loading = month
                if month < since:
                    return result(f"left out, before {since}")
                if db.execute("SELECT 1 FROM sources WHERE dataset=? AND first_month=?", (dataset, month)).fetchone():
                    return result("month already loaded")
            records += 1
            total = totals.setdefault((code, country, origin), amounts)
            if total is not amounts:
                for n, amount in enumerate(amounts):
                    total[n] += amount
            elif len(totals) > 300_000:
                flush()
        if not loading:
            raise ValueError(f"{filename}: no usable records, so the format may have changed")
        flush()
        _log(db, dataset, filename, digest, [loading], records, skipped)
    return result("loaded", records, skipped)


def _already_loaded(db, dataset, filename, digest):
    if db.execute("SELECT 1 FROM sources WHERE sha256=?", (digest,)).fetchone():
        return True
    if db.execute("SELECT 1 FROM sources WHERE dataset=? AND filename=?", (dataset, filename)).fetchone():
        raise ValueError(f"{filename}: an earlier version of this file is loaded. Start a new database to use the revised one")
    return False


def _log(db, dataset, filename, digest, months, records, skipped):
    db.execute("INSERT INTO sources(dataset,filename,sha256,loaded_at,first_month,last_month,records,skipped) "
               "VALUES(?,?,?,?,?,?,?,?)",
               (dataset, filename, digest, datetime.now(timezone.utc).isoformat(timespec="seconds"),
                min(months), max(months), records, skipped))


def loaded_months(db):
    """How many months of files are loaded for each dataset."""
    months = {}
    for dataset, first, last in db.execute("SELECT dataset, first_month, last_month FROM sources"):
        first, last = (int(m[:4]) * 12 + int(m[4:]) for m in (first, last))
        months.setdefault(dataset, set()).update(range(first, last + 1))
    return {dataset: len(found) for dataset, found in months.items()}


def search(db, code, country=None, origin=None, limit=50, offset=0):
    """Importers of a product code, steadiest buyers first. limit=None returns all.

    Steadiness is the share of loaded months in which the company imported the product,
    because the countries have different amounts of history.
    """
    code, origin = clean_code(code), clean_origin(origin)
    # A range, not LIKE, so the primary key is used. ':' is the character after '9'.
    where, args = "r.hs >= ? AND r.hs < ?", [code, code + ":"]
    if country:
        where += " AND i.country = ?"
        args.append(country)
    if origin:
        where += " AND r.origin = ?"
        args.append(origin)
    source = f"FROM records r JOIN importers i ON i.id = r.importer_id WHERE {where}"
    everyone = [dict(r) for r in db.execute(
        f"""SELECT i.id, i.country, i.name, i.tax_id, i.address, i.postcode, COUNT(DISTINCT r.month) months,
                   COUNT(*) records, MAX(r.month) last_month, SUM(r.fob_usd) fob_usd, SUM(r.net_kg) net_kg
            {source} GROUP BY i.id""", args)]
    loaded = loaded_months(db)
    for row in everyone:
        row["months_loaded"] = loaded[row["country"]]
    everyone.sort(key=lambda r: (-r["months"] / r["months_loaded"], r["country"] == "GB" and not r["address"],
                                 -r["records"], -int(r["last_month"]), r["name"], r["id"]))
    rows = everyone if limit is None else everyone[offset:offset + limit]
    shown = {r["id"]: r for r in rows}
    for row in rows:
        row.update(origins=[], suppliers=[], goods=None)
    for column, field in (("origin", "origins"), ("supplier", "suppliers"), ("goods", "goods")):
        for importer, value in db.execute(
                f"""SELECT r.importer_id, r.{column} {source} AND r.{column} IS NOT NULL
                    GROUP BY r.importer_id, r.{column} ORDER BY COUNT(*) DESC, r.{column}""", args):
            row = shown.get(importer)
            if row is None:
                continue
            if field != "goods":
                if len(row[field]) < 3:
                    row[field].append(value)
            elif row["goods"] is None:
                row["goods"] = value
    return {"code": code, "origin": origin, "total": len(everyone), "rows": rows}


def coverage(db):
    """Which countries' importer lists are loaded, from the load log, so it stays fast on a large database."""
    counts = dict(db.execute("SELECT country, COUNT(*) FROM importers GROUP BY country").fetchall())
    return [{**dict(r), "importers": counts[r["country"]]} for r in db.execute(
        """SELECT dataset country, COUNT(*) files, SUM(records) records, MIN(first_month) first_month,
                  MAX(last_month) last_month FROM sources GROUP BY dataset ORDER BY dataset""") if r["country"] in COUNTRIES]
