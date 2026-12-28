"""What every page shares: styles, header, tables and number formats."""
from html import escape
from itertools import count

PAGES = (("/", "Where to sell"), ("/ideas", "What to sell"), ("/savings", "Missed duty savings"), ("/buyers", "Who buys"))
# Column names, with * for numbers. A column that is empty in every row is left out.
TABLES = {
    "buyers": ("Importer", "Country", "*Months active", "Last seen", "*Declared value (USD)", "Origin", "Suppliers",
               "Example goods"),
    "markets": ("Country", "*Imports a month (USD)", "*India's share", "*India's rank", "*Not from India, a month (USD)",
                "*Indian goods entering duty-free", "*Average duty on Indian goods", "*Named importers"),
    "rivals": ("Country", "*Share", "*A month (USD)", "*Average price per kg (USD)", "*Entered duty-free", "*Average duty"),
    "suppliers": ("Supplier", "Goods made in", "*Value (USD)", "*Buyers"),
    "top": ("Buyer", "*Bought (USD)", "*From India (USD)"),
    "ideas": ("Product", "*Imports a month (USD)", "*From India now", "India already sells it in", "*Entered duty-free",
              "*Average duty"),
    "lost_places": ("Market", "*Could have paid less, a month (USD)", "*Paid the full duty anyway, a month (USD)", "*Share",
                    "*Extra duty, a month (USD)"),
    "lost_products": ("Product", "*Paid the full duty, a month (USD)", "*Share of what could have paid less", "*Full rate",
                      "*Lower rate", "*Extra duty, a month (USD)"),
    "products": ("Product", "Code", "*Imports in loaded files (USD)"),
}
CSS = """
:root{color-scheme:light dark;
--bg-l:#fbfaf7;--bg-d:#16181a;--ink-l:#1d2226;--ink-d:#e8e6e1;--muted-l:#565f66;--muted-d:#a9b0b5;
--line-l:#d9d6cd;--line-d:#363b40;--field-l:#767676;--field-d:#8d959b;--accent-l:#0b5d4e;--accent-d:#6fd0b8;
--mark-l:#e6efe9;--mark-d:#1f2f2b;--on-l:#fff;--on-d:#0d1f1b;--err-l:#a3261b;--err-d:#ff9d92;
--bg:light-dark(var(--bg-l),var(--bg-d));--ink:light-dark(var(--ink-l),var(--ink-d));
--muted:light-dark(var(--muted-l),var(--muted-d));--line:light-dark(var(--line-l),var(--line-d));
--field:light-dark(var(--field-l),var(--field-d));--accent:light-dark(var(--accent-l),var(--accent-d));
--mark:light-dark(var(--mark-l),var(--mark-d));--on:light-dark(var(--on-l),var(--on-d));--err:light-dark(var(--err-l),var(--err-d));accent-color:var(--accent)}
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
.table-wrapper{overflow:auto;max-inline-size:100%;container-type:inline-size;
border-block:1px solid var(--line);margin-block:1rem}
table{border-collapse:separate;border-spacing:0;inline-size:100%}
caption{text-align:start;font-weight:600;padding-block:.75rem}
th,td{text-align:start;vertical-align:top;padding:.625rem .75rem;border-block-end:1px solid var(--line)}
@media (width >= 600px){.table-wrapper:has(.buyers){max-block-size:80vh}}
thead{position:sticky;inset-block-start:0;z-index:2}thead th{background:var(--bg);vertical-align:bottom}
tbody th{position:sticky;inset-inline-start:0;background:var(--bg);min-inline-size:14rem;font-weight:600}
tbody span{display:block;font-weight:400;font-size:.875rem;color:var(--muted)}
.num{text-align:end;font-variant-numeric:tabular-nums}td.num,td[data-label="Last seen"]{white-space:nowrap}
tr:has([aria-current]) :is(th,td){background:var(--mark)}
nav{display:flex;flex-wrap:wrap;gap:0 1.5rem}nav a{display:inline-block;padding-block:.75rem}
header{border-block-end:1px solid var(--line)}header div{display:flex;flex-wrap:wrap;gap:0 2rem;align-items:center;
max-inline-size:75rem;margin-inline:auto;padding-inline:1rem}
header strong{padding-block:.75rem}header a{color:var(--ink);text-decoration:none;border-block-end:3px solid transparent}
header a[aria-current=page]{border-block-end-color:var(--accent);font-weight:600}
h2{font-size:1.25rem;line-height:1.3;margin:2.5rem 0 .25rem;text-wrap:balance}h3{font-size:1.0625rem;margin:1.5rem 0 .25rem}ul{padding-inline-start:1.25rem;max-inline-size:65ch}
li{margin-block:.375rem}.wide{flex:1 1 18rem;max-inline-size:32rem}
@container (width < 600px){
table,caption,tbody,tr,th,td{display:block}thead{display:none}
tr{border:1px solid var(--line);margin-block-end:1rem}tbody th{inset-block-start:0;z-index:1}
.num{text-align:start}td.num{white-space:normal}td:empty{display:none}
td::before{content:attr(data-label) ": "}}
"""
_ids = count()


def table(kind, caption, rows):
    """Rows hold ready-made HTML; the first cell of each is the row's heading."""
    label = f"caption-{next(_ids)}"
    columns = [(n, escape(name.strip("*")), " class=num" if name.startswith("*") else "")
               for n, name in enumerate(TABLES[kind]) if n and any(row[n] for row in rows)]
    head = f"<th scope=col>{TABLES[kind][0]}</th>" + "".join(f"<th scope=col{c}>{name}</th>" for _, name, c in columns)
    # On narrow screens the cells are stacked and each shows its data-label.
    body = "".join(f"<tr><th scope=row>{row[0]}</th>" + "".join(
        f'<td{c} data-label="{name}">{row[n]}</td>' for n, name, c in columns) + "</tr>" for row in rows)
    return (f'<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="{label}"><table class="{kind}">'
            f'<caption id="{label}">{escape(caption)}</caption><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>')


def frame(path, title, body):
    links = "".join(f'<a href="{to}"{" aria-current=page" if to == path else ""}>{name}</a>' for to, name in PAGES)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>{escape(title)} - Trade finder</title><link rel="stylesheet" href="/style.css"></head><body>
<header><div><strong>Trade finder</strong><nav aria-label="Main">{links}</nav></div></header>
<main><h1>{escape(title)}</h1>{body}</main></body></html>"""


def dollars(value):
    return "" if value is None else f"{value:,.0f}"


def big(value):
    """A dollar amount for a sentence."""
    for size, word in ((1e9, " billion"), (1e6, " million")):
        if value >= size:
            return f"${value / size:.1f}{word}"
    return f"${round(value, -3) if value >= 1e5 else value:,.0f}"


def percent(share):
    if share is None:
        return ""
    return "0%" if share == 0 else "under 0.1%" if share < 0.001 else f"{share:.1%}"


def month(text):
    return f"{text[:4]}-{text[4:]}"
