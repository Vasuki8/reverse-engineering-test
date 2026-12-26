"""DIAN monthly import files: a spreadsheet inside 10_Importaciones_2026_Octubre.zip and so on.

One row per import declaration, with the foreign supplier's name. The sheet is about 370,000 rows
by 163 columns, so it is read as a stream instead of being opened as a workbook.
"""
import io
import re
import zipfile
from html import unescape

from .countries import ISO_NUMBERS

COLUMNS = ("NUMERO_FORMULARIO", "FECHA_PRESENTACION", "NIT_IMPORTADOR", "NOMBRE_IMPORTADOR", "DIRECCION_IMPORTADOR",
           "DEPARTAMENTO_IMPORTADOR", "SUBPARTIDA_ARANCELARIA", "CODIGO_PAIS_ORIGEN", "NOMBRE_EXPORTADOR",
           "DESCRIPCION_MERCANCIA", "VALOR_FOB_USD", "PESO_NETO")
COMPANY = re.compile(r"[89][0-9]{8}")  # company tax numbers; a person's identity number is never loaded
DATE = re.compile(r"20[0-9]{2}(0[1-9]|1[0-2])[0-3][0-9]")
CODE = re.compile(r"[0-9]{9,10}")
PRODUCT = re.compile(r"(?:PRODUCTO|NOMBRE COMERCIAL) ?[:=] ?(\S.{3,})", re.IGNORECASE)
# Descriptions usually open with the broker's order, invoice and declaration numbers.
PAPERWORK = re.compile(r"\b(D\.?O|DI|OEA|UTS|PEDIDOS?|DECLARACI.N|FACTURAS?|FORMATO|TRAMITE|DECRETO|MANIFIESTO)(\b|_)", re.IGNORECASE)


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


def number(text):
    try:
        return float(text)
    except ValueError:
        return None


def product(text):
    """The goods in a description, or None. DIAN cuts it at 120 characters, often before the goods are named."""
    named = PRODUCT.search(text)
    if named:
        return named[1]
    return None if not text or PAPERWORK.search(text) else text


def parse(stream):
    return map(_row, read_sheet(stream, COLUMNS))


def _row(values):
    form, date, tax_id, name, street, region, hs, origin, supplier, goods, fob, kg = values
    if DATE.fullmatch(date) and date < "20250101":
        raise ValueError("files from before January 2025 use other country codes and are not supported")
    if not COMPANY.fullmatch(tax_id) or not name or not form or not DATE.fullmatch(date) or not CODE.fullmatch(hs):
        return None
    clean = [re.sub(r"\s+", " ", text) for text in (name, street, region, supplier, goods)]
    name, street, region, supplier, goods = clean
    name, supplier = (re.sub(r"(?<=[A-Z])n(?=[A-Z])", "Ñ", text) for text in (name, supplier))  # COMPAnIA in the file
    goods = product(goods)
    return {"key": tax_id, "tax_id": tax_id, "name": name, "address": ", ".join(p for p in (street, region) if p),
            "hs": hs.zfill(10), "month": date[:6], "line": form, "origin": ISO_NUMBERS.get(origin.zfill(3)),
            "supplier": supplier or None, "goods": goods, "fob_usd": number(fob), "net_kg": number(kg)}
