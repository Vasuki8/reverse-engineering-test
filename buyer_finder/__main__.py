"""Command line: python -m buyer_finder --help"""
import argparse
import io
import pathlib
import sys
import zipfile

from . import fetch, peru, store, uk, web

PARSERS = {"GB": (uk.parse, (".txt",)), "PE": (peru.parse, (".dbf",))}
MAX_BYTES = 1_000_000_000


def tables(path, suffixes):
    """Yield (name, bytes) for a plain file, or for each matching file inside a zip."""
    raw = path.read_bytes()
    if not zipfile.is_zipfile(io.BytesIO(raw)):
        yield path.name, raw
        return
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        for item in archive.infolist():
            if item.is_dir() or pathlib.PurePath(item.filename).suffix.lower() not in suffixes:
                continue
            if item.file_size > MAX_BYTES:
                raise ValueError(f"{item.filename} is too large to load")
            yield f"{path.name}/{item.filename}", archive.read(item)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="buyer_finder", description=__doc__)
    ap.add_argument("--db", default="data/buyers.sqlite")
    sub = ap.add_subparsers(dest="command", required=True)
    p = sub.add_parser("fetch", help="download official files you do not have yet")
    p.add_argument("country", choices=sorted(PARSERS))
    p.add_argument("--folder", type=pathlib.Path, default=pathlib.Path("data/files"))
    p = sub.add_parser("load", help="load downloaded government files")
    p.add_argument("country", choices=sorted(PARSERS))
    p.add_argument("files", nargs="+", type=pathlib.Path)
    p = sub.add_parser("search", help="list importers of a product code")
    p.add_argument("code")
    p.add_argument("--country", choices=sorted(store.COUNTRIES))
    p.add_argument("--origin", help="two-letter country of origin, for example IN (Peru only)")
    p.add_argument("--limit", type=int, default=20)
    sub.add_parser("coverage", help="show what is loaded")
    p = sub.add_parser("serve", help="open the search page on this computer")
    p.add_argument("--port", type=int, default=8000)
    args = ap.parse_args(argv)
    if args.command == "fetch":
        try:
            for name, status in fetch.fetch(args.country, args.folder):
                print(f"{name}: {status}", flush=True)
        except (ValueError, OSError) as error:
            print(f"error: {error}", file=sys.stderr)
            return 1
        return 0
    pathlib.Path(args.db).parent.mkdir(parents=True, exist_ok=True)
    if args.command == "serve":
        return web.serve(args.db, args.port)
    db = store.connect(args.db)
    try:
        if args.command == "load":
            parse, suffixes = PARSERS[args.country]
            for path in args.files:
                found = False
                for name, raw in tables(path, suffixes):
                    found = True
                    print("{file}: {status}, {records} records, {skipped} rows skipped".format(
                        **store.load(db, args.country, name, raw, parse(raw))))
                if not found:
                    raise ValueError(f"{path.name}: no {args.country} table inside")
        elif args.command == "coverage":
            for row in store.coverage(db):
                print("{country}: {importers} importers, {records} records, {first_month} to {last_month}".format(**row))
        else:
            result = store.search(db, args.code, args.country, args.origin, args.limit)
            print(f"{result['total']} importers of {result['code']}")
            for r in result["rows"]:
                extra = f" | from {', '.join(r['origins'])} | {r['goods'] or ''}" if r["origins"] else ""
                print(f"{r['country']} | {r['name']} | {r['months']} of {r['months_loaded']} months, last {r['last_month']}{extra}")
    except (ValueError, OSError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
