# Trade finder (prototype)

Helps Indian exporters choose a market. It compares 31 countries using official data: customs files for Argentina,
Colombia and Peru, and import statistics for the UK and the 27 EU countries. Python 3.11 or later; nothing to install.

| Page | What it answers |
|---|---|
| **Where to sell** (`/`) | For a product name or HS code: how much each country imports, India's share and rank, the other source countries, average price per kg, and how much entered duty-free. Argentina, Colombia and Peru also show the duty and VAT charged and the largest buyers; Colombia also names foreign suppliers |
| **What to sell** (`/ideas`) | Products a country imports in quantity but hardly from India, although India already sells them to other loaded countries (at least three when ten or more are loaded) |
| **Missed duty savings** (`/savings`) | For the UK, each EU country and the EU as a whole: the Indian products that paid the full duty although a lower rate existed, both rates, and about how much extra duty that cost |
| **Who buys** (`/buyers`) | Every company importing a product, with CSV download. Argentina, Colombia, Peru and the UK only |

Importers can use the supplier list on "Where to sell" to find companies abroad that already export a product.

```
python -m buyer_finder fetch CO              # newest month, about 300 MB
python -m buyer_finder fetch AR --latest 3   # newest three months, about 150 MB each
python -m buyer_finder fetch PE              # all weekly files still online, about 20 MB each
python -m buyer_finder fetch GB              # newest month of UK importers' names, about 5 MB
python -m buyer_finder fetch GB-STATS        # UK import values, this year so far, about 20 MB, and duty rates
python -m buyer_finder fetch EU-STATS        # EU import values, newest three complete months, about 45 MB each
python -m buyer_finder fetch EU-TARIFF       # how those EU imports were taxed, about 8 MB each, and duty rates
python -m buyer_finder load CO data/files/*_Importaciones_*.zip
python -m buyer_finder load AR data/files/20*.zip
python -m buyer_finder load PE data/files/ma*.zip
python -m buyer_finder load GB data/files/importers*.zip
python -m buyer_finder load GB-STATS --since 202608 data/files/bdspref*.zip
python -m buyer_finder load EU-STATS data/files/full_v2_*.7z
python -m buyer_finder load EU-TARIFF data/files/tariff_*.7z
python -m buyer_finder serve                 # then open http://127.0.0.1:8000
python -m buyer_finder search 3004 --country CO --origin IN
python -m unittest                           # tests
```

Loading takes up to 40 seconds for each Argentine, Colombian or EU month. **A database made by an earlier version is
refused:** load the files you saved into a new one. If you saved them before duty rates were added, run `fetch GB-STATS`
and `fetch EU-TARIFF` once more first. That adds the rates and keeps the files you have.

`--since` leaves out earlier months. For the UK, start at August 2026: the UK-India trade agreement took effect in
July 2026, so earlier months show duties that no longer apply. Load the same months for `EU-STATS` and `EU-TARIFF`.

**Run `fetch PE` at least once a month.** Peru keeps each weekly file online for only about two months.

`fetch PE` needs a normal internet connection, because Peru's site uses plain HTTP. It fails with "Name or service not
known" in containers that only allow HTTPS through a proxy, such as Claude Code cloud sessions.

## Import statistics: UK and EU

These give totals by product and country, without company names.

| | United Kingdom (`GB-STATS`) | European Union (`EU-STATS`, `EU-TARIFF`) |
|---|---|---|
| Publisher | [HMRC](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/), "trade by preference" files | [Eurostat](https://ec.europa.eu/eurostat/api/dissemination/files/?sort=1&dir=comext%2FCOMEXT_DATA), Comext files |
| Country shown | Where goods were made | Where goods were made. For trade between EU countries, only where they were sent from |
| Duty | Whether goods entered duty-free, at a reduced rate or at the full rate, and whether a lower rate was available. Not the rate itself | The same, for goods from outside the EU |
| Delay | About two months | About two and a half months. The newest file lacks most trade between EU countries, so it is refused |
| Coverage checked | Totals for five products equal a separate count of the raw files | Stored values are 97.5% of Eurostat's published total, and 99.8% for India. The rest is products that governments keep secret |
| Reuse | Open Government Licence v3.0 | [Commercial reuse allowed](https://ec.europa.eu/eurostat/help/copyright-notice) with the source named, changes stated and a disclaimer. **Exception: Austria's 8-digit figures may not be sold.** Only 6-digit totals are stored here |

Values are converted to US dollars with Eurostat's monthly average rates, saved as `exchange_rates.csv` next to the files.

## Lower duty rates and missed savings

| | United Kingdom | European Union |
|---|---|---|
| Duty rates | [Tariffs to trade with the UK](https://data.api.trade.gov.uk/), Department for Business and Trade | [Duties Import 01-99](https://circabc.europa.eu/ui/group/0e5f18c2-4b2f-42e9-aed4-dfe50ae1263b/library/64db9d0f-e7c9-4084-afe9-f47e70e53c10), the European Commission's monthly copy of TARIC |
| Lower rates open to India | The trade agreement (since 15 July 2026) and the Developing Countries Trading Scheme (until 14 July 2028). The lower of the two is used | The general GSP rates |
| Months with rates | Only rates still in force can be downloaded, so load recent months soon | From July 2025, one file for each month |
| Reuse | Open Government Licence v3.0 | No licence was found with the files. Confirm before charging money |

`fetch` saves the rates as `duty_rates_GB.csv` and `duty_rates_EU.csv` next to the statistics.

**Extra duty = value that paid the full rate × (full rate − lower rate)**, worked out at 8 digits and stored at 6.

- The rates are those on the first of each month. The files gave one clear percentage for 99.6% of the UK value and 96.9%
  of the EU value. The rest, such as duties by weight, is left out of the extra duty.
- It is an upper limit. Goods that failed the origin rules or missed a quota could not have paid less. "May not qualify"
  marks products where at least 95% paid the full rate. That is a guess, not something the files say.
- The duty is worked out on the statistical value, which can differ slightly from the value customs used.
- Checked: every stored amount equals a separate count of the raw files (45,480 values), and the rates for four EU products
  equal the Commission's own [TARIC lookup](https://ec.europa.eu/taxation_customs/dds2/taric/) for India on 30 September 2026.
- The advice on claiming rests on search extracts of official pages that could not be opened from the build container:
  [UK preference guidance](https://www.gov.uk/guidance/import-and-export-goods-using-preference-agreements), the
  [UK-India rules of origin](https://assets.publishing.service.gov.uk/media/687e58acae8555bab409a070/uk_india_ceta_chapter_3_rules_of_origin.pdf)
  (refunds), the [UK notice on India leaving the older scheme](https://www.gov.uk/government/publications/country-graduation-from-the-developing-countries-trading-scheme-india/country-graduation-from-the-developing-countries-trading-scheme-india)
  and the [EU's REX guidance](https://taxation-customs.ec.europa.eu/document/download/e52c2675-8de0-4794-b8c3-c4fd45c592e5_en?filename=Registered+Exporter+System+%28REX%29+-+Guidance+document.doc.pdf).

## What the customs files give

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

- "Where to sell" compares only the loaded countries. It is not a world ranking: the US, the Gulf, Africa and the rest
  of Asia are missing.
- UK and EU values include freight and insurance; Argentine, Colombian and Peruvian values do not, so they look
  slightly smaller. The loaded months also differ by source; the page lists them.
- EU countries buy from each other. Those goods may be made in India, which understates India's share, and can be
  counted again in the country they go to next, which overstates the market.
- Goods a country made itself and took back are left out of its market.
- "Paid the full rate anyway" means a lower rate existed for that product and origin, and was not used. The goods may
  not have met the origin rules, or a quota may have been full, so not all of it was avoidable.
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
