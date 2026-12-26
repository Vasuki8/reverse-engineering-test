# Buyer finder (prototype)

Enter a product code and get the companies that import it, from official UK and Peruvian government files.
Python 3.10 or later; nothing to install.

```
python -m buyer_finder fetch PE              # save Peru's weekly files (about 20 MB each)
python -m buyer_finder fetch GB              # save the latest UK month (about 5 MB)
python -m buyer_finder load PE data/files/ma*.zip
python -m buyer_finder load GB data/files/importers*.zip
python -m buyer_finder serve                 # then open http://127.0.0.1:8000
python -m buyer_finder search 0901 --country PE --origin CO
python -m unittest                           # tests
```

**Run `fetch PE` at least once a month.** Peru keeps each weekly file online for only about two months.

`fetch PE` needs a normal internet connection, because Peru's site uses plain HTTP. It fails with "Name or service not
known" in containers that only allow HTTPS through a proxy, such as Claude Code cloud sessions.

## What each source gives

| | United Kingdom | Peru |
|---|---|---|
| Publisher | HMRC, [uktradeinfo.com](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/) | SUNAT, [aduanet.gob.pe](http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm) |
| Company | Name, address, postcode | Name, tax number |
| Shipment detail | Product code and month only | Date, 10-digit code, goods description, origin, declared value, weight |
| Supplier name | Not published | Hidden: "No Disponible" in both weekly files checked |
| Private individuals | Cannot be told apart from companies | Hidden by SUNAT; the loader also keeps only company tax numbers |
| History | [Archive](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/bulk-data-sets-archive/) from 2016 | About two months, then deleted |
| Reuse | Open Government Licence v3.0 | No licence found. The page cites Peru's transparency law (27806). Confirm before charging money |

## Limits

- About 1 in 5 UK importers have HMRC's own office as their address. They are shown as having no UK address, and
  are probably based abroad. Others share one address with hundreds of companies, which suggests a mail address.
- "Months active" counts only the loaded files. Results are ranked by the share of loaded months, but three months
  of Peruvian data is a weaker sign of a steady buyer than ten months of UK data.
- UK bulk files end with December 2026 data. Later months need HMRC's API, which this prototype does not use yet.
- UK companies are matched by name and postcode, so one that moves or renames itself appears twice.
- A listed importer may be a freight agent or a one-off buyer. Being listed is not consent to marketing: check UK
  and Peruvian direct-marketing rules before contacting anyone.
- The search page has no login and only answers on your own computer. Do not expose it to the internet as it is.
