"""Monthly average exchange rates from Eurostat, saved next to the statistics files so that loading works offline."""
import csv
import json
import urllib.request

FILE = "exchange_rates.csv"
URL = ("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/ert_bil_eur_m"
       "?statinfo=AVG&unit=NAC&currency=USD&currency=GBP&sinceTimePeriod=2020-01")


class Rates:
    def __init__(self, table):
        self.table = table  # {("GBP", "202610"): dollars for one pound}

    def usd(self, currency, month):
        try:
            return self.table[currency, month]
        except KeyError:
            raise ValueError(f"no {currency} exchange rate for {month}. Run fetch again to update {FILE}") from None


def read(folder):
    try:
        with (folder / FILE).open(newline="") as file:
            return Rates({(row["currency"], row["month"]): float(row["usd"]) for row in csv.DictReader(file)})
    except FileNotFoundError:
        raise ValueError(f"{folder / FILE} is missing. The fetch command saves it with the statistics") from None


def download(folder):
    with urllib.request.urlopen(URL, timeout=120) as response:
        data = json.load(response)
    currencies, months = (data["dimension"][name]["category"]["index"] for name in ("currency", "time"))
    per_euro = {(currency, month): data["value"].get(str(row * len(months) + column))
                for currency, row in currencies.items() for month, column in months.items()}
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / FILE).open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["currency", "month", "usd"])
        for month in months:
            dollar, pound = per_euro["USD", month], per_euro["GBP", month]
            if dollar and pound:
                writer.writerow(["EUR", month.replace("-", ""), round(dollar, 6)])
                writer.writerow(["GBP", month.replace("-", ""), round(dollar / pound, 6)])
