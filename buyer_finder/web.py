"""The pages, served on this computer only. This file holds the list of buyers."""
import csv
import io
from contextlib import closing
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

from . import layout, store
from .countries import NAMES
from .market_pages import ideas_page, market_page, savings_page

PAGE_SIZE = 50


def table(result, offset):
    body = []
    for r in result["rows"]:
        detail = ", ".join(x for x in (r["address"], r["postcode"], r["tax_id"] and f"Tax ID {r['tax_id']}") if x)
        if r["country"] == "GB" and not detail:
            detail = "No UK address on file, so it may be based abroad"
        value = f"{r['fob_usd']:,.0f}" if r["fob_usd"] is not None else ""
        body.append((f"{escape(r['name'])}<span>{escape(detail)}</span>", store.COUNTRIES[r["country"]],
                     f"{r['months']} of {r['months_loaded']}", layout.month(r["last_month"]), value, escape(", ".join(r["origins"])),
                     escape("; ".join(r["suppliers"])), escape(r["goods"] or "")))
    return layout.table("buyers", f"Importers of {result['code']}: {offset + 1:,} to "
                        f"{offset + len(result['rows']):,} of {result['total']:,}", body)


def page(db, code, country, origin, offset):
    """Return (HTTP status, HTML)."""
    status, error, output = 200, "", ""
    if code:
        try:
            result = store.search(db, code, country, origin, PAGE_SIZE, offset)
        except store.CodeError as problem:
            status, error = 400, str(problem)
        else:
            query = {"code": result["code"], "country": country, "origin": result["origin"]}
            if result["rows"]:
                links = []
                if offset:
                    links.append(f'<a href="/buyers?{escape(urlencode({**query, "offset": max(0, offset - PAGE_SIZE)}))}">Previous</a>')
                if offset + PAGE_SIZE < result["total"]:
                    links.append(f'<a href="/buyers?{escape(urlencode({**query, "offset": offset + PAGE_SIZE}))}">Next</a>')
                links.append(f'<a href="/export.csv?{escape(urlencode(query))}">Download all as CSV</a>')
                output = table(result, offset) + f'<nav aria-label="Results">{"".join(links)}</nav>'
            else:
                output = ("<p>No importers found for this code in the loaded files. Try the first 4 or 6 digits: "
                          "longer codes differ between countries.</p>")
    loaded = store.coverage(db)
    facts = " ".join(
        f"{store.COUNTRIES[c['country']]}: {c['importers']:,} importers, {layout.month(c['first_month'])} to "
        f"{layout.month(c['last_month'])}." for c in loaded) or "Nothing is loaded yet. Load a file first: see the README."
    options = "".join(f'<option value="{k}"{" selected" if k == country else ""}>{v}</option>'
                      for k, v in store.COUNTRIES.items())
    invalid = ' aria-invalid="true" autofocus' if error else ""
    return status, layout.frame("/buyers", "Who buys", f"""<p>Find companies that import a product, from official government files.</p>
<search><form action="/buyers" method="get"><div class="group"><label for="code">Product (HS) code, required</label>
<input id="code" name="code" inputmode="numeric" required autocomplete="off" autocorrect="off" spellcheck="false"
 enterkeyhint="search" aria-describedby="hint{' problem' if error else ''}" value="{escape(code)}"{invalid}></div>
<div class="group"><label for="country">Country</label><select id="country" name="country">
<option value="">All countries</option>{options}</select></div>
<div class="group"><label for="origin">Made in (not UK)</label><input id="origin" name="origin" maxlength="2"
 size="4" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"
 aria-describedby="origin-hint" value="{escape(origin)}"></div><button type="submit">Find importers</button></form></search>
<p id="hint" class="muted">2 to 10 digits. The first 6 mean the same product in every country.
<span id="origin-hint">Made in: a two-letter code such as IN, optional.</span></p>
{f'<p id="problem" class="error" role="alert">{escape(error)}</p>' if error else ''}{output}
<p class="muted">{escape(facts)}</p><p class="muted">Only Colombia's files name the foreign supplier. Argentina gives no goods
description or address. The UK gives no value or origin. Lists cover organisations, but the UK does not mark which
importers are private individuals. Contains public sector information licensed under the Open Government Licence v3.0.
Other sources: ARCA (Argentina), DIAN (Colombia), SUNAT (Peru).</p>""")


def safe_cell(value):
    """Stop spreadsheets from running a cell that starts like a formula."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def export(db, code, country, origin):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["importer", "country", "tax_id", "address", "postcode", "months_active", "months_loaded", "last_month",
                     "declared_value_usd", "net_kg", "top_origins", "top_suppliers", "example_goods"])
    for r in store.search(db, code, country, origin, limit=None)["rows"]:
        writer.writerow([safe_cell(v) for v in (
            r["name"], r["country"], r["tax_id"], r["address"], r["postcode"], r["months"], r["months_loaded"], layout.month(r["last_month"]),
            r["fob_usd"], r["net_kg"], "; ".join(r["origins"]), "; ".join(r["suppliers"]), r["goods"])])
    return "\ufeff" + out.getvalue()


def handler(db_path):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlsplit(self.path)
            query = {k: v[0].strip() for k, v in parse_qs(url.query).items()}
            code, country = query.get("code", "")[:40], query.get("country", "")
            country = country if country in store.COUNTRIES else ""
            origin = query.get("origin", "")[:10]
            offset = int(query["offset"]) if query.get("offset", "").isdecimal() and len(query["offset"]) < 9 else 0
            if url.path == "/style.css":
                return self.reply(200, "text/css", layout.CSS)
            with closing(store.connect(db_path)) as db:
                place = query.get("country", "") if query.get("country") in NAMES else ""  # any country, not only those naming importers
                pages = {"/": lambda: market_page(db, query.get("q", "")[:80], place, "all" in query), "/ideas": lambda: ideas_page(db, place),
                         "/savings": lambda: savings_page(db, query.get("country", ""), "all" in query),
                         "/buyers": lambda: page(db, code, country, origin, offset)}
                if url.path in pages:
                    status, html = pages[url.path]()
                    return self.reply(status, "text/html", html)
                if url.path == "/export.csv":
                    try:
                        body = export(db, code, country, origin)
                    except store.CodeError as problem:
                        return self.reply(400, "text/plain", str(problem))
                    return self.reply(200, "text/csv", body, f"importers-{store.clean_code(code)}.csv")
            return self.reply(404, "text/plain", "Not found")

        def reply(self, status, kind, body, filename=None):
            data = body.encode()
            self.send_response(status)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'self'; form-action 'self'")
            self.send_header("X-Content-Type-Options", "nosniff")
            if filename:
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *args):
            pass
    return Handler


def serve(db_path, port):
    store.connect(db_path).close()  # complain now, not on the first page, when the database does not fit
    server = ThreadingHTTPServer(("127.0.0.1", port), handler(db_path))
    print(f"Trade finder is at http://127.0.0.1:{server.server_port} (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0
