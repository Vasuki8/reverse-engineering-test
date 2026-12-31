"""SUNAT weekly import files ("Importación Definitiva Ejemplar A"): ma14201226.zip and so on.

dBASE tables, one row per customs line. SUNAT hides private individuals itself, and
the companion MB files give every supplier as "No Disponible", so there are no supplier names.
"""
import re
import struct

COLUMNS = ("CODI_ADUAN", "ANO_PRESE", "NUME_CORRE", "NUME_SERIE", "FECH_INGSI", "LIBR_TRIBU", "DNOMBRE",
           "PART_NANDI", "PAIS_ORIGE", "DESC_COMER", "FOB_DOLPOL", "PESO_NETO",
           "FLE_DOLAR", "SEG_DOLAR", "ADV_DOLAR", "IGV_DOLAR", "IPM_DOLAR")
COMPANY = re.compile(r"20[0-9]{9}")
DATE = re.compile(r"20[0-9]{2}(0[1-9]|1[0-2])[0-3][0-9]")
CODE = re.compile(r"[0-9]{9,10}")


def read_dbf(raw, columns):
    """Yield the wanted columns of each row as a tuple of text."""
    if len(raw) < 65:
        raise ValueError("not a dBASE table")
    count, header, size = struct.unpack_from("<IHH", raw, 4)
    spans, at, position = {}, 32, 1
    while at + 32 <= min(header, len(raw)) and raw[at] != 0x0D:
        name, width = raw[at:at + 11].split(b"\0")[0].decode("ascii", "replace").strip().upper(), raw[at + 16]
        spans[name] = (position, position + width)
        position += width
        at += 32
    if not spans or position != size or len(raw) < header + count * size:
        raise ValueError("not a dBASE table, or it is cut short")
    missing = [c for c in columns if c not in spans]
    if missing:
        raise ValueError(f"the file has no column {', '.join(missing)}; it has: {', '.join(spans)}")
    wanted = [spans[c] for c in columns]
    return (tuple(raw[start + a:start + b].decode("cp1252", "replace").strip() for a, b in wanted)
            for start in range(header, header + count * size, size) if raw[start] != 0x2A)  # 0x2A: deleted


def number(text):
    try:
        return float(text)
    except ValueError:
        return None


def total(*texts):
    return sum(number(text) or 0 for text in texts)


def parse(stream):
    return map(_row, read_dbf(stream.read(), COLUMNS))


def _row(values):
    customs, year, declaration, series, date, tax_id, name, hs, origin, goods, fob, kg, freight, insurance, duty, vat, vat_city = values
    # Company tax numbers start with 20. Anything else is hidden or could be a private individual.
    if not COMPANY.fullmatch(tax_id) or not name or not DATE.fullmatch(date) or not CODE.fullmatch(hs):
        return None
    return {"key": tax_id, "tax_id": tax_id, "name": name, "hs": hs.zfill(10), "month": date[:6],
            "line": f"{customs}-{year}-{declaration}-{series}", "origin": origin or None,
            "goods": re.sub(r"\s+", " ", goods) or None, "fob_usd": number(fob), "net_kg": number(kg),
            "cif_usd": total(fob, freight, insurance), "duty_usd": number(duty), "vat_usd": total(vat, vat_city)}
