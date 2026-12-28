"""Download the newest official files that are not in the folder yet."""
import re
import shutil
import time
import urllib.request
import zipfile
from html import unescape
from urllib.parse import unquote, urljoin

from . import duties, exchange, sevenzip
from .store import STATISTICS


def _colombian_month(name):
    month, _, year = name.split("_")[:3]
    return year + month


HMRC = "https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/"
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/files/?sort=1&dir=comext%2FCOMEXT_DATA%2F"
# Dataset: (pages that list the files, pattern for the links to take, sort key, how many by default)
PAGES = {
    "AR": (("https://www.arca.gob.ar/operadoresComercioExterior/informacionAgregada/informacion-agregada.asp",),
           r'href="([^"]*filename=20\d{4}\.zip)"', str, 1),
    "CO": (("https://www.dian.gov.co/dian/cifras/_api/web/lists(guid'5A20FC86-3740-4BD9-AB63-C74A83E0FEBE')/items"
           "?$select=FileRef&$top=1000",),
           r"(/dian/cifras/Basesestadisticasimportaciones/\d\d_Importaciones_20\d\d_\w+\.zip)", _colombian_month, 1),
    "EU-STATS": ((EUROSTAT + "PRODUCTS",), r'href="([^"]*downfile=[^"]*full_v2_20\d\d(?:0[1-9]|1[0-2])\.7z)"', str, 3),
    "EU-TARIFF": ((EUROSTAT + "PREFERENCES",), r'href="([^"]*downfile=[^"]*tariff_20\d\d(?:0[1-9]|1[0-2])\.7z)"', str, 3),
    # The newest month on one page (2610), earlier months in yearly files on the other (2026, 2025archive).
    "GB-STATS": ((HMRC, HMRC + "bulk-data-sets-archive/"), r'href="([^"]*/bdspref\d{4}(?:archive)?\.zip)"', str, 2),
    "GB": ((HMRC,), r'href="([^"]*/importers\d{4}\.zip)"', str, 1),
    # Peru deletes its files after about two months, so take them all.
    "PE": (("http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm",),
           r'href="?([^">\s]*[\\/]ma\d{8}\.zip)', str, None),
}
DUTIES = {"EU-TARIFF": "EU", "GB-STATS": "GB"}  # datasets that say whether goods paid the full duty


def _is_complete(path):
    with path.open("rb") as file:
        if not sevenzip.is_7z(file):
            return zipfile.is_zipfile(file)
        try:
            sevenzip.open_single(file)  # its table of contents comes last, so this fails when the end is missing
        except ValueError:
            return False
        return True


def fetch(country, folder, latest=None, pause=2):
    """Yield (file name, status) for each file taken, newest first."""
    pages, pattern, key, default = PAGES[country]
    files = {}
    for page in pages:
        with urllib.request.urlopen(page, timeout=120) as response:
            links = re.findall(pattern, response.read().decode("latin-1"), re.IGNORECASE)
        if not links:
            raise ValueError(f"no files found on {page}, so the page may have changed")
        for link in map(unescape, links):
            files[re.split(r"[/=\\]", unquote(link))[-1]] = urljoin(page, link.replace("\\", "/"))
    folder.mkdir(parents=True, exist_ok=True)
    names, wanted = sorted(files, key=key, reverse=True), latest or default or len(files)
    if country in ("EU-STATS", "EU-TARIFF"):
        del names[0]  # the newest month still lacks most trade between EU countries
    if country in STATISTICS:
        exchange.download(folder)
        yield exchange.FILE, "saved"
    for name in names:
        if not wanted:
            break
        wanted -= 1
        target = folder / name
        if target.exists():
            yield name, "already saved"
            continue
        part = target.with_suffix(".part")
        with urllib.request.urlopen(files[name], timeout=120) as response, part.open("wb") as file:
            shutil.copyfileobj(response, file, 1 << 20)
        if not _is_complete(part):
            with part.open("rb") as file:
                is_zip = file.read(2) in (b"PK", b"7z")
            part.unlink()
            if name == names[0] and not is_zip:  # Argentina links the coming month before the file exists
                yield name, "not published yet"
                wanted += 1
                continue
            raise ValueError(f"{name}: the download is not a complete zip or 7z file")
        part.replace(target)
        yield name, f"saved, {target.stat().st_size / 1e6:.1f} MB"
        time.sleep(pause)
    if country in DUTIES:  # last, because the EU's rates come as one file for each month of statistics
        place = DUTIES[country]
        duties.download(place, folder, re.findall(r"tariff_(\d{6})\.7z", " ".join(path.name for path in folder.iterdir())))
        yield duties.FILE.format(place), "saved"
