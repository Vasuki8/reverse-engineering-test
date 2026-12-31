"""HMRC importer files: importers2610.txt and so on.

Tab-separated, one importer per line: month, line number, name, five address lines,
postcode, then up to 50 commodity codes. An importer with more codes continues on
a second line with line number 2.
"""
import re

from .store import name_key

CODE = re.compile(r"[0-9]{8}")
# HMRC gives its own office where it has no UK address for the importer: about 1 in 5 of them.
PLACEHOLDER = re.compile(r"(REVENUE|HMRC).*RUBY HOUSE", re.IGNORECASE)
MONTH = re.compile(r"20[0-9]{2}(0[1-9]|1[0-2])")


def parse(stream):
    raw = stream.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1252", errors="replace")
    for line in text.split("\n"):
        if line.strip():
            yield from parse_line(line)


def parse_line(line):
    parts = [re.sub(r"\s+", " ", p).strip(" \"'") for p in line.split("\t")]
    if len(parts) < 10 or not MONTH.fullmatch(parts[0]) or not parts[1].isdigit() or not parts[2]:
        yield None
        return
    month, name, address, postcode = parts[0], parts[2], ", ".join(p for p in parts[3:8] if p), parts[8]
    key = f"{name_key(name)}|{postcode.replace(' ', '').upper()}"
    if PLACEHOLDER.search(address):
        address = postcode = None
    for code in dict.fromkeys(c for c in parts[9:] if c):
        if CODE.fullmatch(code):
            yield {"key": key, "name": name, "address": address, "postcode": postcode,
                   "hs": code, "month": month}
        else:
            yield None  # HMRC writes 99 where it gives no usable code
