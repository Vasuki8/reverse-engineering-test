"""Read the first sheet of a large .xlsx file as a stream, instead of opening it as a workbook."""
import io
import re
import zipfile
from html import unescape


def read_sheet(stream, columns):
    """Yield the wanted columns of each row as a tuple of text."""
    book = zipfile.ZipFile(io.BytesIO(stream.read()))
    if "xl/worksheets/sheet1.xml" not in book.namelist():
        raise ValueError("not the expected spreadsheet")
    with book.open("xl/worksheets/sheet1.xml") as sheet:
        rows = _rows(sheet)
        header = {value: letters for letters, value in _cells(next(rows, b""), rb"[A-Z]+")}
        missing = [c for c in columns if c not in header]
        if missing:
            raise ValueError(f"the file has no column {', '.join(missing)}")
        place = {header[c]: n for n, c in enumerate(columns)}
        wanted = "|".join(sorted(place, key=len, reverse=True)).encode()
        for row in rows:
            values = [""] * len(columns)
            for letters, value in _cells(row, wanted):
                values[place[letters]] = value
            yield tuple(values)


def _rows(sheet):
    rest = b""
    while chunk := sheet.read(1 << 22):
        *rows, rest = (rest + chunk).split(b"</row>")
        yield from rows
    if b"<row" in rest:
        raise ValueError("the spreadsheet is cut short")


def _cells(row, letters):
    if b' t="s"' in row:
        raise ValueError("the spreadsheet stores its text in a way this loader does not read")
    pattern = _cells.cache.get(letters)
    if pattern is None:
        pattern = _cells.cache[letters] = re.compile(
            rb'<c r="(' + letters + rb')[0-9]+"[^>]*>(?:<is>)?<[tv][^>]*>([^<]*)<')
    return [(a.decode(), unescape(b.decode("utf-8", "replace")).strip()) for a, b in pattern.findall(row)]


_cells.cache = {}
