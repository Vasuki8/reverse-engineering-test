"""Download the newest official files that are not in the folder yet."""
import io
import re
import time
import urllib.request
import zipfile
from urllib.parse import urljoin

# Country: (page that lists the files, pattern for the links to take)
PAGES = {
    "GB": ("https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/", r'href="([^"]*/importers\d{4}\.zip)"'),
    "PE": ("http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm", r'href="?([^">\s]*[\\/]ma\d{8}\.zip)'),
}


def get(url):
    with urllib.request.urlopen(url, timeout=300) as response:
        return response.read()


def fetch(country, folder, pause=2):
    """Yield (file name, status) for each file on offer."""
    page, pattern = PAGES[country]
    links = re.findall(pattern, get(page).decode("latin-1"), re.IGNORECASE)
    if not links:
        raise ValueError(f"no files found on {page}, so the page may have changed")
    folder.mkdir(parents=True, exist_ok=True)
    for link in sorted(set(links)):
        url = urljoin(page, link.replace("\\", "/"))
        name = url.rsplit("/", 1)[1].lower()
        target = folder / name
        if target.exists():
            yield name, "already saved"
            continue
        raw = get(url)
        if not zipfile.is_zipfile(io.BytesIO(raw)):
            raise ValueError(f"{name}: the download is not a zip file")
        part = target.with_suffix(".part")
        part.write_bytes(raw)
        part.replace(target)
        yield name, f"saved, {len(raw) / 1e6:.1f} MB"
        time.sleep(pause)
