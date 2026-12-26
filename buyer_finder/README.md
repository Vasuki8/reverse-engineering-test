# Trade finder (prototype)

Helps Indian exporters choose a market, from official customs files for Argentina, Colombia, Peru and the UK. Python
3.11 or later; nothing to install.

| Page | What it answers |
|---|---|
| **Where to sell** (`/`) | For a product name or HS code: how much each country imports, India's share and rank, rival countries, average price per kg, duty and VAT charged, the largest buyers, and (Colombia only) the foreign suppliers |
| **What to sell** (`/ideas`) | Products a country imports in quantity but hardly from India, although India already sells them to another loaded country |
| **Who buys** (`/buyers`) | Every company importing a product, with CSV download |

Importers can use the supplier list on "Where to sell" to find companies abroad that already export a product.

```
python -m buyer_finder fetch CO              # newest month, about 300 MB
python -m buyer_finder fetch AR --latest 3   # newest three months, about 150 MB each
python -m buyer_finder fetch PE              # all weekly files still online, about 20 MB each
python -m buyer_finder fetch GB              # newest month, about 5 MB
python -m buyer_finder load CO data/files/*_Importaciones_*.zip
python -m buyer_finder load AR data/files/20*.zip
python -m buyer_finder load PE data/files/ma*.zip
python -m buyer_finder load GB data/files/importers*.zip
python -m buyer_finder serve                 # then open http://127.0.0.1:8000
python -m buyer_finder search 3004 --country CO --origin IN
python -m unittest                           # tests
```

Loading takes about 20 to 30 seconds for each Argentine or Colombian month. A database made before duty was added must
be rebuilt: load the files into a new one.

**Run `fetch PE` at least once a month.** Peru keeps each weekly file online for only about two months.

`fetch PE` needs a normal internet connection, because Peru's site uses plain HTTP. It fails with "Name or service not
known" in containers that only allow HTTPS through a proxy, such as Claude Code cloud sessions.

## What each source gives

| | Colombia | Peru | Argentina | United Kingdom |
|---|---|---|---|---|
| Publisher | [DIAN](https://www.dian.gov.co/dian/cifras/Paginas/Bases-Estadisticas-de-Comercio-Exterior-Importaciones-y-Exportaciones.aspx) | [SUNAT](http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm) | [ARCA](https://www.arca.gob.ar/operadoresComercioExterior/informacionAgregada/informacion-agregada.asp) | [HMRC](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/) |
| Importer | Name, tax number, address | Name, tax number | Name only, cut at 30 characters | Name, address, postcode |
| Foreign supplier | **Named** | Hidden: "No Disponible" in both weekly files checked | Not published | Not published |
| Shipment detail | Date, 10-digit code, origin, value, weight | Date, 10-digit code, goods, origin, value, weight | Month, 8-digit code, origin, value | Month and product code only |
| Duty and VAT charged | Yes, in pesos; converted with the declaration's own exchange rate | Yes, in US dollars | Yes, in US dollars | No |
| Goods description | Rarely: DIAN cuts it at 120 characters, so about 1 row in 8 names the goods | Yes | No | No |
| Private individuals | Hidden by DIAN; the loader keeps only company tax numbers | Hidden by SUNAT; the loader keeps only company tax numbers | Named in the file; the loader keeps only names that look like organisations | Cannot be told apart from companies |
| History online | From 2001; this loader reads January 2025 onwards | About two months, then deleted | From February 2017 | [Archive](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/bulk-data-sets-archive/) from 2016 |
| Delay | About 50 days after the month ends | About a week | About a month or less | About two months |
| Reuse | Published under transparency law 1712 of 2014. The page says the files may not be "comercializadas, adulteradas o utilizadas total o parcialmente con fines contrarios a la Ley". It is unclear whether that bars all resale or only unlawful use. **Ask DIAN before charging money** | No licence found. The page cites transparency law 27806. Confirm before charging money | No licence found. Confirm before charging money | Open Government Licence v3.0 |

### Countries looked at but not added

- **Uruguay:** customs publishes daily files naming importers, with tax number, code, origin, value and weight, on an
  anonymous FTP server (`ftp.aduanas.gub.uy`). FTP does not work from the container this was built in, so no real
  file could be read and no loader was written.
- **Ecuador:** the open data portal's firewall refused the request, so it is unknown whether the files name importers.
- **Paraguay:** the open data portal showed a maintenance page.

## Limits

- "Where to sell" compares only the loaded countries. It is not a world ranking, and the UK is left out because its
  files give no values.
- Two or three months are loaded at a time, so one large order or a seasonal product can distort a monthly average.
- Duty is what customs charged, divided by the goods' value with freight and insurance (Argentina: before freight,
  because its files do not give the rest, so its rates read slightly high). It is an average that includes exemptions
  and trade agreements, not the legal rate. Confirm the rate for the exact code before quoting a price.
- Price per kg averages everything under a code. Compare it only for similar goods. Argentina gives no weights.
- "What to sell" cannot see why India is absent: product approvals, brand ownership or freight cost may be the reason.
- Not covered: India's own import duty and GST, export incentives, product approvals, freight cost, and named Indian
  traders (see Section 135AA in the report).
- Product names come from HMRC's commodity list (Open Government Licence v3.0), with lost units such as cm³ restored.
- About 1 in 5 UK importers have HMRC's own office as their address. They are shown as having no UK address, and
  are probably based abroad. Others share one address with hundreds of companies, which suggests a mail address.
- "Months active" counts only the loaded files. Results are ranked by the share of loaded months, but three months
  of Peruvian data is a weaker sign of a steady buyer than ten months of UK data.
- UK bulk files end with December 2026 data. Later months need HMRC's API, which this prototype does not use yet.
- UK companies are matched by name and postcode, so one that moves or renames itself appears twice.
- Argentina: names are the only identifier, so two companies that share their first 30 characters are merged, and a
  company spelled two ways appears twice. In November 2026 the organisations-only rule kept 97% of items and 98% of
  value; some of the rest are real companies whose names look like a person's. Free-zone origins are left blank.
- Colombia: the files also hold phone numbers and emails, which are not loaded. Suppliers in Latin America whose
  names look like a private person's are not stored; the rule is a guess, so it can miss some and hide a few companies.
- If a government revises a file you already loaded, the loader refuses it. Start a new database to use the new one.
- A listed importer may be a freight agent or a one-off buyer. Being listed is not consent to marketing: check each
  country's direct-marketing rules before contacting anyone.
- The search page has no login and only answers on your own computer. Do not expose it to the internet as it is.
