"""ARCA monthly import files: impo_202611.lst inside 202611.zip and so on.

Text columns split by apostrophes. The file repeats every item once per tax charged,
in scattered places, so each declaration item is counted once and its taxes are added up.
FOB_DOLAR is the item's value in US dollars; FOB_TOTAL covers the whole declaration.
"""
import re

from .countries import ARGENTINA
from .store import name_key

# The file has no tax numbers and does list private individuals, by name alone. Only names
# that show they are an organisation are kept. Names are cut at 30 characters, so a company
# whose "S.A." was cut off is recognised by a business word, and a few are missed.
LEGAL_FORM = re.compile(
    r"\WS\W*A(\W*[ACEFGIMSU]){0,6}\W*$|\WS\W?A\W|\WS\W*R\W*L?\W*$|\WS\W?R\W?L\W|"
    r"\W(SOC|SOCIE\w*|COOP\w*|LTD\w*|LIMIT\w*|INC|LLC|GMBH|CORP\w*|SUC|SUCURSAL|UTE|HNOS|HERMANOS|B\W?V)\W*$|"
    r"\b(CIA|COMPAÑ\w*|SOCIEDAD|COOPERATIVA)\b")
BUSINESS_WORD = re.compile(
    r"&|\d|\bRIGI\b|\bARG(E\w*)?$|\b(ABASTEC\w+|ACCESORIOS|AGENCIA|AGRICOLA|AGRICULTORES|AGRO\w*|ALIMENT\w+|"
    r"AMERICANA?|ANIMAL|ARGENTIN\w*|ASISTENCIA|ASOC|ASOCIACION|AUTOMO\w+|AUTOPARTES|BANCO|BIOTEC\w*|BODEGAS?|CAMIONES|"
    r"CASA|CENTRO|CERVECERIA|CLUB|COMERCI\w+|COMISION|COMPONENTS|CONGREGACION|CONSEJO|CONSORCIO|CONSTRUC\w+|DIRECCION|"
    r"DISTRIBU\w+|DROGUERIA|EDITORIAL|ELECTR\w+|EMBOTELLADORA|EMPREND\w+|EMPRESA\w*|ENERG\w+|ENGINEERING|EQUIPAMIENTO\w*|"
    r"ESTABLECIMIENTO\w*|EXPORT\w*|FABRICA|FARMA\w+|FEDERACION|FIDEICOMISO|FOODS?|FRIGORIFICO|FUNDACION|GAS|GLOBAL|"
    r"GOBIERNO|GROUP|GRUPO|HEALTH|HERRAMIENTAS|HOSPITAL|IMPORT\w*|INDUSTRI\w+|INGENIERIA|INSTITUTO|INTERNAC\w+|"
    r"INTERNATIONAL|LABORATORI\w+|LATINOAMERICA\w*|LOGISTIC\w*|LUBRICANTES|MANUFACTUR\w+|MAQUINA\w+|MARKETING|MATERIAL|"
    r"MAYORISTAS?|MEDICAL|METAL\w+|MINER[AO]|MINING|MINISTERIO|MOTORS|MUNICIPALIDAD|NEUMATICOS|PAPELERA|PARTICULARES|"
    r"PETROL\w+|PHARMA\w*|PIPELINE|PLASTIC\w+|PRECISION|PRODUCTORA|PRODUCTOS|PRODUCTS|PUBLICIDAD|QUIMICA|REGISTRO|"
    r"REPUESTOS|SERVICES?|SERVICIOS?|SISTEMAS|SOLUCIONES|SOLUTIONS|SOPORTE|SUDAMERICA\w*|SUPERMERCADOS?|SYSTEMS|TALLERES|"
    r"TECHNOLOG\w+|TECNOLOG\w+|TELECOM\w*|TEXTIL\w*|TRADING|TRANSPORTE\w*|TRUCKS|UNIVERSIDAD|VEHIC\w+|VIÑEDOS)\b")
OPERATOR = re.compile(r"^\(?OEASEG\)?\s*")  # flag for an authorised economic operator
MONTH = re.compile(rb"20[0-9]{2}(0[1-9]|1[0-2])")
CODE = re.compile(r"[0-9]{8}")
TAXES = {b"010": "duty_usd", b"415": "vat_usd"}  # an item without a duty line was charged none


def organisation(raw):
    """The cleaned-up name, or None when it could be a private individual."""
    text = re.sub(r"\s+", " ", raw.decode("cp1252", "replace")).strip().upper()
    name = re.sub(r"(?<=[A-Z])[#?](?=[A-Z])", "Ñ", OPERATOR.sub("", text))  # COMPA#IA -> COMPAÑIA
    return name if name and (name != text or is_business(name)) else None


def is_business(name):
    return bool(LEGAL_FORM.search(name) or BUSINESS_WORD.search(name))


def company_key(name):
    """One key for 'ACME S.R.L.', 'ACME S. R. L.' and 'ACME SRL'."""
    return re.sub(r"\b(\w) (?=\w\b)", r"\1", name_key(name))


def parse(stream):
    items, names = {}, {}
    for line in stream:
        parts = line.split(b"'")
        if len(parts) != 16 or not MONTH.fullmatch(parts[3]):
            continue  # page headings
        item = parts[1] + parts[2]
        if item not in items:
            items[item] = _row(parts, names)
        row, tax = items[item], TAXES.get(parts[14])
        if row and tax:
            row[tax] += amount(parts[15]) or 0
    for item in list(items):
        yield items.pop(item)  # frees memory as rows are stored


def amount(raw):
    try:
        return float(raw)
    except ValueError:
        return None


def _row(parts, names):
    if parts[4] not in names:
        names[parts[4]] = organisation(parts[4])
    name, hs = names[parts[4]], parts[13].decode("ascii", "replace").replace(".", "").strip()
    if name is None or not CODE.fullmatch(hs):
        return None
    return {"key": company_key(name), "name": name, "hs": hs, "month": parts[3].decode(),
            "line": f"{parts[1].decode('ascii', 'replace').strip()}-{int(parts[2])}",
            "origin": ARGENTINA.get(parts[11].decode("ascii", "replace").strip()), "fob_usd": amount(parts[8]),
            "duty_usd": 0.0, "vat_usd": 0.0}
