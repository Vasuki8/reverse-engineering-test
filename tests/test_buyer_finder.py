"""Run with: python -m unittest. All names below are invented."""
import io
import struct
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import zipfile
from contextlib import redirect_stderr, redirect_stdout
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
from unittest import mock

from buyer_finder import fetch, peru, store, uk, web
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
           ("FOB_DOLPOL", 14), ("PESO_NETO", 14)]
ROW = ["118", "26", "000001", "20261105", "20123456789", "CAF\u00c9 PERUANO SAC", "IN", "1", "901211000",
       "CAFE  TOSTADO", "1500.50", "300"]
HIDDEN = ["118", "26", "000002", "20261105", "No Disponible", "No Disponible - Ley  29733", "IN", "1", "901211000",
          "X", "5", "1"]
SOLE_TRADER = ["118", "26", "000003", "20261105", "10123456789", "PRIVATE PERSON", "IN", "1", "901211000", "X", "5", "1"]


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
        return (store.load(self.db, "GB", "uk", UK, uk.parse(UK)),
                store.load(self.db, "PE", "pe", peru_raw, peru.parse(peru_raw)))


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
        self.assertEqual(store.load(self.db, "GB", "again", UK, uk.parse(UK))["status"], "already loaded")

    def test_overlapping_files_store_a_record_once(self):
        self.fill()
        raw = dbf(COLUMNS, [ROW, ROW[:2] + ["000009"] + ROW[3:]])
        self.assertEqual(store.load(self.db, "PE", "next week", raw, peru.parse(raw))["records"], 1)

    def test_unknown_columns_are_named_in_the_error(self):
        with self.assertRaisesRegex(ValueError, "no column .*PART_NANDI.*it has: OTHER"):
            peru.parse(dbf([("OTHER", 40)], [["x"]]))

    def test_truncated_table_is_rejected(self):
        with self.assertRaises(ValueError):
            peru.parse(dbf(COLUMNS, [ROW, ROW])[:-60])

    def test_unrecognised_file_leaves_nothing_behind(self):
        with self.assertRaises(ValueError):
            store.load(self.db, "GB", "empty", b"\n", uk.parse(b"\n"))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM sources").fetchone()[0], 0)

    def test_nine_digit_codes_get_their_leading_zero_back(self):
        self.fill()
        self.assertEqual([r[0] for r in self.db.execute("SELECT DISTINCT hs FROM records WHERE line<>''")], ["0901211000"])

    def test_hmrc_office_is_not_shown_as_an_address(self):
        for street in ("HM REVENUE AND CUSTOMS\tRUBY HOUSE", "HMRC DEFAULT ADDRESS\tRUBY HOUSE"):
            row = next(uk.parse(f"202602\t1\tFOREIGN SRL\t{street}\tABERDEEN\t\t\tAB10 1ZP\t09012100".encode()))
            self.assertEqual((row["address"], row["postcode"], row["key"]), (None, None, "FOREIGN SRL|AB101ZP"))
        row = next(uk.parse(b"202602\t1\tREAL LTD\tRUBY HOUSE\t1 ROAD\t\t\t\tM1 1AA\t09012100"))
        self.assertEqual(row["address"], "RUBY HOUSE, 1 ROAD")

    def test_impossible_date_is_skipped(self):
        raw = dbf(COLUMNS, [ROW, ROW[:3] + ["20261305"] + ROW[4:]])
        self.assertEqual([r is None for r in peru.parse(raw)], [False, True])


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
        status, html = self.get("/?code=090121")
        self.assertEqual(status, 200)
        self.assertIn("ACME COFFEE LTD", html)
        self.assertIn("=EVIL &lt;b&gt;LTD", html)
        self.assertNotIn("<b>LTD", html)

    def test_bad_code_explains_itself(self):
        status, html = self.get("/?code=%22%3E%3Cscript%3E")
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
        self.assertIn("Nothing is loaded yet", self.get("/")[1])


class Fetching(Base):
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
        with mock.patch.dict(fetch.PAGES, PE=(page, fetch.PAGES["PE"][1])):
            first = dict(fetch.fetch("PE", folder, pause=0))
            second = dict(fetch.fetch("PE", folder, pause=0))
        self.assertEqual(sorted(first), ["ma07131226.zip", "ma14201226.zip"])
        self.assertEqual(set(second.values()), {"already saved"})
        self.assertEqual(sorted(p.name for p in folder.iterdir()), sorted(first))


class CommandLine(Base):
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
