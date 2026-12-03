import base64
import importlib.util
import sys
import types
import unittest
from io import BytesIO
from pathlib import Path

from openpyxl import Workbook


# Load the API with a minimal Frappe stub so the XLSX parser can be tested
# independently of a running Frappe bench/database.
frappe_stub = types.ModuleType("frappe")
frappe_stub.whitelist = lambda *args, **kwargs: (lambda fn: fn)
frappe_stub.throw = lambda message, *args, **kwargs: (_ for _ in ()).throw(ValueError(message))
utils_stub = types.ModuleType("frappe.utils")
utils_stub.getdate = lambda value: value
utils_stub.today = lambda: "2026-12-03"
frappe_stub.utils = utils_stub
sys.modules.setdefault("frappe", frappe_stub)
sys.modules.setdefault("frappe.utils", utils_stub)

api_path = Path(__file__).resolve().parents[1] / "company_crm" / "api.py"
spec = importlib.util.spec_from_file_location("company_crm_test_api", api_path)
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


def make_workbook(rows):
    workbook = Workbook()
    sheet = workbook.active
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


class TestXlsxImportParser(unittest.TestCase):
    def test_reads_headers_rows_and_excel_dates(self):
        content = make_workbook([
            ["customer_name", "customer_type", "customer_group", "territory", "invoice_date"],
            ["Acme Ltd", "Company", "All Customer Groups", "All Territories", "2026-12-03"],
        ])
        headers, rows = api._parse_import_xlsx(content)
        self.assertEqual(headers[0], "customer_name")
        self.assertEqual(rows[0]["customer_name"], "Acme Ltd")
        self.assertTrue(rows[0]["invoice_date"].startswith("2026-12-03"))

    def test_rejects_invalid_base64_or_workbook(self):
        with self.assertRaises(ValueError):
            api._parse_import_xlsx("not-valid-base64!")

    def test_rejects_duplicate_headers(self):
        content = make_workbook([["customer_name", "customer_name"], ["A", "B"]])
        with self.assertRaises(ValueError):
            api._parse_import_xlsx(content)

    def test_rejects_more_than_500_rows(self):
        rows = [["customer_name"]]
        rows.extend([[f"Customer {number}"] for number in range(501)])
        content = make_workbook(rows)
        with self.assertRaises(ValueError):
            api._parse_import_xlsx(content)


if __name__ == "__main__":
    unittest.main()
