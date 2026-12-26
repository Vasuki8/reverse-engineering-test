"""One search page, served on this computer only."""
import csv
import io
from contextlib import closing
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

from . import store

PAGE_SIZE = 50
CSS = """
:root{color-scheme:light dark;
--bg-l:#fbfaf7;--bg-d:#16181a;--ink-l:#1d2226;--ink-d:#e8e6e1;--muted-l:#565f66;--muted-d:#a9b0b5;
--line-l:#d9d6cd;--line-d:#363b40;--field-l:#767676;--field-d:#8d959b;--accent-l:#0b5d4e;--accent-d:#6fd0b8;
--on-l:#fff;--on-d:#0d1f1b;--err-l:#a3261b;--err-d:#ff9d92;
--bg:light-dark(var(--bg-l),var(--bg-d));--ink:light-dark(var(--ink-l),var(--ink-d));
--muted:light-dark(var(--muted-l),var(--muted-d));--line:light-dark(var(--line-l),var(--line-d));
--field:light-dark(var(--field-l),var(--field-d));--accent:light-dark(var(--accent-l),var(--accent-d));
--on:light-dark(var(--on-l),var(--on-d));--err:light-dark(var(--err-l),var(--err-d));accent-color:var(--accent)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.5 system-ui,sans-serif}
main{max-inline-size:75rem;margin-inline:auto;padding:2rem 1rem 4rem}
h1{font-size:1.75rem;line-height:1.2;margin:0 0 .25rem;text-wrap:balance}
p{margin:.25rem 0;max-inline-size:65ch}.muted{color:var(--muted)}
form{display:flex;flex-wrap:wrap;gap:1rem;align-items:end;margin-block:1.5rem}
.group{display:grid;gap:.25rem}label{font-weight:600}
input,select,button{font:inherit;font-size:max(1rem,1em);min-block-size:3rem;padding-inline:.75rem;border-radius:.375rem}
input,select{background:var(--bg);color:var(--ink);border:1px solid var(--field)}
button{background:var(--accent);color:var(--on);border:0;font-weight:600;padding-inline:1.25rem;cursor:pointer}
a{color:var(--accent)}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.error{color:var(--err);font-weight:600}
.table-wrapper{overflow:auto;max-inline-size:100%;max-block-size:80vh;container-type:inline-size;
border-block:1px solid var(--line);margin-block:1rem}
table{border-collapse:separate;border-spacing:0;inline-size:100%;
--l2:"Country";--l3:"Months active";--l4:"Last seen";--l5:"Declared value (USD)";--l6:"Origin";--l7:"Suppliers";--l8:"Example goods"}
caption{text-align:start;font-weight:600;padding-block:.75rem}
th,td{text-align:start;vertical-align:top;padding:.625rem .75rem;border-block-end:1px solid var(--line)}
thead{position:sticky;inset-block-start:0;z-index:2}thead th{background:var(--bg);white-space:nowrap}
tbody th{position:sticky;inset-inline-start:0;background:var(--bg);min-inline-size:14rem;font-weight:600}
tbody th span{display:block;font-weight:400;font-size:.875rem;color:var(--muted)}
.num{text-align:end;font-variant-numeric:tabular-nums}
nav{display:flex;gap:1.5rem}nav a{display:inline-block;padding-block:.75rem}
@container (width < 600px){
table,caption,tbody,tr,th,td{display:block}thead{display:none}
tr{border:1px solid var(--line);margin-block-end:1rem}tbody th{inset-block-start:0;z-index:1}
.num{text-align:start}td:empty{display:none}
td:nth-child(2)::before{content:var(--l2) ": "}td:nth-child(3)::before{content:var(--l3) ": "}
td:nth-child(4)::before{content:var(--l4) ": "}td:nth-child(5)::before{content:var(--l5) ": "}
td:nth-child(6)::before{content:var(--l6) ": "}td:nth-child(7)::before{content:var(--l7) ": "}
td:nth-child(8)::before{content:var(--l8) ": "}}
"""


def month(text):
    return f"{text[:4]}-{text[4:]}"


def table(result, offset):
    body = []
    for r in result["rows"]:
        detail = ", ".join(x for x in (r["address"], r["postcode"], r["tax_id"] and f"Tax ID {r['tax_id']}") if x)
        if r["country"] == "GB" and not detail:
            detail = "No UK address on file, so it may be based abroad"
        value = f"{r['fob_usd']:,.0f}" if r["fob_usd"] is not None else ""
        body.append(
            f"<tr><th scope=row>{escape(r['name'])}<span>{escape(detail)}</span></th>"
            f"<td>{escape(store.COUNTRIES[r['country']])}</td><td class=num>{r['months']} of {r['months_loaded']}</td>"
            f"<td>{month(r['last_month'])}</td><td class=num>{value}</td>"
            f"<td>{escape(', '.join(r['origins']))}</td><td>{escape('; '.join(r['suppliers']))}</td>"
            f"<td>{escape(r['goods'] or '')}</td></tr>")
    first = offset + 1
    return (
        '<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="caption"><table>'
        f'<caption id="caption">Importers of {escape(result["code"])}: {first:,} to '
        f'{offset + len(result["rows"]):,} of {result["total"]:,}</caption>'
        "<thead><tr><th scope=col>Importer</th><th scope=col>Country</th><th scope=col class=num>Months active</th>"
        "<th scope=col>Last seen</th><th scope=col class=num>Declared value (USD)</th><th scope=col>Origin</th>"
        f"<th scope=col>Suppliers</th><th scope=col>Example goods</th></tr></thead><tbody>{''.join(body)}</tbody></table></div>")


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
                    links.append(f'<a href="/?{escape(urlencode({**query, "offset": max(0, offset - PAGE_SIZE)}))}">Previous</a>')
                if offset + PAGE_SIZE < result["total"]:
                    links.append(f'<a href="/?{escape(urlencode({**query, "offset": offset + PAGE_SIZE}))}">Next</a>')
                links.append(f'<a href="/export.csv?{escape(urlencode(query))}">Download all as CSV</a>')
                output = table(result, offset) + f'<nav aria-label="Results">{"".join(links)}</nav>'
            else:
                output = ("<p>No importers found for this code in the loaded files. Try the first 4 or 6 digits: "
                          "longer codes differ between countries.</p>")
    loaded = store.coverage(db)
    facts = " ".join(
        f"{store.COUNTRIES[c['country']]}: {c['importers']:,} importers, {month(c['first_month'])} to "
        f"{month(c['last_month'])}." for c in loaded) or "Nothing is loaded yet. Load a file first: see the README."
    options = "".join(f'<option value="{k}"{" selected" if k == country else ""}>{v}</option>'
                      for k, v in store.COUNTRIES.items())
    invalid = ' aria-invalid="true" autofocus' if error else ""
    return status, f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Buyer finder</title><link rel="stylesheet" href="/style.css"></head><body><main>
<h1>Buyer finder</h1><p>Find companies that import a product, from official government files.</p>
<search><form action="/" method="get"><div class="group"><label for="code">Product (HS) code, required</label>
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
Other sources: ARCA (Argentina), DIAN (Colombia), SUNAT (Peru).</p>
</main></body></html>"""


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
            r["name"], r["country"], r["tax_id"], r["address"], r["postcode"], r["months"], r["months_loaded"], month(r["last_month"]),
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
                return self.reply(200, "text/css", CSS)
            with closing(store.connect(db_path)) as db:
                if url.path == "/":
                    return self.reply(*(lambda s, h: (s, "text/html", h))(*page(db, code, country, origin, offset)))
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
    server = ThreadingHTTPServer(("127.0.0.1", port), handler(db_path))
    print(f"Buyer finder is at http://127.0.0.1:{server.server_port} (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0
