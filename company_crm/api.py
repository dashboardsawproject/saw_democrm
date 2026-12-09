import frappe
from frappe.utils import getdate, today


SEG_CURRENT = {"Stuck": "red", "At Risk": "amber"}


@frappe.whitelist()
def get_stage_template():
    """Return only the non-sensitive fields needed to initialise a new project form."""
    settings = frappe.get_single("Company CRM Settings")
    return [
        {"stage_no": row.stage_no, "stage_name": row.stage_name, "planned_days": row.planned_days}
        for row in sorted(settings.get("stage_template") or [], key=lambda item: item.stage_no)
    ]


def _stage_rows(names):
    if not names:
        return {}
    out = {}
    for r in frappe.get_all("CRM Project Stage", filters={"parent": ["in", names]}, order_by="stage_no asc",
                            parent_doctype="CRM Project", page_length=12000,
                            fields=["parent", "name", "stage_no", "stage_name", "status", "owner_user", "owner_name",
                                    "planned_days", "start_date", "due_date", "completed_on", "waiting_on",
                                    "completion_notes"]):
        out.setdefault(r.parent, []).append(r)
    return out


def _segments(stages, health):
    segs = []
    for s in stages:
        if s.status == "Closed":
            color = "green"
        elif s.status in ("In Progress", "Pending Approval"):
            color = SEG_CURRENT.get(health, "blue")
        else:
            color = "grey"
        label = "Stuck" if (color == "red") else s.status
        segs.append({"no": s.stage_no, "name": s.stage_name, "status": label, "color": color})
    return segs


@frappe.whitelist()
def get_dashboard():
    """Summary cards + project rows with 11-segment progress (respects user permissions)."""
    rows = frappe.get_list(
        "CRM Project",
        fields=["name", "project_name", "customer", "current_stage", "days_in_stage", "expected_days", "status",
                "progress", "current_owner", "current_owner_name", "waiting_on", "expected_completion",
                "priority", "is_demo"],
        order_by="modified desc", page_length=1000,
    )
    stages = _stage_rows([r.name for r in rows])
    for r in rows:
        r["owner"] = r.current_owner_name or r.current_owner
        r["segments"] = _segments(stages.get(r.name, []), r.status)
    count = lambda s: sum(1 for r in rows if r.status == s)
    cards = {
        "total": len(rows), "active": len(rows) - count("Completed"), "on_track": count("On Track"),
        "at_risk": count("At Risk"), "stuck": count("Stuck"), "completed": count("Completed"),
    }
    active = [r for r in rows if r.status != "Completed"]
    by_stage, workload, by_customer = {}, {}, {}
    for r in active:
        by_stage[r.current_stage] = by_stage.get(r.current_stage, 0) + 1
        if r.owner:
            workload[r.owner] = workload.get(r.owner, 0) + 1
    for r in rows:
        by_customer[r.customer] = by_customer.get(r.customer, 0) + 1
    return {"cards": cards, "projects": rows, "by_stage": by_stage, "workload": workload,
            "by_customer": by_customer, "can_load_demo": "System Manager" in frappe.get_roles()}


@frappe.whitelist()
def get_project_detail(project):
    """Everything needed to explain why a project is (not) moving."""
    doc = frappe.get_doc("CRM Project", project)
    doc.check_permission("read")
    stages = sorted(doc.stages, key=lambda r: r.stage_no)
    cur = next((r for r in stages if r.status in ("In Progress", "Pending Approval")), None)
    locked = [r for r in stages if r.status == "Locked"]
    # Notification logs contain delivery/error details; only expose them to roles
    # explicitly granted read access to the log DocType.
    log = []
    if frappe.has_permission("CRM Notification Log", "read"):
        log = frappe.get_list("CRM Notification Log", filters={"project": project},
                              fields=["stage_no", "status", "sent_on"],
                              order_by="sent_on desc", page_length=1)
    history = frappe.get_all("Comment", filters={"reference_doctype": "CRM Project", "reference_name": project,
                                                 "comment_type": ["in", ["Comment", "Info"]]},
                             fields=["content", "creation"], order_by="creation desc", page_length=15)
    version = frappe.get_all("Version", filters={"ref_doctype": "CRM Project", "docname": project},
                             fields=["creation"], order_by="creation desc", page_length=1)
    def owner(r):
        return (frappe.db.get_value("User", r.owner_user, "full_name") if r.owner_user else None) or r.get("owner_name")
    tasks = []
    for r in stages:
        is_cur = cur is not None and r.name == cur.name
        display = "Closed" if r.status == "Closed" else ("Stuck" if is_cur and doc.status == "Stuck" else r.status)
        tasks.append({"no": r.stage_no, "name": r.stage_name, "status": r.status, "display": display, "owner": owner(r),
                      "planned_days": r.planned_days, "start_date": str(r.start_date or ""),
                      "due_date": str(r.due_date or ""), "completed_on": str(r.completed_on or ""),
                      "waiting_on": r.waiting_on})
    can_view_finance = bool(set(frappe.get_roles()) & {"System Manager", "Project Manager", "Account Manager", "Management"})
    return {"name": doc.name, "project_name": doc.project_name, "customer": doc.customer, "status": doc.status,
            "is_demo": doc.is_demo, "progress": doc.progress, "closed": sum(1 for r in stages if r.status == "Closed"),
            "current_no": cur.stage_no if cur else None, "current_name": cur.stage_name if cur else None,
            "days": doc.days_in_stage, "planned": doc.expected_days, "delay_days": doc.delay_days,
            "owner": doc.current_owner_name or doc.current_owner, "waiting_on": doc.waiting_on,
            "delay_reason": doc.delay_reason, "health_reason": doc.health_reason,
            "next_task": f"{locked[0].stage_no}. {locked[0].stage_name}" if locked else None,
            "locked": [f"{r.stage_no}. {r.stage_name}" for r in locked],
            "last_notification": log[0] if log else None,
            "last_activity": str(version[0].creation) if version else None,
            "history": history, "tasks": tasks,
            "invoice_ref": doc.invoice_ref if can_view_finance else None,
            "invoice_date": str(doc.invoice_date or "") if can_view_finance else "",
            "currency": doc.currency if can_view_finance else None,
            "invoice_amount": doc.invoice_amount if can_view_finance else None,
            "amount_received": doc.amount_received if can_view_finance else None,
            "outstanding_amount": doc.outstanding_amount if can_view_finance else None,
            "payment_due_date": str(doc.payment_due_date or "") if can_view_finance else "",
            "payment_follow_up_date": str(doc.payment_follow_up_date or "") if can_view_finance else "",
            "payment_status": doc.payment_status if can_view_finance else None,
            "payment_notes": doc.payment_notes if can_view_finance else None,
            "signoff_status": doc.signoff_status, "signoff_date": str(doc.signoff_date or ""),
            "signoff_customer_rep": doc.signoff_customer_rep, "signoff_attachment": doc.signoff_attachment,
            "signoff_comments": doc.signoff_comments, "handover_team": doc.handover_team,
            "handover_summary": doc.handover_summary, "deployment_details": doc.deployment_details,
            "known_issues": doc.known_issues, "pending_items": doc.pending_items,
            "support_contact": doc.support_contact, "handover_document": doc.handover_document,
            "handover_confirmed": doc.handover_confirmed}


@frappe.whitelist()
def load_demo_data():
    frappe.only_for("System Manager")
    from company_crm.sample_data import load
    return load()


@frappe.whitelist()
def get_delayed_projects():
    rows = frappe.get_list(
        "CRM Project", filters={"status": ["in", ["At Risk", "Stuck"]]},
        fields=["name", "project_name", "customer", "current_stage", "delay_days", "expected_days",
                "days_in_stage", "current_owner", "delay_reason", "waiting_on", "last_notification", "status"],
        order_by="delay_days desc", page_length=1000,
    )
    for r in rows:
        stages = frappe.get_all("CRM Project Stage", filters={"parent": r.name},
                                fields=["stage_no", "stage_name", "status"], order_by="stage_no", page_length=20,
                                parent_doctype="CRM Project")
        cur = next((s for s in stages if s.status != "Closed"), None)
        nxt = next((s for s in stages if cur and s.stage_no == cur.stage_no + 1), None)
        r["next_stage"] = f"{nxt.stage_no}. {nxt.stage_name} (Locked)" if nxt else "-"
    return rows


@frappe.whitelist()
def get_my_tasks():
    """Return active tasks only from projects the current user is allowed to read."""
    user = frappe.session.user
    visible_projects = frappe.get_list("CRM Project", fields=["name"], page_length=10000)
    project_names = [row.name for row in visible_projects]
    if not project_names:
        return []
    return frappe.get_all(
        "CRM Project Stage",
        filters={"parent": ["in", project_names], "owner_user": user,
                 "status": ["in", ["In Progress", "Pending Approval"]]},
        fields=["parent", "stage_no", "stage_name", "status", "start_date", "due_date"],
        order_by="due_date asc", page_length=10000, parent_doctype="CRM Project",
    )


@frappe.whitelist()
def get_customer_directory(search=None, customer_type=None, disabled=None, start=0, page_length=50):
    """List ERPNext Customer records the signed-in user is allowed to read."""
    if not frappe.has_permission("Customer", "read"):
        frappe.throw("You do not have permission to view Customer records.", frappe.PermissionError)

    start = max(0, min(int(start or 0), 100000))
    page_length = max(1, min(int(page_length or 50), 100))
    filters = {}
    if customer_type:
        filters["customer_type"] = customer_type
    if disabled in ("0", "1", 0, 1):
        filters["disabled"] = int(disabled)
    if search:
        term = str(search).strip()[:100]
        if term:
            filters["customer_name"] = ["like", f"%{term}%"]

    rows = frappe.get_list(
        "Customer",
        filters=filters,
        fields=["name", "customer_name", "customer_type", "customer_group",
                "territory", "email_id", "mobile_no", "disabled", "modified"],
        order_by="modified desc",
        start=start,
        page_length=page_length + 1,
    )
    has_more = len(rows) > page_length
    rows = rows[:page_length]

    # Count only projects visible under the CRM Project permission rules.
    visible_projects = frappe.get_list(
        "CRM Project",
        fields=["customer"],
        page_length=10000,
    )
    counts = {}
    for project in visible_projects:
        counts[project.customer] = counts.get(project.customer, 0) + 1
    for row in rows:
        row["project_count"] = counts.get(row.name, 0)

    return {"customers": rows, "has_more": has_more, "next_start": start + len(rows)}


@frappe.whitelist()
def get_customer_detail(customer):
    """Return a safe summary for one ERPNext Customer after permission checking."""
    doc = frappe.get_doc("Customer", customer)
    doc.check_permission("read")
    projects = frappe.get_list(
        "CRM Project",
        filters={"customer": customer},
        fields=["name", "project_name", "status", "current_stage", "progress",
                "expected_completion", "priority", "is_demo"],
        order_by="modified desc",
        page_length=200,
    )
    return {
        "name": doc.name,
        "customer_name": doc.customer_name,
        "customer_type": doc.customer_type,
        "customer_group": doc.customer_group,
        "territory": doc.territory,
        "email_id": doc.email_id,
        "mobile_no": doc.mobile_no,
        "phone": doc.phone,
        "website": doc.website,
        "disabled": doc.disabled,
        "projects": projects,
    }


@frappe.whitelist()
def get_employee_directory(search=None, department=None, status=None, start=0, page_length=50):
    """List ERPNext Employee records visible to the signed-in user."""
    if not frappe.has_permission("Employee", "read"):
        frappe.throw("You do not have permission to view Employee records.", frappe.PermissionError)

    start = max(0, min(int(start or 0), 100000))
    page_length = max(1, min(int(page_length or 50), 100))
    filters = {}
    if department:
        filters["department"] = department
    if status:
        filters["status"] = status
    if search:
        term = str(search).strip()[:100]
        if term:
            filters["employee_name"] = ["like", f"%{term}%"]

    rows = frappe.get_list(
        "Employee",
        filters=filters,
        fields=["name", "employee_name", "department", "designation", "company",
                "reports_to", "status", "user_id", "cell_number", "company_email"],
        order_by="modified desc",
        start=start,
        page_length=page_length + 1,
    )
    has_more = len(rows) > page_length
    rows = rows[:page_length]

    visible_projects = frappe.get_list("CRM Project", fields=["name"], page_length=10000)
    project_names = [row.name for row in visible_projects]
    workload = {}
    if project_names:
        assignments = frappe.get_all(
            "CRM Project Stage",
            filters={"parent": ["in", project_names], "owner_user": ["is", "set"],
                     "status": ["in", ["In Progress", "Pending Approval"]]},
            fields=["owner_user"],
            page_length=12000,
            parent_doctype="CRM Project",
        )
        for assignment in assignments:
            workload[assignment.owner_user] = workload.get(assignment.owner_user, 0) + 1
    for row in rows:
        row["active_stage_assignments"] = workload.get(row.user_id, 0) if row.user_id else 0

    return {"employees": rows, "has_more": has_more, "next_start": start + len(rows)}


@frappe.whitelist()
def get_employee_detail(employee):
    """Return a safe Employee summary and CRM stage assignments."""
    doc = frappe.get_doc("Employee", employee)
    doc.check_permission("read")
    projects = []
    if doc.user_id:
        visible_projects = frappe.get_list("CRM Project", fields=["name"], page_length=10000)
        project_names = [row.name for row in visible_projects]
        if project_names:
            assignments = frappe.get_all(
                "CRM Project Stage",
                filters={"parent": ["in", project_names], "owner_user": doc.user_id},
                fields=["parent", "stage_no", "stage_name", "status", "due_date"],
                order_by="due_date asc",
                page_length=500,
                parent_doctype="CRM Project",
            )
            projects = assignments
    return {
        "name": doc.name,
        "employee_name": doc.employee_name,
        "department": doc.department,
        "designation": doc.designation,
        "company": doc.company,
        "reports_to": doc.reports_to,
        "status": doc.status,
        "user_id": doc.user_id,
        "cell_number": doc.cell_number,
        "company_email": doc.company_email,
        "assignments": projects,
    }


@frappe.whitelist()
def get_crm_report(report_type="Project Status", search=None, start=0, page_length=500):
    """Run a small set of permission-aware operational CRM reports."""
    allowed = {
        "Project Status", "Active Projects", "Completed Projects", "Delayed Projects",
        "Payment Follow-up", "Signoff Pending", "Support Handover", "Stage-wise",
        "Employee Workload",
    }
    if report_type not in allowed:
        frappe.throw("Unsupported CRM report.")

    start = max(0, min(int(start or 0), 100000))
    page_length = max(1, min(int(page_length or 500), 1000))
    term = str(search or "").strip()[:100]
    finance_roles = {"System Manager", "Project Manager", "Account Manager", "Management"}
    if report_type == "Payment Follow-up" and not (set(frappe.get_roles()) & finance_roles):
        frappe.throw("You do not have permission to view payment follow-up reports.", frappe.PermissionError)

    visible = frappe.get_list("CRM Project", fields=["name"], page_length=10000)
    names = [row.name for row in visible]
    if report_type in ("Stage-wise", "Employee Workload"):
        if not names:
            return {"columns": [], "rows": []}
        filters = {"parent": ["in", names]}
        if report_type == "Employee Workload":
            filters["status"] = ["in", ["In Progress", "Pending Approval"]]
            filters["owner_user"] = ["is", "set"]
        stages = frappe.get_all(
            "CRM Project Stage", filters=filters,
            fields=["parent", "stage_no", "stage_name", "owner_user", "owner_name",
                    "status", "start_date", "due_date", "completed_on"],
            order_by="parent asc, stage_no asc", page_length=12000,
            parent_doctype="CRM Project",
        )
        if report_type == "Stage-wise":
            rows = []
            for stage in stages:
                if term and term.lower() not in (stage.parent + " " + stage.stage_name + " " +
                                                  (stage.owner_name or "")).lower():
                    continue
                rows.append({
                    "project": stage.parent, "stage_no": stage.stage_no, "stage": stage.stage_name,
                    "owner": stage.owner_name or stage.owner_user, "status": stage.status,
                    "start_date": stage.start_date, "due_date": stage.due_date,
                    "completed_on": stage.completed_on,
                })
            columns = ["project", "stage_no", "stage", "owner", "status", "start_date", "due_date", "completed_on"]
        else:
            totals = {}
            for stage in stages:
                owner = stage.owner_name or stage.owner_user
                if owner:
                    totals[owner] = totals.get(owner, 0) + 1
            rows = [{"employee_or_user": owner, "active_stage_assignments": count}
                    for owner, count in sorted(totals.items(), key=lambda item: item[0].lower())]
            columns = ["employee_or_user", "active_stage_assignments"]
        return {"columns": columns, "rows": rows[start:start + page_length]}

    filters = {}
    if report_type == "Active Projects":
        filters["status"] = ["!=", "Completed"]
    elif report_type == "Completed Projects":
        filters["status"] = "Completed"
    elif report_type == "Delayed Projects":
        filters["status"] = ["in", ["At Risk", "Stuck"]]
    elif report_type == "Payment Follow-up":
        filters["outstanding_amount"] = [">", 0]
    elif report_type == "Signoff Pending":
        filters["signoff_status"] = ["in", ["Pending", "Rejected"]]
    elif report_type == "Support Handover":
        filters["handover_date"] = ["is", "set"]

    fields = ["name", "project_name", "customer", "project_lead", "account_manager",
              "current_stage", "current_owner_name", "status", "progress", "expected_completion",
              "delay_days", "priority", "signoff_status", "signoff_date", "handover_date",
              "handover_team", "handover_confirmed"]
    if report_type == "Payment Follow-up":
        fields += ["invoice_ref", "currency", "invoice_amount", "amount_received",
                   "outstanding_amount", "payment_status", "payment_due_date", "payment_follow_up_date"]
    rows = frappe.get_list("CRM Project", filters=filters, fields=fields,
                           order_by="modified desc", start=start, page_length=page_length)
    if term:
        rows = [row for row in rows if term.lower() in " ".join(
            str(row.get(key) or "") for key in ("name", "project_name", "customer", "current_stage", "status")
        ).lower()]
    return {"columns": fields, "rows": rows}


def _check_import_access(target):
    roles = set(frappe.get_roles())
    if not roles & {"System Manager", "Project Manager"}:
        frappe.throw("Only System Manager or Project Manager can import CRM records.", frappe.PermissionError)
    doctype = "Customer" if target == "Customer" else "CRM Project"
    if not frappe.has_permission(doctype, "create"):
        frappe.throw(f"You do not have permission to create {doctype} records.", frappe.PermissionError)


def _parse_import_csv(csv_text):
    import csv
    from io import StringIO

    if not isinstance(csv_text, str) or not csv_text.strip():
        frappe.throw("Choose a CSV file first.")
    if len(csv_text.encode("utf-8")) > 2_000_000:
        frappe.throw("CSV file is too large. Maximum size is 2 MB.")

    reader = csv.DictReader(StringIO(csv_text.lstrip("\ufeff")))
    if not reader.fieldnames:
        frappe.throw("The CSV file must contain a header row.")
    headers = [str(name or "").strip().lower().replace(" ", "_") for name in reader.fieldnames]
    if len(set(headers)) != len(headers):
        frappe.throw("The CSV contains duplicate column headings.")
    rows = []
    for index, raw in enumerate(reader, start=2):
        if index > 501:
            frappe.throw("A maximum of 500 data rows can be imported at a time.")
        if not any(str(value or "").strip() for value in raw.values() if value is not None):
            continue
        rows.append({headers[i]: (raw.get(reader.fieldnames[i]) or "").strip() for i in range(len(headers))})
    return headers, rows


def _parse_import_xlsx(xlsx_base64):
    import base64
    from io import BytesIO
    from openpyxl import load_workbook

    if not isinstance(xlsx_base64, str) or not xlsx_base64.strip():
        frappe.throw("Choose an Excel file first.")
    if len(xlsx_base64) > 2_800_000:
        frappe.throw("Excel file is too large. Maximum size is 2 MB.")
    try:
        raw = base64.b64decode(xlsx_base64, validate=True)
        if len(raw) > 2_000_000:
            frappe.throw("Excel file is too large. Maximum size is 2 MB.")
        workbook = load_workbook(BytesIO(raw), read_only=True, data_only=True)
    except Exception:
        frappe.throw("The Excel file is invalid or cannot be opened. Upload a valid .xlsx workbook.")

    try:
        if not workbook.worksheets:
            frappe.throw("The Excel workbook has no worksheet.")
        sheet = workbook.worksheets[0]
        iterator = sheet.iter_rows(values_only=True)
        header_row = next(iterator, None)
        if not header_row:
            frappe.throw("The first worksheet must contain a header row.")
        headers = [str(value or "").strip().lower().replace(" ", "_") for value in header_row]
        while headers and not headers[-1]:
            headers.pop()
        if not headers or any(not name for name in headers):
            frappe.throw("Excel column headings must not be blank.")
        if len(headers) > 100 or len(set(headers)) != len(headers):
            frappe.throw("Excel must have unique column headings and no more than 100 columns.")
        rows = []
        for index, values in enumerate(iterator, start=2):
            if index > 501:
                frappe.throw("A maximum of 500 data rows can be imported at a time.")
            values = list(values[:len(headers)])
            if not any(value is not None and str(value).strip() for value in values):
                continue
            row = {}
            for column, value in zip(headers, values):
                if hasattr(value, "isoformat"):
                    value = value.isoformat()
                row[column] = str(value).strip() if value is not None else ""
            rows.append(row)
        return headers, rows
    finally:
        workbook.close()


def _preview_import_rows(target, content, file_type="csv"):
    _check_import_access(target)
    if file_type == "xlsx":
        headers, rows = _parse_import_xlsx(content)
    else:
        headers, rows = _parse_import_csv(content)
    if target == "Customer":
        required = {"customer_name", "customer_type", "customer_group", "territory"}
        allowed = required | {"email_id", "mobile_no", "website", "tax_id"}
    elif target == "CRM Project":
        required = {"customer", "project_name"}
        allowed = required | {"description", "start_date", "expected_completion", "priority", "notes"}
    else:
        frappe.throw("Choose Customer or CRM Project as the import type.")

    missing = sorted(required - set(headers))
    unknown = sorted(set(headers) - allowed)
    if missing:
        frappe.throw("Missing required columns: " + ", ".join(missing))
    if unknown:
        frappe.throw("Unsupported columns: " + ", ".join(unknown))

    output = []
    seen = set()
    for row_number, values in enumerate(rows, start=2):
        errors, warnings = [], []
        if target == "Customer":
            name = values.get("customer_name", "")
            customer_type = values.get("customer_type", "")
            group = values.get("customer_group", "")
            territory = values.get("territory", "")
            if not name:
                errors.append("Customer Name is required.")
            if customer_type not in ("Company", "Individual"):
                errors.append("Customer Type must be Company or Individual.")
            if not group or not frappe.db.exists("Customer Group", {"name": group, "is_group": 0}):
                errors.append("Customer Group must be an existing non-group Customer Group.")
            if not territory or not frappe.db.exists("Territory", {"name": territory, "is_group": 0}):
                errors.append("Territory must be an existing non-group Territory.")
            key = name.casefold()
            exists = bool(name and frappe.db.exists("Customer", {"customer_name": name}))
        else:
            customer = values.get("customer", "")
            name = values.get("project_name", "")
            if not customer or not frappe.db.exists("Customer", customer):
                errors.append("Customer must be an existing ERPNext Customer ID.")
            if not name:
                errors.append("Project Name is required.")
            priority = values.get("priority") or "Medium"
            if priority not in ("Low", "Medium", "High", "Urgent"):
                errors.append("Priority must be Low, Medium, High or Urgent.")
            for date_field in ("start_date", "expected_completion"):
                if values.get(date_field):
                    try:
                        getdate(values[date_field])
                    except Exception:
                        errors.append(f"{date_field} must be a valid date (YYYY-MM-DD).")
            key = (customer + "|" + name).casefold()
            exists = bool(customer and name and frappe.db.exists(
                "CRM Project", {"customer": customer, "project_name": name}
            ))

        if key in seen:
            warnings.append("Duplicate row in this file; it will be skipped.")
            exists = True
        seen.add(key)
        if exists:
            warnings.append("Matching record already exists; it will not be overwritten.")
        output.append({
            "row_number": row_number, "values": values,
            "status": "Error" if errors else ("Skip" if exists else "Ready"),
            "errors": errors, "warnings": warnings,
        })

    return {
        "target": target, "columns": headers, "rows": output,
        "ready": sum(1 for row in output if row["status"] == "Ready"),
        "skipped": sum(1 for row in output if row["status"] == "Skip"),
        "errors": sum(1 for row in output if row["status"] == "Error"),
    }


@frappe.whitelist()
def preview_csv_import(target, csv_text):
    """Validate CSV content without creating or modifying any records."""
    return _preview_import_rows(target, csv_text, "csv")


@frappe.whitelist()
def preview_excel_import(target, xlsx_base64):
    """Validate the first worksheet of an XLSX workbook without creating records."""
    return _preview_import_rows(target, xlsx_base64, "xlsx")


def _create_import_records(preview):
    if preview["errors"]:
        frappe.throw(
            f"Import stopped: {preview['errors']} row(s) contain errors. Correct the file and preview it again."
        )
    created, skipped = [], []
    for row in preview["rows"]:
        values = row["values"]
        if row["status"] == "Skip":
            skipped.append(row["row_number"])
            continue
        if preview["target"] == "Customer":
            doc = frappe.get_doc({
                "doctype": "Customer", "customer_name": values["customer_name"],
                "customer_type": values["customer_type"], "customer_group": values["customer_group"],
                "territory": values["territory"], "email_id": values.get("email_id"),
                "mobile_no": values.get("mobile_no"), "website": values.get("website"),
                "tax_id": values.get("tax_id"),
            })
        else:
            doc = frappe.get_doc({
                "doctype": "CRM Project", "customer": values["customer"],
                "project_name": values["project_name"], "description": values.get("description"),
                "start_date": values.get("start_date") or today(),
                "expected_completion": values.get("expected_completion"),
                "priority": values.get("priority") or "Medium", "notes": values.get("notes"),
            })
        doc.insert()
        created.append(doc.name)
    return {"created": created, "skipped_rows": skipped, "created_count": len(created),
            "skipped_count": len(skipped)}


@frappe.whitelist()
def import_csv_records(target, csv_text):
    """Create validated new Customer or CRM Project records; never update existing records."""
    return _create_import_records(_preview_import_rows(target, csv_text, "csv"))


@frappe.whitelist()
def import_excel_records(target, xlsx_base64):
    """Create validated new Customer or CRM Project records from XLSX; never update existing records."""
    return _create_import_records(_preview_import_rows(target, xlsx_base64, "xlsx"))
