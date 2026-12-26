"""SQLite storage and search."""
import re
import sqlite3
from datetime import datetime, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS sources(
  id INTEGER PRIMARY KEY, country TEXT NOT NULL, filename TEXT NOT NULL,
  sha256 TEXT NOT NULL UNIQUE, loaded_at TEXT NOT NULL, first_month TEXT, last_month TEXT,
  records INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS importers(
  id INTEGER PRIMARY KEY, country TEXT NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL,
  tax_id TEXT, address TEXT, postcode TEXT, UNIQUE(country, key));
-- One row per importer, code and month in the UK; per customs line elsewhere.
-- The key starts with hs, so a search reads one contiguous part of the table.
CREATE TABLE IF NOT EXISTS records(
  hs TEXT NOT NULL, importer_id INTEGER NOT NULL REFERENCES importers(id), month TEXT NOT NULL,
  line TEXT NOT NULL, origin TEXT, goods TEXT, fob_usd REAL, net_kg REAL, supplier TEXT,
  cif_usd REAL, duty_usd REAL, vat_usd REAL,
  PRIMARY KEY(hs, importer_id, month, line)) WITHOUT ROWID;
-- Totals by 6-digit code and origin, rebuilt after each load. Only for countries that publish values.
CREATE TABLE IF NOT EXISTS flows(
  country TEXT NOT NULL, hs6 TEXT NOT NULL, origin TEXT NOT NULL, fob_usd REAL, net_kg REAL, priced_usd REAL,
  duty_usd REAL, dutied_usd REAL, PRIMARY KEY(country, hs6, origin)) WITHOUT ROWID;
"""
COUNTRIES = {"AR": "Argentina", "CO": "Colombia", "PE": "Peru", "GB": "United Kingdom"}


class CodeError(ValueError):
    """The product code or origin is not usable."""


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    present = {r["name"] for r in db.execute("PRAGMA table_info(records)")}
    for column, kind in (("supplier", "TEXT"), ("cif_usd", "REAL"), ("duty_usd", "REAL"), ("vat_usd", "REAL")):
        if column not in present:
            db.execute(f"ALTER TABLE records ADD COLUMN {column} {kind}")  # database made by an earlier version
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
    if db.execute("SELECT 1 FROM sources WHERE sha256=?", (digest,)).fetchone():
        return {"file": filename, "status": "already loaded", "records": 0, "skipped": 0}
    if db.execute("SELECT 1 FROM sources WHERE country=? AND filename=?", (country, filename)).fetchone():
        raise ValueError(f"{filename}: an earlier version of this file is loaded. Start a new database to use the revised one")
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
        db.execute("INSERT INTO sources(country,filename,sha256,loaded_at,first_month,last_month,records,skipped) "
                   "VALUES(?,?,?,?,?,?,?,?)",
                   (country, filename, digest, datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    min(months), max(months), records, skipped))
        db.execute("DELETE FROM flows WHERE country=?", (country,))
        db.execute("""INSERT INTO flows SELECT i.country, substr(r.hs, 1, 6), COALESCE(r.origin, ''), SUM(r.fob_usd),
                      SUM(CASE WHEN r.net_kg > 0 THEN r.net_kg END), SUM(CASE WHEN r.net_kg > 0 THEN r.fob_usd END),
                      SUM(r.duty_usd), SUM(CASE WHEN r.duty_usd IS NOT NULL THEN COALESCE(r.cif_usd, r.fob_usd) END)
                      FROM records r CROSS JOIN importers i ON i.id = r.importer_id
                      WHERE i.country = ? AND r.fob_usd IS NOT NULL GROUP BY 1, 2, 3""", (country,))
    return {"file": filename, "status": "loaded", "records": records, "skipped": skipped}


def loaded_months(db):
    """How many months of files are loaded for each country."""
    months = {}
    for country, first, last in db.execute("SELECT country, first_month, last_month FROM sources"):
        first, last = (int(m[:4]) * 12 + int(m[4:]) for m in (first, last))
        months.setdefault(country, set()).update(range(first, last + 1))
    return {country: len(found) for country, found in months.items()}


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
    """What is loaded, from the load log, so it stays fast on a large database."""
    counts = dict(db.execute("SELECT country, COUNT(*) FROM importers GROUP BY country").fetchall())
    return [{**dict(r), "importers": counts.get(r["country"], 0)} for r in db.execute(
        """SELECT country, COUNT(*) files, SUM(records) records, MIN(first_month) first_month,
                  MAX(last_month) last_month FROM sources GROUP BY country ORDER BY country""")]
