"""Command line: python -m buyer_finder --help"""
import argparse
import functools
import hashlib
import pathlib
import re
import sys
import zipfile

from . import (argentina, colombia, duties, eu_statistics, exchange, fetch, market, peru, sevenzip, store, uk,
               uk_statistics, web)

# Dataset: (parser, the table's name inside the zip, largest size accepted when unzipped)
PARSERS = {
    "AR": (argentina.parse, r"impo_\d{6}\.lst", 20_000_000_000),
    "CO": (colombia.parse, r"\d\d_Importaciones_\d{4}_\w+\.xlsx", 1_000_000_000),
    "EU-STATS": (eu_statistics.parse, r"full_\d{6}\.dat", 2_000_000_000),
    "EU-TARIFF": (eu_statistics.parse_tariff, r"tariff_\d{6}\.dat", 2_000_000_000),
    "GB": (uk.parse, r".*\.txt", 1_000_000_000),
    "GB-STATS": (uk_statistics.parse, r"BDSPref\d{4}\.csv", 1_000_000_000),
    "PE": (peru.parse, r".*\.dbf", 1_000_000_000),
}


def tables(path, pattern, max_bytes):
    """Yield (name, digest, open file) for a plain file, or for each matching file inside a zip or 7z file."""
    with path.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
        if sevenzip.is_7z(file):
            name, size, table = sevenzip.open_single(file)
            if re.fullmatch(pattern, name):
                if size > max_bytes:
                    raise ValueError(f"{name} is too large to load")
                yield f"{path.name}/{name}", digest, table
            return
        if not zipfile.is_zipfile(file) or re.fullmatch(pattern, path.name, re.IGNORECASE):
            file.seek(0)
            yield path.name, digest, file
            return
        with zipfile.ZipFile(file) as archive:
            for item in archive.infolist():
                if item.is_dir() or not re.fullmatch(pattern, pathlib.PurePath(item.filename).name, re.IGNORECASE):
                    continue
                if item.file_size > max_bytes:
                    raise ValueError(f"{item.filename} is too large to load")
                with archive.open(item) as table:
                    yield f"{path.name}/{item.filename}", f"{digest}/{item.filename}", table


def main(argv=None):
    ap = argparse.ArgumentParser(prog="buyer_finder", description=__doc__)
    ap.add_argument("--db", default="data/buyers.sqlite")
    sub = ap.add_subparsers(dest="command", required=True)
    p = sub.add_parser("fetch", help="download official files you do not have yet")
    p.add_argument("country", choices=sorted(PARSERS))
    p.add_argument("--folder", type=pathlib.Path, default=pathlib.Path("data/files"))
    p.add_argument("--latest", type=int, help="how many of the newest files to take (the default depends on the source)")
    p = sub.add_parser("load", help="load downloaded government files")
    p.add_argument("country", choices=sorted(PARSERS))
    p.add_argument("files", nargs="+", type=pathlib.Path)
    p.add_argument("--since", default="", metavar="YYYYMM", help="leave out earlier months (statistics only)")
    p = sub.add_parser("search", help="list importers of a product code")
    p.add_argument("code")
    p.add_argument("--country", choices=sorted(store.COUNTRIES))
    p.add_argument("--origin", help="two-letter country of origin, for example IN (not for the UK)")
    p.add_argument("--limit", type=int, default=20)
    sub.add_parser("coverage", help="show what is loaded")
    p = sub.add_parser("serve", help="open the search page on this computer")
    p.add_argument("--port", type=int, default=8000)
    args = ap.parse_args(argv)
    if args.command == "fetch":
        try:
            for name, status in fetch.fetch(args.country, args.folder, args.latest):
                print(f"{name}: {status}", flush=True)
        except (ValueError, OSError) as error:
            print(f"error: {error}", file=sys.stderr)
            return 1
        return 0
    pathlib.Path(args.db).parent.mkdir(parents=True, exist_ok=True)
    db = None
    try:
        if args.command == "serve":
            return web.serve(args.db, args.port)
        db = store.connect(args.db)
        if args.command == "load":
            parse, pattern, max_bytes = PARSERS[args.country]
            for path in args.files:
                save, found = store.load, False
                if args.country in store.STATISTICS:
                    save = functools.partial(store.load_statistics, since=args.since)
                    read = functools.partial(parse, rates=exchange.read(path.parent), duties=duties.Duties(path.parent))
                else:
                    read = parse
                for name, digest, table in tables(path, pattern, max_bytes):
                    found = True
                    print("{file}: {status}, {records} records, {skipped} rows skipped".format(
                        **save(db, args.country, name, digest, read(table))), flush=True)
                if not found:
                    raise ValueError(f"{path.name}: no {args.country} table inside")
        elif args.command == "coverage":
            for row in store.coverage(db):
                print("{country}: {importers} importers, {records} records, {first_month} to {last_month}".format(**row))
            for country, (first, last, _) in sorted(market.periods(db).items()):
                print(f"{country}: import values, {first} to {last}")
        else:
            result = store.search(db, args.code, args.country, args.origin, args.limit)
            print(f"{result['total']} importers of {result['code']}")
            for r in result["rows"]:
                extra = f" | from {', '.join(r['origins'])}" if r["origins"] else ""
                extra += f" | suppliers: {'; '.join(r['suppliers'])}" if r["suppliers"] else ""
                extra += f" | {r['goods']}" if r["goods"] else ""
                print(f"{r['country']} | {r['name']} | {r['months']} of {r['months_loaded']} months, last {r['last_month']}{extra}")
    except (ValueError, OSError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    finally:
        if db:
            db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
