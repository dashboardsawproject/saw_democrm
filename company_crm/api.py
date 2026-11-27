import frappe
from frappe.utils import cint


@frappe.whitelist()
def get_dashboard():
    """Summary cards + project table for the management dashboard (respects user permissions)."""
    rows = frappe.get_list(
        "CRM Project",
        fields=["name", "project_name", "customer", "current_stage", "days_in_stage",
                "status", "progress", "current_owner", "priority"],
        order_by="modified desc", limit_page_length=1000,
    )
    count = lambda s: sum(1 for r in rows if r.status == s)
    cards = {
        "total": len(rows),
        "active": len(rows) - count("Completed"),
        "on_track": count("On Track"),
        "at_risk": count("At Risk"),
        "stuck": count("Stuck"),
        "completed": count("Completed"),
    }
    return {"cards": cards, "projects": rows}


@frappe.whitelist()
def get_delayed_projects():
    rows = frappe.get_list(
        "CRM Project", filters={"status": ["in", ["At Risk", "Stuck"]]},
        fields=["name", "project_name", "customer", "current_stage", "delay_days", "expected_days",
                "days_in_stage", "current_owner", "delay_reason", "waiting_on", "last_notification", "status"],
        order_by="delay_days desc",
    )
    for r in rows:
        stages = frappe.get_all("CRM Project Stage", filters={"parent": r.name},
                                fields=["stage_no", "stage_name", "status"], order_by="stage_no",
                                parent_doctype="CRM Project")
        cur = next((s for s in stages if s.status != "Closed"), None)
        nxt = next((s for s in stages if cur and s.stage_no == cur.stage_no + 1), None)
        r["next_stage"] = f"{nxt.stage_no}. {nxt.stage_name} (Locked)" if nxt else "-"
    return rows


@frappe.whitelist()
def get_my_tasks():
    user = frappe.session.user
    return frappe.get_all(
        "CRM Project Stage",
        filters={"owner_user": user, "status": ["in", ["In Progress", "Pending Approval"]]},
        fields=["parent", "stage_no", "stage_name", "status", "start_date", "due_date"],
        order_by="due_date asc", parent_doctype="CRM Project",
    )
