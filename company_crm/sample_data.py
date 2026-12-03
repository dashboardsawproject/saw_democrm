"""Idempotent SAMPLE/DEMO loader for CRM Project.

Creates clearly-prefixed demo Customers and demo CRM Projects only.
Never attaches demo projects to an existing ordinary Customer record.
Stage owners are fictional display names; no User/Employee accounts are created.
"""
import frappe
from frappe.utils import add_days, getdate, today

from company_crm.company_crm.doctype.crm_project.crm_project import recalculate
from company_crm.install import DEFAULT_STAGES

OWNERS = {1: "Rohan Patil", 2: "Karan Desai", 3: "Priya Nair", 4: "Rohan Patil", 5: "Rohan Patil", 6: "Arjun Mehta",
          7: "Neha Shah", 8: "Neha Shah", 9: "Karan Desai", 10: "Vikram Joshi", 11: "Aditi Rao"}
CUSTOMERS = {"ABC Traders": "Mumbai", "Nova Manufacturing": "Pune", "Bright Retail Solutions": "Bengaluru",
             "Zenith Foods": "Mumbai", "Bluewave Technologies": "Hyderabad", "Sharma Steels": "Delhi",
             "Mehta Exports": "Ahmedabad", "Patel Pharma": "Vadodara", "Kiran Textiles": "Surat"}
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

DEMO_PREFIX = "DEMO - "


def _customer(name, city):
    demo_name = DEMO_PREFIX + name
    existing = frappe.db.get_value("Customer", {"customer_name": demo_name}, "name")
    if existing:
        marker = frappe.db.exists(
            "Comment",
            {
                "reference_doctype": "Customer",
                "reference_name": existing,
                "content": ["like", "%SAMPLE/DEMO customer created by Company CRM.%"],
            },
        )
        if not marker:
            frappe.throw(
                f"Cannot use Customer '{demo_name}': it exists but is not marked as a Company CRM demo record."
            )
        return existing

    group = (frappe.db.get_single_value("Selling Settings", "customer_group")
             or frappe.db.get_value("Customer Group", {"is_group": 0}, "name"))
    territory = (frappe.db.get_single_value("Selling Settings", "territory")
                 or frappe.db.get_value("Territory", {"is_group": 0}, "name"))
    if not group or not territory:
        frappe.throw("ERPNext needs a non-group Customer Group and Territory before demo Customers can be created.")

    doc = frappe.get_doc({
        "doctype": "Customer",
        "customer_name": demo_name,
        "customer_type": "Company",
        "customer_group": group,
        "territory": territory,
        "customer_details": f"SAMPLE/DEMO customer (fictional). City: {city}.",
    })
    doc.insert(ignore_permissions=True)
    doc.add_comment("Info", "SAMPLE/DEMO customer created by Company CRM.")
    return doc.name


def load():
    template = {i: days for i, (_name, days) in enumerate(DEFAULT_STAGES, 1)}
    created, skipped = [], []
    for project_name, customer_label, current, days, current_plan, waiting, note in PROJECTS:
        customer = _customer(customer_label, CUSTOMERS[customer_label])
        if frappe.db.exists("CRM Project", {"customer": customer, "project_name": project_name}):
            skipped.append(project_name)
            continue

        planned = dict(template)
        if current:
            planned[current] = current_plan
        stop = current if current else 12
        elapsed_before_current = sum(planned[n] for n in range(1, stop) if n <= 11)
        start = add_days(today(), -(days + elapsed_before_current) if current
                         else -(20 + sum(planned.values())))
        total = sum(planned.values())
        doc = frappe.get_doc({
            "doctype": "CRM Project",
            "customer": customer,
            "project_name": project_name,
            "is_demo": 1,
            "description": f"SAMPLE/DEMO project: {project_name} for {customer_label}.",
            "scope": "SAMPLE/DEMO scope - fictional data for demonstration.",
            "start_date": start,
            "expected_completion": add_days(start, total),
            "priority": "Medium",
            "notes": "SAMPLE/DEMO record",
            "delay_reason": note,
            "stages": ([{"stage_no": current, "planned_days": current_plan}] if current else []),
        })
        doc.insert(ignore_permissions=True)

        cursor = getdate(start)
        for row in sorted(doc.stages, key=lambda item: item.stage_no):
            number = row.stage_no
            duration = planned[number]
            values = {
                "owner_name": OWNERS[number],
                "planned_days": duration,
                "start_date": None,
                "completed_on": None,
                "approved_by": None,
                "waiting_on": None,
                "completion_notes": None,
                "due_date": add_days(cursor, duration),
            }
            if current == 0 or number < current:
                values.update(
                    status="Closed",
                    start_date=cursor,
                    completed_on=add_days(cursor, duration),
                    approved_by="Administrator",
                    completion_notes="SAMPLE/DEMO closure",
                )
            elif number == current:
                values.update(status="In Progress", start_date=cursor, waiting_on=waiting)
            else:
                values.update(status="Locked")

            frappe.db.set_value("CRM Project Stage", row.name, values, update_modified=False)
            if values["status"] == "Closed":
                frappe.get_doc({
                    "doctype": "CRM Notification Log",
                    "project": doc.name,
                    "stage_no": number,
                    "status": "Demo",
                    "sent_on": f"{add_days(cursor, duration)} 12:00:00",
                    "recipients": "",
                    "error": "SAMPLE/DEMO record - no email was sent.",
                }).insert(ignore_permissions=True)
            cursor = getdate(add_days(cursor, duration))

        if current == 0:
            frappe.db.set_value(
                "CRM Project", doc.name,
                {"handover_date": cursor, "handover_by": "Administrator"},
                update_modified=False,
            )
        if note:
            doc.add_comment("Comment", f"Follow-up: {note}")
        recalculate(doc.name)
        created.append(project_name)

    frappe.db.commit()
    return {"created": created, "already_existed": skipped}
