"""The "Where to sell" and "What to sell" pages."""
import re
from html import escape
from urllib.parse import urlencode

from . import market, products, store
from .countries import NAMES
from .layout import big, dollars, frame, month, percent, table

CHECKS = """<h2>Before you ship</h2><ul>
<li>Duty and VAT here are averages of what customs really charged, including exemptions. Confirm the rate for your exact
code with a customs broker. The buyer normally pays both.</li>
<li>To export from India you need an Importer-Exporter Code from <a href="https://www.dgft.gov.in">DGFT</a>.</li>
<li>Check for a trade agreement and certificate of origin on <a href="https://trade.gov.in">Trade Connect</a>, the
government's free portal. It can cut the duty.</li>
<li>Ask the buyer which product approvals apply. Medicines, food, cosmetics and electronics often need one before import.</li>
</ul>"""


def country_name(code):
    return NAMES.get(code, "Not stated or free zone")


def short(text, size=110):
    """The start and end of a long description: codes in one family often differ only in the last words."""
    text = re.sub(r"\s*\((excl\..*|[^)]*$)", "", text) or text  # HMRC cuts names at 255 characters
    if len(text) <= size:
        return text
    return text[:size // 2].rsplit(" ", 1)[0].rstrip(",;") + " \u2026 " + text[-size // 2:].split(" ", 1)[-1]


def link(path, text, **query):
    return f'<a href="{path}?{escape(urlencode(query))}">{escape(text)}</a>'


def verdict(m):
    """The market in a few plain sentences."""
    mine, rivals = m["home"], [o for o in m["origins"] if o is not m["home"] and o["origin"]]
    text = [f"{m['buyers']:,} importers buy about {big(m['per_month'])} a month." if m["buyers"] > 1
            else f"One importer buys about {big(m['per_month'])} a month."]
    named = " and ".join(f"{country_name(o['origin'])} ({percent(o['share'])})" for o in rivals[:2])
    if not mine:
        text.append(f"No Indian goods seen. The main source is {named}." if len(rivals) < 2
                    else f"No Indian goods seen. The main sources are {named}.")
    elif mine["rank"] == 1:
        text.append(f"India is the largest source with {percent(mine['share'])}" + (f", ahead of {named}." if named else "."))
    else:
        text.append(f"India is number {mine['rank']} with {percent(mine['share'])}. Its largest rivals are {named}."
                    if len(rivals) > 1 else f"India is number {mine['rank']} with {percent(mine['share'])}, behind {named}.")
    rival = next((o for o in rivals if o["duty_rate"] is not None), None)
    if mine and rival and mine["duty_rate"] is not None and abs(mine["duty_rate"] - rival["duty_rate"]) >= 0.02:
        text.append(f"Indian goods paid {percent(mine['duty_rate'])} duty; goods from {country_name(rival['origin'])} "
                    f"paid {percent(rival['duty_rate'])}.")
    return " ".join(text)


def one_market(m, code):
    country, name = m["country"], store.COUNTRIES[m["country"]]
    shown = m["origins"][:6]
    if m["home"] and m["home"] not in shown:
        shown = shown + [m["home"]]
    priced = any(o["price"] for o in shown)
    parts = [f'<h2 id="{country}">{name}</h2><p>{escape(verdict(m))}</p>', table(
        "rivals" if priced else "unpriced", f"Who {name} buys from", [
            (f"{escape(country_name(o['origin']))}<span>Number {o['rank']}</span>", percent(o["share"]), dollars(o["per_month"]),
             *([f"{o['price']:,.2f}" if o["price"] else ""] if priced else []), percent(o["duty_rate"])) for o in shown])]
    if m["suppliers"]:
        parts.append(table("suppliers", f"Largest foreign suppliers to {name}: rivals if you export, possible sources if you import", [
            (escape(s["name"]), escape(", ".join(country_name(o) for o in (s["origins"] or "").split(",")[:3] if o)),
             dollars(s["usd"]), f"{s['buyers']:,}") for s in m["suppliers"]]))
    parts.append(table("top", f"Largest buyers in {name}", [
        (escape(b["name"]), dollars(b["usd"]), dollars(b["home_usd"])) for b in m["top_buyers"]]))
    parts.append(f"<p>{link('/buyers', f'See all buyers in {name}', code=code, country=country)}</p>")
    return "".join(parts)


def market_page(db, text):
    """Return (HTTP status, HTML)."""
    status, error, output = 200, "", ""
    if any(c.isalpha() for c in text):
        found = products.find(db, text)
        output = table("products", f"Products matching \u201c{text}\u201d", [
            (link("/", short(p["product"]), q=p["code"]), p["code"], dollars(p["fob_usd"])) for p in found]) if found else (
            "<p>No product found. Try a more general word, such as rice instead of basmati, or enter the HS code.</p>")
    elif text:
        try:
            result = market.report(db, text)
        except store.CodeError as problem:
            status, error = 400, str(problem)
        else:
            code, markets = result["code"], result["markets"]
            output = f"<h2>{code}: {escape(short(products.name(code), 200) or 'product name not known')}</h2>"
            if markets:
                output += table("markets", "Markets, with the most trade India does not have yet first", [
                    (f'<a href="#{m["country"]}">{store.COUNTRIES[m["country"]]}</a>', dollars(m["per_month"]),
                     percent(m["home"]["share"] if m["home"] else 0), str(m["home"]["rank"]) if m["home"] else "",
                     dollars(m["room"]), percent(m["home"]["duty_rate"]) if m["home"] else "", percent(m["others_duty"]),
                     percent(m["vat_rate"]), f"{m['buyers']:,}") for m in markets])
                output += "".join(one_market(m, code) for m in markets) + CHECKS
            else:
                output += "<p>None of the loaded countries imported this product. Try the first 4 or 6 digits.</p>"
    loaded = ", ".join(f"{store.COUNTRIES[c]} ({month(first)} to {month(last)})" for c, first, last in market.periods(db)) or "none yet"
    invalid = ' aria-invalid="true" autofocus' if error else ""
    return status, frame("/", "Where to sell", f"""<p>See which countries buy your product, who India competes with, and the
price and duty goods really paid.</p>
<search><form action="/" method="get"><div class="group wide"><label for="q">Product name or HS code</label>
<input id="q" name="q" required autocomplete="off" enterkeyhint="search" aria-describedby="hint{' problem' if error else ''}"
 value="{escape(text)}"{invalid}></div><button type="submit">Show markets</button></form></search>
<p id="hint" class="muted">For example rice, cotton t-shirts or 300490. Codes need 4 to 10 digits.</p>
{f'<p id="problem" class="error" role="alert">{escape(error)}</p>' if error else ''}{output}
<p class="muted">Countries with values loaded: {loaded}. This compares only those countries, not the whole world. Prices are
averages of all goods under the code, so compare them only for similar goods. Argentina's files give no weights, so it has no
prices. Only Colombia's name suppliers. Product names: HMRC, Open Government Licence v3.0.</p>""")


def ideas_page(db, country):
    options = "".join(f'<option value="{k}"{" selected" if k == country else ""}>{v}</option>'
                      for k, v in store.COUNTRIES.items() if k != "GB")
    output = ""
    if country == "GB":
        output = "<p>The UK's files give no values, so there are no product ideas for it.</p>"
    elif country:
        name, found = store.COUNTRIES[country], market.ideas(db, country)
        output = table("ideas", f"Products {name} buys, but hardly from India", [
            (f"{link('/', short(products.name(i['code'])) or i['code'], q=i['code'])}<span>{i['code']}</span>", dollars(i["per_month"]),
             percent(i["share"]), f"{store.COUNTRIES[i['proven']['country']]}, {percent(i['proven']['share'])} of its imports",
             percent(i["home_duty"]), percent(i["top_duty"])) for i in found]) if found else (
            f"<p>No ideas for {name}. This needs at least two countries loaded.</p>")
    return 200, frame("/ideas", "What to sell", f"""<p>Products a country imports in quantity but hardly buys from India, although
India already sells them to another country here.</p>
<search><form action="/ideas" method="get"><div class="group"><label for="country">Sell to</label>
<select id="country" name="country">{options}</select></div><button type="submit">Show products</button></form></search>{output}
<p class="muted">A product appears when the country imports at least {big(market.MARKET_MIN)} of it a month, India has
{market.SHARE_HERE_MAX:.0%} or less, and India has {market.PROVEN_SHARE:.0%} or more in another loaded country. It is a starting
point: check the duty, and whether buyers are tied to one brand, before acting on it.</p>""")
