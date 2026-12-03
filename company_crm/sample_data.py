"""Idempotent SAMPLE/DEMO loader for CRM Project.

Run: bench --site <site> execute company_crm.sample_data.load   (or dashboard button, System Manager)
Creates only NEW records flagged is_demo; existing records are never edited or deleted.
Stage owners are fictional names stored as text (no User/Employee accounts are created).
Dates, days-in-stage and health are computed from real dates, nothing is hardcoded.
"""
import frappe
from frappe.utils import add_days, getdate, now_datetime, today

from company_crm.company_crm.doctype.crm_project.crm_project import recalculate
from company_crm.install import DEFAULT_STAGES

OWNERS = {1: "Rohan Patil", 2: "Karan Desai", 3: "Priya Nair", 4: "Rohan Patil", 5: "Rohan Patil", 6: "Arjun Mehta",
          7: "Neha Shah", 8: "Neha Shah", 9: "Karan Desai", 10: "Vikram Joshi", 11: "Aditi Rao"}
CUSTOMERS = {"ABC Traders": "Mumbai", "Nova Manufacturing": "Pune", "Bright Retail Solutions": "Bengaluru",
             "Zenith Foods": "Mumbai", "Bluewave Technologies": "Hyderabad", "Sharma Steels": "Delhi",
             "Mehta Exports": "Ahmedabad", "Patel Pharma": "Vadodara", "Kiran Textiles": "Surat"}
# (project, customer, current stage (0 = completed), days in stage, planned days for that stage, waiting on, follow-up note)
PROJECTS = [
    ("Excel Integration", "ABC Traders", 4, 9, 3, "Customer UAT access", "Customer has not shared UAT server access; reminders sent."),
    ("Invoice Print TDL", "Kiran Textiles", 8, 12, 5, "Customer payment approval", "Invoice is with the customer's accounts team."),
    ("GST Reports", "Mehta Exports", 7, 6, 4, "Customer signoff", "Signoff form is with the customer director."),
    ("ERP Implementation", "Nova Manufacturing", 6, 5, 3, "Customer confirmation", "Closure checklist awaiting confirmation."),
    ("Retail Billing Setup", "Bright Retail Solutions", 3, 4, 3, None, "Extra test cases added."),
    ("Payroll TDL", "Sharma Steels", 5, 2, 3, None, None),
    ("Barcode Module", "Patel Pharma", 2, 3, 5, None, None),
    ("Inventory Automation", "Zenith Foods", 1, 1, 3, None, None),
    ("CRM Integration", "Bluewave Technologies", 10, 2, 3, None, None),
    ("Stock Valuation TDL", "Sharma Steels", 3, 1, 3, None, None),
    ("Batch Tracking", "Patel Pharma", 4, 1, 3, None, None),
    ("Dispatch Challan TDL", "Kiran Textiles", 9, 2, 3, None, None),
    ("Tally Migration", "ABC Traders", 0, 0, 0, None, None),
]


def _customer(name, city):
    existing = frappe.db.get_value("Customer", {"customer_name": name})
    if existing:
        return existing
    group = frappe.db.get_single_value("Selling Settings", "customer_group") or frappe.db.get_value("Customer Group", {"is_group": 0})
    terr = frappe.db.get_single_value("Selling Settings", "territory") or frappe.db.get_value("Territory", {"is_group": 0})
    doc = frappe.get_doc({"doctype": "Customer", "customer_name": name, "customer_type": "Company",
                          "customer_group": group, "territory": terr,
                          "customer_details": f"SAMPLE/DEMO customer (fictional). City: {city}."})
    doc.insert(ignore_permissions=True)
    return doc.name


def load():
    template = {i: d for i, (_n, d) in enumerate(DEFAULT_STAGES, 1)}
    created, skipped = [], []
    for pname, cust, cur, days, pdays, waiting, note in PROJECTS:
        customer_name = frappe.db.get_value("Customer", {"customer_name": cust})
        if customer_name and frappe.db.exists("CRM Project", {"customer": customer_name, "project_name": pname}):
            skipped.append(pname)
            continue
        customer = _customer(cust, CUSTOMERS[cust])
        planned = dict(template)
        if cur:
            planned[cur] = pdays
        stop = cur if cur else 12  # stages before this one are closed
        start = add_days(today(), -(days + sum(planned[n] for n in range(1, stop) if n <= 11)) if cur
                         else -(20 + sum(planned.values())))
        total = sum(planned.values())
        doc = frappe.get_doc({
            "doctype": "CRM Project", "customer": customer, "project_name": pname, "is_demo": 1,
            "description": f"SAMPLE/DEMO project: {pname} for {cust}.",
            "scope": "SAMPLE/DEMO scope - fictional data for demonstration.",
            "start_date": start, "expected_completion": add_days(start, total), "priority": "Medium",
            "notes": "SAMPLE/DEMO record", "delay_reason": note,
            "stages": ([{"stage_no": cur, "planned_days": pdays}] if cur else []),
        })
        doc.insert(ignore_permissions=True)
        cursor = getdate(start)
        for row in sorted(doc.stages, key=lambda r: r.stage_no):
            n = row.stage_no
            p = planned[n]
            vals = {"owner_name": OWNERS[n], "planned_days": p, "start_date": None, "completed_on": None,
                    "approved_by": None, "waiting_on": None, "completion_notes": None,
                    "due_date": add_days(cursor, p)}
            if cur == 0 or n < cur:
                vals.update(status="Closed", start_date=cursor, completed_on=add_days(cursor, p),
                            approved_by="Administrator", completion_notes="SAMPLE/DEMO closure")
            elif n == cur:
                vals.update(status="In Progress", start_date=cursor, waiting_on=waiting)
            else:
                vals.update(status="Locked")
            frappe.db.set_value("CRM Project Stage", row.name, vals, update_modified=False)
            if vals["status"] == "Closed":
                closed_at = f"{add_days(cursor, p)} 12:00:00"
                frappe.get_doc({"doctype": "CRM Notification Log", "project": doc.name, "stage_no": n,
                                "status": "Demo", "sent_on": closed_at, "recipients": "",
                                "error": "SAMPLE/DEMO record - no email was sent."}).insert(ignore_permissions=True)
            cursor = add_days(cursor, p)
            cursor = getdate(cursor)
        if cur == 0:
            frappe.db.set_value("CRM Project", doc.name, {"handover_date": cursor, "handover_by": "Administrator"},
                                update_modified=False)
        if note:
            doc.add_comment("Comment", f"Follow-up: {note}")
        recalculate(doc.name)
        created.append(pname)
    frappe.db.commit()
    return {"created": created, "already_existed": skipped}
