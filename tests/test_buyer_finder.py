"""Run with: python -m unittest. All names below are invented."""
import io
import json
import lzma
import struct
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import zipfile
import zlib
from contextlib import redirect_stderr, redirect_stdout
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
from unittest import mock

from buyer_finder import (argentina, colombia, duties, eu_statistics, exchange, fetch, market, market_pages, peru, products,
                          sevenzip, store, uk, uk_statistics, web)
from buyer_finder.__main__ import main


def uk_line(month, number, name, street, postcode, *codes):
    return "\t".join([month, number, name, street, "Leeds", "", "", "", postcode, *codes] + [""] * (50 - len(codes)))


UK = "\n".join([
    uk_line("202601", "1", '"ACME COFFEE LTD"', "1 High Street", "LS1 1AA", "09012100", "09011100"),
    uk_line("202602", "1", "Acme Coffee Ltd.", "1 High Street", "LS1 1AA", "09012100"),
    uk_line("202602", "1", "=EVIL <b>LTD", "2 Low Road", "M1 1AA", "09012100", "99"),
    uk_line("202602", "2", "=EVIL <b>LTD", "2 Low Road", "M1 1AA", "84011000"),
    "not a data line", ""]).encode()


def dbf(columns, rows):
    head = b"".join(n.encode().ljust(11, b"\0") + b"C" + bytes(4) + bytes([w]) + bytes(15) for n, w in columns)
    size = 1 + sum(w for _, w in columns)
    raw = b"\x03" + bytes(3) + struct.pack("<IHH", len(rows), 32 + len(head) + 1, size) + bytes(20) + head + b"\r"
    for row in rows:
        raw += b" " + b"".join(str(v).encode("cp1252").ljust(w)[:w] for v, (_, w) in zip(row, columns))
    return raw + b"\x1a"


COLUMNS = [("CODI_ADUAN", 3), ("ANO_PRESE", 2), ("NUME_CORRE", 6), ("FECH_INGSI", 8), ("LIBR_TRIBU", 11),
           ("DNOMBRE", 40), ("PAIS_ORIGE", 3), ("NUME_SERIE", 4), ("PART_NANDI", 10), ("DESC_COMER", 90),
           ("FOB_DOLPOL", 14), ("PESO_NETO", 14), ("FLE_DOLAR", 11), ("SEG_DOLAR", 11), ("ADV_DOLAR", 11),
           ("IGV_DOLAR", 11), ("IPM_DOLAR", 11)]
ROW = ["118", "26", "000001", "20261105", "20123456789", "CAF\u00c9 PERUANO SAC", "IN", "1", "901211000",
       "CAFE  TOSTADO", "1500.50", "300", "90", "9.50", "96", "250", "40"]
HIDDEN = ["118", "26", "000002", "20261105", "No Disponible", "No Disponible - Ley  29733", "IN", "1", "901211000",
          "X", "5", "1", "0", "0", "0", "0", "0"]
SOLE_TRADER = ["118", "26", "000003", "20261105", "10123456789", "PRIVATE PERSON", "IN", "1", "901211000", "X", "5", "1", "0", "0", "0", "0", "0"]


def ar_line(declaration, item, name, value, hs="0901.21.00", origin="315", tax="010"):
    return (f"001'{declaration:<16}'{item:>10}'202611'{name[:30]:<30}'8'02'{'5':>18}'{value:>10}'{'999':>10}'DOL'"
            f"{origin}'{origin}'{hs}'{tax}'{'1.5':>10}" + " " * 40)


AR = "\n".join([
    "\x0cADU'DESTINACION     '  NUM_ITEM'FECHA_'NOMBRE_IMPORTADOR             'M'UN'C' FOB_DOLAR' FOB_TOTAL'DIV'PAI'PAI'POS_NCM   'COD'     MONTO",
    ar_line("26001IC01", 1, "TOSTADORA SUR S. R. L.", "100.5"),
    ar_line("26001IC01", 2, "TOSTADORA SUR S. R. L.", "20"),
    ar_line("26001IC02", 1, "PEREZ JUAN SALVADOR", "7"),
    ar_line("26001IC01", 1, "TOSTADORA SUR S. R. L.", "100.5", tax="415"),
    ar_line("26001IC03", 1, "TOSTADORA SUR SRL", "30", origin="253"), ""]).encode("cp1252")

CO_ROW = {"NUMERO_FORMULARIO": "3202600001", "FECHA_PRESENTACION": "20261008", "NIT_IMPORTADOR": "900000001",
          "NOMBRE_IMPORTADOR": "COMPAnIA CAFETERA &amp; CIA SAS", "DIRECCION_IMPORTADOR": "CL 1  2 3",
          "DEPARTAMENTO_IMPORTADOR": "Antioquia", "SUBPARTIDA_ARANCELARIA": "901211000", "CODIGO_PAIS_ORIGEN": "356",
          "NOMBRE_EXPORTADOR": "MUMBAI COFFEE LTD", "VALOR_FOB_USD": "2500.75", "PESO_NETO": "90.0",
          "VALOR_CIF_USD": "2600", "TOTAL_LIQUIDADO_ARANCEL": "1040000", "TOTAL_LIQUIDADO_IVA": "572000", "TASA_CAMBIO": "4000",
          "DESCRIPCION_MERCANCIA": "DO 123 PEDIDO 9 PRODUCTO: CAFE TOSTADO"}


def xlsx(rows, columns=tuple(CO_ROW)):
    """A sheet written like DIAN's: text inside each cell, numbers as values, empty cells self-closed."""
    letters = [chr(65 + n) if n < 26 else "A" + chr(39 + n) for n in range(40)][20:20 + len(columns)]  # U..Z, AA..AJ
    body = ""
    for n, row in enumerate([dict(zip(columns, columns)), *rows], 1):
        cells = "".join(
            f'<c r="{c}{n}" s="1"/>' if not row.get(k) else f'<c r="{c}{n}"><v>{row[k]}</v></c>' if k in ("PESO_NETO",) and n > 1
            else f'<c r="{c}{n}" t="inlineStr"><is><t>{row[k]}</t></is></c>' for c, k in zip(letters, columns))
        body += f'<row r="{n}">{cells}</row>'
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as book:
        book.writestr("xl/worksheets/sheet1.xml", f"<worksheet><sheetData>{body}</sheetData></worksheet>")
    return out.getvalue()


CO = xlsx([CO_ROW, {**CO_ROW, "NUMERO_FORMULARIO": "3202600002", "NIT_IMPORTADOR": "0", "NOMBRE_IMPORTADOR": "PERSONA NATURAL"},
           {**CO_ROW, "NUMERO_FORMULARIO": "3202600003", "CODIGO_PAIS_ORIGEN": "991", "NOMBRE_EXPORTADOR": ""}])


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name)
        self.path = str(self.dir / "t.sqlite")
        self.db = store.connect(self.path)
        self.addCleanup(self.db.close)

    def fill(self):
        peru_raw = dbf(COLUMNS, [ROW, HIDDEN, SOLE_TRADER])
        return (store.load(self.db, "GB", "uk", "uk1", uk.parse(io.BytesIO(UK))),
                store.load(self.db, "PE", "pe", "pe1", peru.parse(io.BytesIO(peru_raw))))


class Loading(Base):
    def test_counts_and_skips(self):
        gb, pe = self.fill()
        self.assertEqual((gb["records"], gb["skipped"]), (5, 2))
        self.assertEqual((pe["records"], pe["skipped"]), (1, 2))

    def test_individuals_are_left_out(self):
        self.fill()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM importers WHERE country='PE'").fetchone()[0], 1)

    def test_same_file_twice(self):
        self.fill()
        self.assertEqual(store.load(self.db, "GB", "again", "uk1", uk.parse(io.BytesIO(UK)))["status"], "already loaded")

    def test_overlapping_files_store_a_record_once(self):
        self.fill()
        raw = dbf(COLUMNS, [ROW, ROW[:2] + ["000009"] + ROW[3:]])
        self.assertEqual(store.load(self.db, "PE", "next week", "pe2", peru.parse(io.BytesIO(raw)))["records"], 1)

    def test_unknown_columns_are_named_in_the_error(self):
        with self.assertRaisesRegex(ValueError, "no column .*PART_NANDI.*it has: OTHER"):
            peru.parse(io.BytesIO(dbf([("OTHER", 40)], [["x"]])))

    def test_truncated_table_is_rejected(self):
        with self.assertRaises(ValueError):
            peru.parse(io.BytesIO(dbf(COLUMNS, [ROW, ROW])[:-60]))

    def test_unrecognised_file_leaves_nothing_behind(self):
        with self.assertRaises(ValueError):
            store.load(self.db, "GB", "empty", "x", uk.parse(io.BytesIO(b"\n")))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM sources").fetchone()[0], 0)

    def test_nine_digit_codes_get_their_leading_zero_back(self):
        self.fill()
        self.assertEqual([r[0] for r in self.db.execute("SELECT DISTINCT hs FROM records WHERE line<>''")], ["0901211000"])

    def test_hmrc_office_is_not_shown_as_an_address(self):
        for street in ("HM REVENUE AND CUSTOMS\tRUBY HOUSE", "HMRC DEFAULT ADDRESS\tRUBY HOUSE"):
            line = f"202602\t1\tFOREIGN SRL\t{street}\tABERDEEN\t\t\tAB10 1ZP\t09012100"
            row = next(uk.parse(io.BytesIO(line.encode())))
            self.assertEqual((row["address"], row["postcode"], row["key"]), (None, None, "FOREIGN SRL|AB101ZP"))
        row = next(uk.parse(io.BytesIO(b"202602\t1\tREAL LTD\tRUBY HOUSE\t1 ROAD\t\t\t\tM1 1AA\t09012100")))
        self.assertEqual(row["address"], "RUBY HOUSE, 1 ROAD")

    def test_impossible_date_is_skipped(self):
        raw = dbf(COLUMNS, [ROW, ROW[:3] + ["20261305"] + ROW[4:]])
        self.assertEqual([r is None for r in peru.parse(io.BytesIO(raw))], [False, True])


class Argentina(Base):
    def rows(self):
        return list(argentina.parse(io.BytesIO(AR)))

    def test_an_item_repeated_for_each_tax_counts_once(self):
        kept = [r for r in self.rows() if r]
        self.assertEqual([r["fob_usd"] for r in kept], [100.5, 20.0, 30.0])
        self.assertEqual(len({r["line"] for r in kept}), 3)

    def test_duty_and_vat_are_added_up_from_the_repeated_lines(self):
        first, second = [r for r in self.rows() if r][:2]
        self.assertEqual((first["duty_usd"], first["vat_usd"]), (1.5, 1.5))
        self.assertEqual((second["duty_usd"], second["vat_usd"]), (1.5, 0.0))

    def test_people_are_left_out_and_spellings_of_srl_agree(self):
        rows = self.rows()
        self.assertEqual(rows.count(None), 1)
        self.assertEqual({r["key"] for r in rows if r}, {"TOSTADORA SUR SRL"})

    def test_origin_codes(self):
        self.assertEqual([r["origin"] for r in self.rows() if r], ["IN", "IN", None])  # 253 is a free zone

    def test_which_names_count_as_organisations(self):
        for name in ("Q X Z S A", "INVENTADA S. A. U.", "INVENTADA SACIFIA", "INVENTADA S A (TORNILLOS Y TUE", "(OEASEG) INVENTADA", "PAPELERA INVENTADA"):
            self.assertTrue(argentina.organisation(name.encode()), name)
        for name in ("APELLIDO NOMBRE SALVADOR", "DE APELLIDO NOMBRE JOSE", "SACAPELLIDO NOMBRE", ""):
            self.assertIsNone(argentina.organisation(name.encode()), name)
        self.assertEqual(argentina.organisation(b"COMPA#IA DEL SUR"), "COMPA\u00d1IA DEL SUR")


class Colombia(Base):
    def test_supplier_and_cleaning(self):
        row, hidden, zone = colombia.parse(io.BytesIO(CO))
        self.assertIsNone(hidden)
        self.assertEqual((row["name"], row["address"], row["supplier"], row["origin"], row["goods"], row["hs"]),
                         ("COMPA\u00d1IA CAFETERA & CIA SAS", "CL 1 2 3, Antioquia", "MUMBAI COFFEE LTD", "IN", "CAFE TOSTADO", "0901211000"))
        self.assertEqual((row["fob_usd"], row["net_kg"], row["month"]), (2500.75, 90.0, "202610"))
        self.assertEqual((row["cif_usd"], row["duty_usd"], row["vat_usd"]), (2600.0, 260.0, 143.0))
        self.assertEqual((zone["origin"], zone["supplier"]), (None, None))

    def test_private_suppliers_are_not_named(self):
        for name, origin, hidden in (("APELLIDO OTRO NOMBRE SEGUNDO", "EC", True), ("APELLIDO OTRO NOMBRE SEGUNDO", "CN", False),
                                     ("ARROCERA APELLIDO OTRO", "EC", False), ("INVENTADA DEL SUR S.A.", "PE", False)):
            self.assertEqual(colombia.is_person(name, origin), hidden, (name, origin))

    def test_order_numbers_are_not_shown_as_goods(self):
        self.assertIsNone(colombia.product("DO 1078 PEDIDO CO260503. DECLARACION(1-1). CUMPLE CON REGLAMENTO"))
        self.assertIsNone(colombia.product(""))
        self.assertEqual(colombia.product("DO 1078. NOMBRE COMERCIAL: BLUSA"), "BLUSA")
        self.assertEqual(colombia.product("CAFE TOSTADO EN GRANO"), "CAFE TOSTADO EN GRANO")

    def test_older_country_codes_are_refused(self):
        raw = xlsx([{**CO_ROW, "FECHA_PRESENTACION": "20241231"}])
        with self.assertRaisesRegex(ValueError, "before January 2025"):
            list(colombia.parse(io.BytesIO(raw)))

    def test_missing_column_is_named(self):
        raw = xlsx([CO_ROW], tuple(c for c in CO_ROW if c != "NOMBRE_EXPORTADOR"))
        with self.assertRaisesRegex(ValueError, "no column NOMBRE_EXPORTADOR"):
            list(colombia.parse(io.BytesIO(raw)))

    def test_shared_text_and_cut_short_sheets_are_refused(self):
        for body in ('<row r="1"><c r="A1" t="s"><v>0</v></c></row>', '<row r="1"><c r="A1"><v>1</v></c>'):
            out = io.BytesIO()
            with zipfile.ZipFile(out, "w") as book:
                book.writestr("xl/worksheets/sheet1.xml", "<sheetData>" + body)
            with self.assertRaises(ValueError):
                list(colombia.parse(io.BytesIO(out.getvalue())))


class Revisions(Base):
    def test_a_revised_file_is_refused_instead_of_mixed_in(self):
        self.fill()
        with self.assertRaisesRegex(ValueError, "earlier version"):
            store.load(self.db, "GB", "uk", "uk2", uk.parse(io.BytesIO(UK)))

    def test_database_from_another_version_is_refused(self):
        path = str(self.dir / "old.sqlite")
        old = store.sqlite3.connect(path)
        old.execute("CREATE TABLE sources(id INTEGER)")
        old.close()
        with redirect_stderr(io.StringIO()) as err:
            self.assertEqual(main(["--db", path, "coverage"]), 1)
            self.assertEqual(main(["--db", path, "serve", "--port", "0"]), 1)
        self.assertEqual(err.getvalue().count("Load the downloaded files into a new database"), 2)


class Searching(Base):
    def test_six_digits_match_both_countries(self):
        self.fill()
        result = store.search(self.db, "0901.21")
        self.assertEqual(result["total"], 3)
        top = result["rows"][0]
        self.assertEqual((top["name"], top["months"], top["last_month"]), ("ACME COFFEE LTD", 2, "202602"))

    def test_peru_details(self):
        self.fill()
        row = store.search(self.db, "0901", "PE")["rows"][0]
        self.assertEqual((row["name"], row["origins"], row["goods"], row["fob_usd"]),
                         ("CAF\u00c9 PERUANO SAC", ["IN"], "CAFE TOSTADO", 1500.5))

    def test_origin_filter(self):
        self.fill()
        self.assertEqual(store.search(self.db, "0901", origin="in")["total"], 1)
        self.assertEqual(store.search(self.db, "0901", origin="CO")["total"], 0)
        with self.assertRaises(store.CodeError):
            store.search(self.db, "0901", origin="India")

    def test_ranking_allows_for_different_amounts_of_history(self):
        self.fill()  # two UK months and one Peruvian month
        rows = store.search(self.db, "090121")["rows"]
        self.assertEqual([(r["country"], r["months"], r["months_loaded"]) for r in rows],
                         [("GB", 2, 2), ("PE", 1, 1), ("GB", 1, 2)])

    def test_paging_keeps_the_total(self):
        self.fill()
        names = [store.search(self.db, "090121", limit=1, offset=n)["rows"][0]["name"] for n in range(3)]
        self.assertEqual(len(set(names)), 3)
        self.assertEqual(store.search(self.db, "090121", limit=1)["total"], 3)

    def test_coverage(self):
        self.fill()
        gb, pe = store.coverage(self.db)
        self.assertEqual((gb["importers"], gb["records"], gb["first_month"], gb["last_month"]), (2, 5, "202601", "202602"))
        self.assertEqual((pe["importers"], pe["records"]), (1, 1))

    def test_neighbouring_codes_do_not_match(self):
        self.fill()
        self.assertEqual(store.search(self.db, "0902")["total"], 0)
        self.assertEqual(store.search(self.db, "090111")["total"], 1)

    def test_bad_codes(self):
        for code in ("", "9", "090", "coffee", "09%", "٠٩", "090121100099"):
            with self.subTest(code), self.assertRaises(store.CodeError):
                store.clean_code(code)


class Web(Base):
    def get(self, path):
        server = ThreadingHTTPServer(("127.0.0.1", 0), web.handler(self.path))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{server.server_port}{path}", timeout=10) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as error:
            with error:
                return error.code, error.read().decode()
        finally:
            server.shutdown()
            server.server_close()

    def test_results_are_escaped(self):
        self.fill()
        status, html = self.get("/buyers?code=090121")
        self.assertEqual(status, 200)
        self.assertIn("ACME COFFEE LTD", html)
        self.assertIn("=EVIL &lt;b&gt;LTD", html)
        self.assertNotIn("<b>LTD", html)

    def test_bad_code_explains_itself(self):
        status, html = self.get("/buyers?code=%22%3E%3Cscript%3E")
        self.assertEqual(status, 400)
        self.assertIn("Enter a product code", html)
        self.assertNotIn("<script>", html)

    def test_csv_disarms_formulas(self):
        self.fill()
        status, text = self.get("/export.csv?code=090121")
        self.assertEqual(status, 200)
        self.assertIn("'=EVIL", text)
        self.assertEqual(len(text.strip().splitlines()), 4)

    def test_empty_database(self):
        self.assertIn("Nothing is loaded yet", self.get("/buyers")[1])
        self.assertIn("none yet", self.get("/")[1])
        self.assertEqual(self.get("/ideas?country=CO")[0], 200)


def seven_zip(name, content, crc=None):
    """A minimal .7z archive, laid out the way Eurostat's are."""
    packed = lzma.compress(content, lzma.FORMAT_RAW, filters=[{"id": lzma.FILTER_LZMA1, "dict_size": 1 << 16}])
    number = lambda n: b"\xc0" + n.to_bytes(2, "little") if n < 1 << 16 else b"\xe0" + n.to_bytes(3, "little")
    title = b"\0" + (name + "\0").encode("utf-16-le")
    header = (b"\x01\x04\x06\x00\x01\x09" + number(len(packed)) + b"\x00\x07\x0b\x01\x00\x01\x23\x03\x01\x01\x05"
              + b"\x5d" + (1 << 16).to_bytes(4, "little") + b"\x0c" + number(len(content)) + b"\x00\x08\x0a\x01"
              + (zlib.crc32(content) if crc is None else crc).to_bytes(4, "little")
              + b"\x00\x00\x05\x01\x11" + bytes([len(title)]) + title + b"\x00\x00")
    start = len(packed).to_bytes(8, "little") + len(header).to_bytes(8, "little") + zlib.crc32(header).to_bytes(4, "little")
    return sevenzip.MAGIC + b"\0\4" + zlib.crc32(start).to_bytes(4, "little") + start + packed + header


class SevenZip(unittest.TestCase):
    def test_reads_one_file(self):
        content = b"REPORTER,PARTNER\r\n" * 9000
        name, size, stream = sevenzip.open_single(io.BytesIO(seven_zip("full_202609.dat", content)))
        self.assertEqual((name, size, stream.read()), ("full_202609.dat", len(content), content))

    def test_damage_is_noticed(self):
        whole = seven_zip("a.dat", b"abc" * 9000)
        for broken in (whole[:-5], whole[:20], whole[:40]):
            with self.assertRaisesRegex(ValueError, "damaged|cut short"):
                sevenzip.open_single(io.BytesIO(broken))
        with self.assertRaisesRegex(ValueError, "checksum"):
            sevenzip.open_single(io.BytesIO(seven_zip("a.dat", b"abc" * 9000, crc=1)))[2].read()


DUTY_ROWS = ["code,kind,percent,start,end",
             "0901210010,full,8,2021-01-01,", "0901210090,full,0,2021-01-01,", "0901210010,lower,,2026-07-15,",
             "0901210010,lower,3,2023-06-19,", "0901210090,lower,3,2023-06-19,",
             "0901220000,full,8,2021-01-01,", "0901220000,lower,8,2021-01-01,",  # no lower in practice
             "0902100010,full,5,2021-01-01,", "0902100090,full,6,2021-01-01,", "0902100010,lower,0,2021-01-01,",
             "0902200000,full,,2021-01-01,", "0902200000,lower,0,2021-01-01,",  # a duty by weight
             "0903000000,full,6,2021-01-01,2026-09-30", "0903000000,full,4,2026-10-01,", "0903000000,lower,0,2021-01-01,",
             "6204000000,full,12,2005-01-01,", "6204000000,lower,9.6,2015-01-01,", "6204330000,full,10,2005-01-01,"]


class Duties(Base):
    def setUp(self):
        super().setUp()
        for place in ("GB", "EU"):
            (self.dir / duties.FILE.format(place)).write_text("\n".join(DUTY_ROWS))
        self.duties = duties.Duties(self.dir)

    def test_rates_of_a_code(self):
        for code, month, rates in (
                ("09012100", "202608", (0.08, 0.03)),  # the zero is another product's, and the weight-based lower rate is unknown
                ("09012200", "202608", None), ("09021000", "202608", None), ("09022000", "202608", None),
                ("09030000", "202609", (0.06, 0.0)), ("09030000", "202610", (0.04, 0.0)),
                ("62044200", "202609", (0.12, 0.096)), ("62043310", "202609", (0.1, 0.096)),  # rates set for a larger group
                ("99999999", "202609", None)):
            with self.subTest(code=code, month=month):
                self.assertEqual(self.duties.find("GB", code, month), rates)

    def test_missing_file_is_explained(self):
        (self.dir / duties.FILE.format("EU")).unlink()
        with self.assertRaisesRegex(ValueError, "duty_rates_EU.csv is missing. The fetch command"):
            duties.Duties(self.dir).find("EU", "09012100", "202609")

    def test_british_download(self):
        head = ("commodity__code,measure__type__id,measure__duty_expression,measure__effective_start_date,measure__effective_end_date,"
                "measure__geographical_area__id,measure__excluded_geographical_areas__ids\n")
        answers = {"measure__type__id=103": "0901210000,103,7.50%,2021-01-01,#NA,1011,#NA\n0901210000,103,0%,2021-01-01,#NA,1080,#NA\n",
                   "area__id=IN": "0901210000,142,0%,2026-07-15,2027-12-31,IN,#NA\n0901210000,122,1%,2026-07-15,#NA,IN,#NA\n",
                   "area__id=1060": "0901210000,142,2% + 3 GBP / 100 kg,2023-06-19,#NA,1060,#NA\n0902100000,142,1%,2023-06-19,#NA,1060,VN|IN\n"}

        def answer(url, timeout):
            return io.BytesIO((head + next(text for end, text in answers.items() if url.endswith(end))).encode())
        with mock.patch("urllib.request.urlopen", answer):
            duties.download("GB", self.dir)
        self.assertEqual((self.dir / "duty_rates_GB.csv").read_text().split("\n")[1:-1], [
            "0901210000,full,7.5,2021-01-01,", "0901210000,lower,0,2026-07-15,2027-12-31", "0901210000,lower,,2023-06-19,"])

    def test_european_download_adds_only_new_months(self):
        columns = ("Goods code", "Add code", "Order No.", "Start date", "End date", "Origin code", "Meas. type code", "Duty")
        rows = [dict(zip(columns, row)) for row in (
            ("6204000000", "", "", "01-01-2005", "", "1011", "103", "12.000 % "), ("6204000000", "", "", "01-01-2015", "31-12-2026", "2020", "142", "9.600 %"),
            ("6204000000", "", "091111", "01-01-2015", "", "2020", "142", "0.000 %"),  # a quota
            ("3004000000", "2500", "", "01-01-2005", "", "1011", "103", "0.000 %"),
            ("6204000000", "", "", "15-10-2026", "", "2020", "142", "1.000 %"), ("6204000000", "", "", "01-01-2015", "", "VN", "142", "0.000 %"))]
        folders = {duties.EU_LIBRARY: [("2025", "a"), ("2026", "b")], "b": [("09 - September", "x"), ("10 - October", "c")],
                   "c": [("Duties Export 01-99.xlsx", "x"), ("Duties Import 01-99.xlsx", "d")]}

        def answer(url, timeout):
            if "/rest/download/d" in url:
                return io.BytesIO(xlsx(rows, columns))
            items = next(items for folder, items in folders.items() if f"/spaces/{folder}/" in url)
            return io.BytesIO(json.dumps({"data": [{"name": name, "id": number} for name, number in items]}).encode())
        path = self.dir / "duty_rates_EU.csv"
        path.write_text("code,kind,percent,start,end\n0901210000,full,7.5,2026-09-01,2026-09-01\n")
        with mock.patch("urllib.request.urlopen", answer):
            duties.download("EU", self.dir, ["202506", "202609", "202610"])  # the library has nothing before July 2025
            with self.assertRaisesRegex(ValueError, "0 items called '2027'"):
                duties.download("EU", self.dir, ["202710"])
        self.assertEqual(path.read_text().split("\n")[1:-1], [
            "0901210000,full,7.5,2026-09-01,2026-09-01", "6204000000,full,12,2026-10-01,2026-10-01",
            "6204000000,lower,9.6,2026-10-01,2026-10-01", "3004000000,full,0,2026-10-01,2026-10-01"])


class Fetching(Base):
    def test_duty_rates_come_with_the_statistics(self):
        listing = "".join(f'<a href="/files?downfile=comext%2Ftariff_{m}.7z">' for m in (202608, 202609, 202610))
        with mock.patch.object(fetch.exchange, "download"), mock.patch.object(fetch.duties, "download") as download, mock.patch.object(
                fetch.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(listing.encode() if "dir=" in url else seven_zip("x.dat", b"x"))):
            got = list(fetch.fetch("EU-TARIFF", self.dir / "eu", pause=0))
        self.assertEqual(got[-1], ("duty_rates_EU.csv", "saved"))
        place, _, months = download.call_args.args
        self.assertEqual((place, sorted(months)), ("EU", ["202608", "202609"]))

    def test_eurostat_files_and_exchange_rates(self):
        listing = "".join(f'<a href="/files?sort=1&amp;downfile=comext%2Ffull_v2_{m}.7z">' for m in (202608, 202609, 202610, 202552))
        rates = {"value": {"0": 0.8, "1": 0.75, "2": 1.2, "3": 1.5}, "dimension": {
            "currency": {"category": {"index": {"GBP": 0, "USD": 1}}}, "time": {"category": {"index": {"2026-08": 0, "2026-09": 1}}}}}

        def answer(url, timeout):
            text = json.dumps(rates).encode() if "ert_bil" in url else listing.encode() if "dir=" in url else seven_zip("x.dat", b"x")
            return io.BytesIO(text)
        with mock.patch.object(fetch.urllib.request, "urlopen", answer):
            got = list(fetch.fetch("EU-STATS", self.dir / "eu", latest=1, pause=0))
        self.assertEqual([name for name, _ in got], ["exchange_rates.csv", "full_v2_202609.7z"])  # 202610 is still incomplete
        saved = exchange.read(self.dir / "eu")
        self.assertEqual((saved.usd("EUR", "202609"), saved.usd("GBP", "202608")), (1.5, 1.5))

    def test_newest_month_may_not_be_published_yet(self):
        good = io.BytesIO()
        with zipfile.ZipFile(good, "w") as archive:
            archive.writestr("impo_202611.lst", "x")
        page = b"".join(b'<a href="download.aspx?filename=%s.zip">' % m for m in (b"202610", b"202611", b"202612"))

        def run(bad):
            def answer(url, timeout):
                return io.BytesIO(page if url.endswith(".asp") else b"BL55 2026-12-26" if bad in url else good.getvalue())
            with mock.patch("urllib.request.urlopen", answer):
                return dict(fetch.fetch("AR", self.dir / bad, latest=1, pause=0))
        self.assertEqual({k: v[:5] for k, v in run("202612").items()}, {"202612.zip": "not p", "202611.zip": "saved"})
        with self.assertRaisesRegex(ValueError, "not a complete zip"), mock.patch.dict(
                fetch.PAGES, AR=(*fetch.PAGES["AR"][:3], 3)):
            def answer(url, timeout):
                return io.BytesIO(page if url.endswith(".asp") else b"BL55" if "202611" in url else good.getvalue())
            with mock.patch("urllib.request.urlopen", answer):
                list(fetch.fetch("AR", self.dir / "later", pause=0))

    def test_only_new_import_files_are_saved(self):
        site, folder = self.dir / "site", self.dir / "files"
        (site / "a").mkdir(parents=True)
        for name in ("ma07131226.zip", "ma14201226.zip"):
            with zipfile.ZipFile(site / "a" / name, "w") as archive:
                archive.writestr("x.dbf", "x")
        # Backslashes, and the export (x) and other (mam) files, as on the real page.
        (site / "page.htm").write_text("".join(
            f'<a href="\\a\\{n}.zip">f</a>' for n in ("ma07131226", "ma14201226", "mam14201226", "x14201226")))

        class Quiet(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(site)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        page = f"http://127.0.0.1:{server.server_port}/page.htm"
        with mock.patch.dict(fetch.PAGES, PE=((page,), *fetch.PAGES["PE"][1:])):
            first = dict(fetch.fetch("PE", folder, pause=0))
            second = dict(fetch.fetch("PE", folder, pause=0))
            newest = list(fetch.fetch("PE", self.dir / "other", latest=1, pause=0))
        self.assertEqual(sorted(first), ["ma07131226.zip", "ma14201226.zip"])
        self.assertEqual(set(second.values()), {"already saved"})
        self.assertEqual([name for name, _ in newest], ["ma14201226.zip"])
        self.assertEqual(sorted(p.name for p in folder.iterdir()), sorted(first))


class Market(Base):
    """Colombia: 2 kinds of coffee from India and China. Peru: Indian coffee only."""

    def setUp(self):
        super().setUp()
        def row(number, origin, fob, duty, supplier, hs="901211000"):
            return {**CO_ROW, "NUMERO_FORMULARIO": str(number), "CODIGO_PAIS_ORIGEN": origin, "VALOR_FOB_USD": str(fob),
                    "VALOR_CIF_USD": str(fob * 1.25), "TOTAL_LIQUIDADO_ARANCEL": str(duty * 4000), "TOTAL_LIQUIDADO_IVA": "0",
                    "PESO_NETO": "100.0", "NOMBRE_EXPORTADOR": supplier, "SUBPARTIDA_ARANCELARIA": hs}
        rows = [row(1, "356", 40000, 5000, "MUMBAI COFFEE LTD"), row(2, "156", 960000, 0, "SHANGHAI BEANS LTD"),
                row(3, "156", 500000, 31250, "SHANGHAI BEANS LTD", "8517130000")]
        store.load(self.db, "CO", "co", "co1", colombia.parse(io.BytesIO(xlsx(rows))))
        peru_row = ROW[:10] + ["90000", "300"] + ROW[12:]
        store.load(self.db, "PE", "pe", "pe1", peru.parse(io.BytesIO(dbf(COLUMNS, [peru_row]))))

    def add_uk(self, *lines, month="202610", name="uk"):
        rates = exchange.Rates({("GBP", "202609"): 1.5, ("GBP", "202610"): 1.25})
        text = "cooalpha,codalpha,comcode,statreg,eligibility,use,perref,statvalue,netmass,suppunit\n" + "".join(
            f"{origin},{origin},09012100,{regime},{eligible},{use},{month},{value},10,0\n"
            for origin, regime, eligible, use, value in lines)
        return store.load_statistics(self.db, "GB-STATS", name, name, uk_statistics.parse(io.BytesIO(text.encode()), rates, self.duties()))

    def duties(self):
        """Coffee: 8% in full. The lower rate is 0% in the UK and 3% in the EU."""
        for place, lower in (("GB", 0), ("EU", 3)):
            (self.dir / duties.FILE.format(place)).write_text(
                f"code,kind,percent,start,end\n0901000000,full,8,2021-01-01,\n0901000000,lower,{lower},2021-01-01,\n")
        return duties.Duties(self.dir)

    def test_report(self):
        colombian, peruvian = market.report(self.db, "0901")["markets"]
        self.assertEqual((colombian["country"], colombian["per_month"], colombian["room"]), ("CO", 1_000_000, 960_000))
        mine, other = colombian["home"], colombian["origins"][0]
        self.assertEqual((mine["rank"], mine["share"], mine["price"]), (2, 0.04, 400.0))
        self.assertEqual((mine["duty_rate"], mine["free"], other["duty_rate"], other["free"]), (0.1, 0.0, 0.0, 1.0))
        buyers, suppliers = market.companies(self.db, "0901", "CO")
        self.assertEqual([s["name"] for s in suppliers], ["SHANGHAI BEANS LTD", "MUMBAI COFFEE LTD"])
        self.assertEqual((buyers[0]["usd"], buyers[0]["home_usd"]), (1_000_000, 40_000))
        self.assertEqual((peruvian["home"]["share"], peruvian["room"]), (1.0, 0.0))
        self.assertAlmostEqual(peruvian["per_month"], 90000 * 30.44 / 7)  # one weekly file
        self.assertEqual(market.report(self.db, "0901210000")["code"], "090121")

    def test_uk_statistics(self):
        result = self.add_uk(("IN", 1, "e5", "u30", 600), ("IN", 1, "e5", "u11", 200), ("IN", 2, "e5", "u11", 100),
                             ("IN", 1, "e1", "u11", 100), ("XS", 1, "e3", "u10", 3000),
                             ("GB", 1, "e1", "u11", 9999), ("CN", 1, "e1", "u11", "x"))
        self.assertEqual((result["records"], result["skipped"]), (6, 1))
        british = next(m for m in market.report(self.db, "0901")["markets"] if m["country"] == "GB")
        self.assertEqual((british["per_month"], british["origins"][0]["origin"], british["buyers"]), (5000, "RS", 0))  # GB left out
        self.assertEqual((british["home"]["free"], british["home"]["missed"]), (0.6, 0.25))  # processing owes no duty
        html = market_pages.market_page(self.db, "0901", "GB")[1]
        self.assertIn("Where a lower rate was available, 25.0% of Indian goods paid the full rate anyway.", html)
        self.assertNotIn("names are not published", html)  # it does, in another file
        self.assertIn('href="/savings?country=GB"', html)

    def test_missed_savings(self):
        self.assertIn("Nothing to show yet", market_pages.savings_page(self.db)[1])
        self.add_uk(("IN", 1, "e5", "u30", 600), ("IN", 1, "e5", "u11", 200), ("CN", 1, "e5", "u11", 900), ("IN", 1, "e1", "u11", 70))
        total, products_ = market.savings(self.db)["GB"]
        self.assertEqual((total["lower"], total["missed"], total["share"], total["rated"]), (1000, 250, 0.25, 1))
        self.assertEqual([(p["code"], round(p["extra"], 6)) for p in products_], [("090121", 20)])  # 8% of $250
        html = market_pages.savings_page(self.db, "GB")[1]
        for text in ("From 2026-10 to 2026-10, Indian goods worth $1,000 a month could have entered at a lower duty. 25.0% of them, worth $250, paid the full",
                     "about $20 a month in extra duty", 'href="/?q=090121&amp;country=GB"', "one year from the import date", ">8.0%</td>"):
            self.assertIn(text, html)
        self.assertNotIn("may not qualify", html)
        everywhere = market_pages.savings_page(self.db, "<b>")[1]
        self.assertIn('href="/savings?country=GB"', everywhere)
        self.assertNotIn("<b>", everywhere)

    def test_missed_savings_across_the_eu(self):
        rates = exchange.Rates({("EUR", "202609"): 1.0})
        text = "REPORTER,PARTNER,PRODUCT,STAT_PROCEDURE,ELIGIBILITY,IMPORT_REGIME,PERIOD,VALUE_EUR\r\n" + "".join(
            f"{country},IN,{code},1,E2,U11,202609,{value}\r\n" for country, code, value in (
                ("DE", "09012100", 100), ("FR", "09012100", 300), ("FR", "12345678", 1000)))
        store.load_statistics(self.db, "EU-TARIFF", "t", "t", eu_statistics.parse_tariff(io.BytesIO(text.encode()), rates, self.duties()))
        found = market.savings(self.db)
        self.assertEqual({place: round(total["extra"], 6) for place, (total, _) in found.items()}, {"DE": 5, "FR": 15, "EU": 20})
        self.assertEqual([(p["code"], p["extra"] is None) for p in found["FR"][1]], [("090121", False), ("123456", True)])
        self.assertAlmostEqual(found["EU"][0]["rated"], 400 / 1400)
        html = market_pages.savings_page(self.db, "EU")[1]
        for text in ("All EU countries</h2>", "known for 28.6% of these goods", "GSP scheme", "may not qualify", 'href="/?q=090121"'):
            self.assertIn(text, html)

    def test_months_of_statistics_add_up_once(self):
        self.add_uk(("IN", 1, "e1", "u10", 1000))
        self.add_uk(("IN", 1, "e1", "u10", 3000), month="202609", name="september")
        again = self.add_uk(("IN", 1, "e1", "u10", 1000), name="the same month in a yearly file")
        self.assertEqual(again["status"], "month already loaded")
        british = next(m for m in market.report(self.db, "0901")["markets"] if m["country"] == "GB")
        self.assertEqual(british["per_month"], (1000 * 1.25 + 3000 * 1.5) / 2)
        self.assertEqual(market.periods(self.db)["GB"], ("202609", "202610", 2))
        with self.assertRaisesRegex(ValueError, "no GBP exchange rate for 202611"):
            self.add_uk(("IN", 1, "e1", "u10", 1), month="202611", name="november")

    def test_eu_statistics(self):
        rates = exchange.Rates({("EUR", "202609"): 1.5, ("EUR", "202610"): 1.5})
        head = "REPORTER,PARTNER,TRADE_TYPE,PRODUCT_NC,FLOW,PERIOD,VALUE_EUR,QUANTITY_KG\r\n"
        inside = "".join(f"{c},{'FR' if c != 'FR' else 'DE'},I,09012100,1,202609,200,20\r\n" for c in store.EU)
        outside = ("DE,IN,E,09012100,1,202609,1000,10\r\n" "DE,IN,E,09012900,1,202609,50,0\r\n"
                   "DE,IN,E,09012100,2,202609,7777,10\r\n"  # an export
                   "DE,QW,E,09012100,1,202609,100,5\r\n" "DE,IN,E,09XXXXXX,1,202609,5,5\r\n" "DE,IN,E,TOTAL,1,202609,9,9\r\n"
                   "DE,IN\r\n")
        rows = lambda text: eu_statistics.parse(io.BytesIO((head + text).encode()), rates)
        result = store.load_statistics(self.db, "EU-STATS", "eu", "eu", rows(inside + outside))
        self.assertEqual((result["records"], result["skipped"]), (27 + 3, 1))
        head_tariff = "REPORTER,PARTNER,PRODUCT,STAT_PROCEDURE,ELIGIBILITY,IMPORT_REGIME,PERIOD,VALUE_EUR\r\n"
        taxed = ("DE,IN,09012100,1,E2,U21,202609,600\r\n" "DE,IN,09012100,1,E2,U11,202609,200\r\n"
                 "DE,IN,09012100,1,E1,U10,202609,200\r\n" "DE,IN,09012100,1,_Z,_Z,202609,50\r\n")
        store.load_statistics(self.db, "EU-TARIFF", "t", "t", eu_statistics.parse_tariff(
            io.BytesIO((head_tariff + taxed).encode()), rates, self.duties()))
        german = next(m for m in market.report(self.db, "090121")["markets"] if m["country"] == "DE")
        self.assertEqual([(o["origin"], o["usd"]) for o in german["origins"]], [("IN", 1500), ("FR", 300), ("", 150)])
        self.assertEqual((german["home"]["price"], german["home"]["free"], german["home"]["missed"]), (150, 0.2, 0.25))
        self.assertEqual(market.periods(self.db)["DE"], ("202609", "202609", 1))
        html = market_pages.market_page(self.db, "090121", "DE")[1]
        for text in ("names are not published", "Number 2, sent from there", "may be made elsewhere"):
            self.assertIn(text, html)
        with self.assertRaisesRegex(ValueError, "still missing for .*FR"):  # the newest file comes without trade inside the EU
            store.load_statistics(self.db, "EU-STATS", "new", "new", rows(outside.replace("202609", "202610")))
        german = next(m for m in market.report(self.db, "090121")["markets"] if m["country"] == "DE")
        self.assertEqual(german["home"]["usd"], 1500)  # nothing of the refused file was kept

    def test_long_lists_of_markets_are_shortened(self):
        markets = [{"country": c, "per_month": 9.0, "room": 9.0, "home": None, "buyers": 0} for c in store.EU]
        short = market_pages.markets_table(markets, "0901", markets[20], False)
        self.assertEqual(short.count("<tr>"), 1 + 10 + 1)  # headings, the first ten and the chosen country
        self.assertIn("Show all 27 countries", short)
        everything = market_pages.markets_table(markets, "0901", markets[20], True)
        self.assertEqual((everything.count("<tr>"), "Show all" in everything), (28, False))

    def test_ideas_need_more_proof_when_many_countries_are_loaded(self):
        self.assertEqual([market.proof_needed(n) for n in (3, 31)], [1, 3])

    def test_importer_lists_do_not_disturb_statistics(self):
        self.add_uk(("IN", 1, "e1", "u10", 1000))
        store.load(self.db, "GB", "names", "names", uk.parse(io.BytesIO(UK)))
        british = next(m for m in market.report(self.db, "0901")["markets"] if m["country"] == "GB")
        self.assertEqual((british["per_month"], british["buyers"]), (1250, 2))
        self.assertEqual([c["country"] for c in store.coverage(self.db)], ["CO", "GB", "PE"])

    def test_ideas_need_a_big_market_and_proof_elsewhere(self):
        found = market.ideas(self.db, "CO")
        self.assertEqual([(i["code"], [p["country"] for p in i["proven"]]) for i in found], [("090121", ["PE"])])
        self.assertEqual(market.ideas(self.db, "PE"), [])

    def test_reloading_keeps_totals_right(self):
        store.load(self.db, "PE", "pe2", "pe2", peru.parse(io.BytesIO(dbf(COLUMNS, [ROW[:2] + ["000009"] + ROW[3:]]))))
        total = self.db.execute("SELECT SUM(usd) FROM trade WHERE country='PE'").fetchone()[0]
        self.assertEqual(total, 91500.5)

    def test_product_search(self):
        self.assertEqual([p["code"] for p in products.find(self.db, "roasted coffees")], ["090121"])
        with mock.patch.object(products, "table", return_value={"090121": "Widgets (excl. gadgets)"}):
            self.assertEqual(len(products.find(self.db, "widget")), 1)
            self.assertEqual(products.find(self.db, "gadget"), [])
        self.assertEqual([p["code"] for p in products.find(self.db, "phones")], ["851713"])

    def test_pages(self):
        status, html = market_pages.market_page(self.db, "0901")
        self.assertEqual(status, 200)
        for text in ("India is number 2 with 4.0%, behind China (96.0%).", "SHANGHAI BEANS LTD", "Before you ship",
                     "Indian goods paid 10.0% duty; goods from China paid 0%.", 'country=CO#detail" aria-current=true'):
            self.assertIn(text, html)
        peruvian = market_pages.market_page(self.db, "0901210000", "PE")[1]
        for text in ("India is the largest source with 100.0%.", "Only the first 6 digits", 'country=PE#detail" aria-current=true'):
            self.assertIn(text, peruvian)
        self.assertIn('href="/?q=090121"', market_pages.market_page(self.db, "coffee")[1])
        self.assertIn("No product found", market_pages.market_page(self.db, "zzz")[1])
        self.assertEqual(market_pages.market_page(self.db, "09")[0], 400)
        self.assertIn("&lt;b&gt;x", market_pages.market_page(self.db, "<b>x")[1])
        self.assertNotIn("<b>x", market_pages.market_page(self.db, "<b>x")[1])
        self.assertIn("Peru, 100.0% of its imports</td>", market_pages.ideas_page(self.db, "CO")[1])


class NewCountriesOnThePage(Base):
    def test_supplier_is_shown_and_exported(self):
        store.load(self.db, "CO", "co", "co1", colombia.parse(io.BytesIO(CO)))
        store.load(self.db, "AR", "ar", "ar1", argentina.parse(io.BytesIO(AR)))
        status, html = web.page(self.db, "0901", "", "", 0)
        self.assertEqual(status, 200)
        self.assertIn(">MUMBAI COFFEE LTD</td>", html)
        self.assertNotIn("No UK address", html)
        header, *rows = web.export(self.db, "0901", "CO", "").splitlines()
        self.assertIn("top_suppliers", header)
        self.assertIn("MUMBAI COFFEE LTD", rows[0])


class CommandLine(Base):
    def test_seven_zip_load_with_since(self):
        (self.dir / "exchange_rates.csv").write_text("currency,month,usd\nEUR,202608,1\nEUR,202609,1\n")
        head = "REPORTER,PARTNER,PRODUCT,STAT_PROCEDURE,ELIGIBILITY,IMPORT_REGIME,PERIOD,VALUE_EUR\r\n"
        for month in ("202608", "202609"):
            (self.dir / f"tariff_{month}.7z").write_bytes(
                seven_zip(f"tariff_{month}.dat", (head + f"DE,IN,09012100,1,E1,U10,{month},5\r\n").encode()))
        out = io.StringIO()
        with redirect_stdout(out):
            code = main(["--db", str(self.dir / "s.sqlite"), "load", "EU-TARIFF", "--since", "202609",
                         *map(str, sorted(self.dir.glob("tariff_*.7z")))])
        self.assertEqual(code, 0)
        self.assertIn("tariff_202608.dat: left out, before 202609", out.getvalue())
        self.assertIn("tariff_202609.dat: loaded, 1 records", out.getvalue())

    def test_zip_load_then_search(self):
        path = self.dir / "importers.zip"
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr("importers2602.txt", UK)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(main(["--db", self.path, "load", "GB", str(path)]), 0)
            self.assertEqual(main(["--db", self.path, "search", "0901"]), 0)
        self.assertIn("2 importers of 0901", out.getvalue())

    def test_errors_exit_with_1(self):
        with redirect_stderr(io.StringIO()) as err:
            self.assertEqual(main(["--db", self.path, "search", "coffee"]), 1)
        self.assertIn("Enter a product code", err.getvalue())


if __name__ == "__main__":
    unittest.main()
