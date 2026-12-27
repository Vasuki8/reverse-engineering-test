"""The "Where to sell" and "What to sell" pages."""
import re
from html import escape
from urllib.parse import urlencode

from . import market, products, store
from .countries import EU, NAMES
from .layout import big, dollars, frame, month, percent, table

CHECKS = """<h2>Before you ship</h2><ul>
<li>Duty here is an average of what customs really charged, including exemptions. Confirm the rate for your exact code with
a customs broker. The buyer normally pays the duty and the import VAT.</li>
<li>For the UK and EU this shows only whether goods entered duty-free. Look up the rate itself, free, on the
<a href="https://www.gov.uk/trade-tariff">UK Trade Tariff</a> or the EU's
<a href="https://trade.ec.europa.eu/access-to-markets/en/my-trade-assistant">My Trade Assistant</a>.</li>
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
    text = [f"Buys about {big(m['per_month'])} a month."]
    named = " and ".join(f"{country_name(o['origin'])} ({percent(o['share'])})" for o in rivals[:2])
    if not mine:
        text.append(f"No Indian goods seen. The main source is {named}." if len(rivals) < 2
                    else f"No Indian goods seen. The main sources are {named}.")
    elif mine["rank"] == 1:
        text.append(f"India is the largest source with {percent(mine['share'])}" + (f", ahead of {named}." if named else "."))
    else:
        text.append(f"India is number {mine['rank']} with {percent(mine['share'])}. The largest other sources are {named}."
                    if len(rivals) > 1 else f"India is number {mine['rank']} with {percent(mine['share'])}, behind {named}.")
    if any(sent_within_eu(m, o) for o in rivals[:2]):
        text.append("Goods sent from another EU country may be made elsewhere.")
    rival = next((o for o in rivals if o["duty_rate"] is not None), None)
    if mine and rival and mine["duty_rate"] is not None and abs(mine["duty_rate"] - rival["duty_rate"]) >= 0.02:
        text.append(f"Indian goods paid {percent(mine['duty_rate'])} duty; goods from {country_name(rival['origin'])} "
                    f"paid {percent(rival['duty_rate'])}.")
    if mine and (mine["missed"] or 0) >= 0.01:
        text.append(f"Where a lower rate was available, {percent(mine['missed'])} of Indian goods paid the full rate anyway. "
                    "Check that your goods qualify and that the buyer claims it.")
    if m["vat_rate"]:
        text.append(f"Import VAT averaged {percent(m['vat_rate'])} of the value with duty.")
    return " ".join(text)


def sent_within_eu(m, origin):
    """For trade inside the EU the origin is only the country the goods were sent from."""
    return m["country"] in EU and origin["origin"] in EU


def one_market(db, m, code):
    country, name = m["country"], country_name(m["country"])
    shown = m["origins"][:8]
    if m["home"] and m["home"] not in shown:
        shown = shown + [m["home"]]
    parts = [f'<h2 id="detail">{escape(name)}</h2><p>{escape(verdict(m))}</p>', table("rivals", "Countries that supply it", [
        (f"{escape(country_name(o['origin']))}<span>Number {o['rank']}"
         f"{', sent from there' if sent_within_eu(m, o) else ''}</span>", percent(o["share"]), dollars(o["per_month"]),
         f"{o['price']:,.2f}" if o["price"] else "", percent(o["free"]), percent(o["duty_rate"])) for o in shown])]
    buyers, suppliers = market.companies(db, code, country)
    if suppliers:
        parts.append(table("suppliers", "Largest foreign suppliers: rivals if you export, possible sources if you import", [
            (escape(s["name"]), escape(", ".join(country_name(o) for o in (s["origins"] or "").split(",")[:3] if o)),
             dollars(s["usd"]), f"{s['buyers']:,}") for s in suppliers]))
    if buyers:
        parts.append(table("top", "Largest buyers", [
            (escape(b["name"]), dollars(b["usd"]), dollars(b["home_usd"])) for b in buyers]))
    if m["buyers"]:
        see_all = f"See all {m['buyers']:,} named importers"
        parts.append(f"<p>{link('/buyers', see_all, code=code, country=country)}</p>")
    elif country not in store.COUNTRIES:
        parts.append("<p>Importers' names are not published for this country, so this shows totals only.</p>")
    return "".join(parts)


def markets_table(markets, code, chosen, show_all):
    shown = markets if show_all else [m for n, m in enumerate(markets) if n < 10 or m is chosen]
    more = "" if len(shown) == len(markets) else (
        f"<p>{link('/', f'Show all {len(markets)} countries', q=code, country=chosen['country'], all=1)}</p>")
    keep = {"all": 1} if show_all else {}
    return table("markets", "Markets, with the most trade India does not have yet first", [
        (f'<a href="/?{escape(urlencode({"q": code, "country": m["country"], **keep}))}#detail"'
         f'{" aria-current=true" if m is chosen else ""}>{escape(country_name(m["country"]))}</a>', dollars(m["per_month"]),
         percent(m["home"]["share"] if m["home"] else 0), str(m["home"]["rank"]) if m["home"] else "", dollars(m["room"]),
         percent(m["home"]["free"]) if m["home"] else "", percent(m["home"]["duty_rate"]) if m["home"] else "",
         f"{m['buyers']:,}" if m["buyers"] else "") for m in shown]) + more


def market_page(db, text, country="", show_all=False):
    """Return (HTTP status, HTML)."""
    status, error, output = 200, "", ""
    if any(c.isalpha() for c in text):
        found = products.find(db, text)
        output = table("products", f"Products matching \u201c{text}\u201d", [
            (link("/", short(p["product"]), q=p["code"]), p["code"], dollars(p["usd"])) for p in found]) if found else (
            "<p>No product found. Try a more general word, such as rice instead of basmati, or enter the HS code.</p>")
    elif text:
        try:
            result = market.report(db, text)
        except store.CodeError as problem:
            status, error = 400, str(problem)
        else:
            code, markets = result["code"], result["markets"]
            output = f"<h2>{code}: {escape(short(products.name(code), 200) or 'product name not known')}</h2>"
            if len(text.replace(".", "").replace(" ", "")) > 6:
                output += "<p>Only the first 6 digits mean the same product in every country, so this uses those.</p>"
            if markets:
                chosen = next((m for m in markets if m["country"] == country), markets[0])
                output += markets_table(markets, code, chosen, show_all) + one_market(db, chosen, code) + CHECKS
            else:
                output += "<p>None of the loaded countries imported this product. Try the first 4 or 6 digits.</p>"
    spans = {}
    for place, span in market.periods(db).items():
        spans.setdefault(span[:2], []).append(place)
    loaded = "; ".join(f"{', '.join(sorted(map(country_name, places)))} ({month(first)} to {month(last)})"
                       for (first, last), places in spans.items()) or "none yet"
    invalid = ' aria-invalid="true" autofocus' if error else ""
    return status, frame("/", "Where to sell", f"""<p>See which countries buy your product, who India competes with, and the
price and duty goods really paid.</p>
<search><form action="/" method="get"><div class="group wide"><label for="q">Product name or HS code</label>
<input id="q" name="q" required autocomplete="off" enterkeyhint="search" aria-describedby="hint{' problem' if error else ''}"
 value="{escape(text)}"{invalid}></div><button type="submit">Show markets</button></form></search>
<p id="hint" class="muted">For example rice, cotton t-shirts or 300490. Codes need 4 to 10 digits.</p>
{f'<p id="problem" class="error" role="alert">{escape(error)}</p>' if error else ''}{output}
<p class="muted">Loaded: {loaded}. This compares only those countries, not the whole world. Values for the UK and EU countries
include freight and insurance; the others do not. Prices are averages of all goods under the code, so compare them only for
similar goods. Goods a country made itself and took back are left out. Argentina's files give no weights, so it has no prices. Only Colombia's name suppliers. The
country is where goods were made, but for trade between EU countries it is where they were sent from: such goods can be made in
India, and can be counted again in the country they go to next. Product names and UK figures: HMRC, Open Government
Licence v3.0. EU figures and exchange rates: Eurostat, converted to dollars and added up by this program; Eurostat is not
responsible for the result.</p>""")


def ideas_page(db, country):
    places = sorted(market.periods(db), key=country_name)
    options = "".join(f'<option value="{k}"{" selected" if k == country else ""}>{escape(country_name(k))}</option>' for k in places)
    output, needed = "", market.proof_needed(len(places))
    if country:
        name, found = country_name(country), market.ideas(db, country) if country in places else []
        output = table("ideas", f"Bought in quantity, but hardly from India: {name}", [
            (f"{link('/', short(products.name(i['code'])) or i['code'], q=i['code'], country=country)}<span>{i['code']}</span>",
             dollars(i["per_month"]), percent(i["share"]), proof(i["proven"]), percent(i["free"]), percent(i["duty_rate"]))
            for i in found]) if found else f"<p>No ideas for {escape(name)}. This needs at least two countries loaded.</p>"
    return 200, frame("/ideas", "What to sell", f"""<p>Products a country imports in quantity but hardly buys from India, although
India already sells them to other countries here.</p>
<search><form action="/ideas" method="get"><div class="group"><label for="country">Sell to</label>
<select id="country" name="country">{options}</select></div><button type="submit">Show products</button></form></search>{output}
<p class="muted">A product appears when the country imports at least {big(market.MARKET_MIN)} of it a month, India has
{market.SHARE_HERE_MAX:.0%} or less, and India has {market.PROVEN_SHARE:.0%} or more in {needed} loaded {"country" if needed == 1 else "countries"}. It is a starting
point: check the duty, and whether buyers are tied to one brand, before acting on it. The duty columns cover goods from
everywhere, not only India. For EU countries that means everywhere outside the EU.</p>""")


def proof(places):
    """Where India already sells a product: the largest market, and how many more."""
    text = f"{country_name(places[0]['country'])}, {percent(places[0]['share'])} of its imports"
    more = len(places) - 1
    return escape(text + (f", and {more} other {'country' if more == 1 else 'countries'}" if more else ""))
