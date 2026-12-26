"""Download the newest official files that are not in the folder yet."""
import re
import shutil
import time
import urllib.request
import zipfile
from urllib.parse import urljoin


def _colombian_month(name):
    month, _, year = name.split("_")[:3]
    return year + month


# Country: (page that lists the files, pattern for the links to take, sort key, how many by default)
PAGES = {
    "AR": ("https://www.arca.gob.ar/operadoresComercioExterior/informacionAgregada/informacion-agregada.asp",
           r'href="([^"]*filename=20\d{4}\.zip)"', str, 1),
    "CO": ("https://www.dian.gov.co/dian/cifras/_api/web/lists(guid'5A20FC86-3740-4BD9-AB63-C74A83E0FEBE')/items"
           "?$select=FileRef&$top=1000",
           r"(/dian/cifras/Basesestadisticasimportaciones/\d\d_Importaciones_20\d\d_\w+\.zip)", _colombian_month, 1),
    "GB": ("https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/", r'href="([^"]*/importers\d{4}\.zip)"', str, 1),
    # Peru deletes its files after about two months, so take them all.
    "PE": ("http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm",
           r'href="?([^">\s]*[\\/]ma\d{8}\.zip)', str, None),
}


def fetch(country, folder, latest=None, pause=2):
    """Yield (file name, status) for each file taken, newest first."""
    page, pattern, key, default = PAGES[country]
    with urllib.request.urlopen(page, timeout=120) as response:
        links = re.findall(pattern, response.read().decode("latin-1"), re.IGNORECASE)
    if not links:
        raise ValueError(f"no files found on {page}, so the page may have changed")
    files = {re.split(r"[/=\\]", link)[-1]: urljoin(page, link.replace("\\", "/")) for link in links}
    folder.mkdir(parents=True, exist_ok=True)
    names, wanted = sorted(files, key=key, reverse=True), latest or default or len(files)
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
        if not zipfile.is_zipfile(part):
            with part.open("rb") as file:
                is_zip = file.read(2) == b"PK"
            part.unlink()
            if name == names[0] and not is_zip:  # Argentina links the coming month before the file exists
                yield name, "not published yet"
                wanted += 1
                continue
            raise ValueError(f"{name}: the download is not a complete zip file")
        part.replace(target)
        yield name, f"saved, {target.stat().st_size / 1e6:.1f} MB"
        time.sleep(pause)
