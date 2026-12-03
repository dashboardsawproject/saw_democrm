import frappe

FULL_VIEW = {"System Manager", "Project Manager", "Management", "Account Manager"}


def project_query(user=None):
    user = user or frappe.session.user
    if user == "Administrator":
        return ""
    roles = set(frappe.get_roles(user))
    if roles & FULL_VIEW:
        return ""
    esc = frappe.db.escape(user)
    conds = []
    if "Support Team" in roles:
        conds.append(
            "`tabCRM Project`.status = 'Completed' "
            "and `tabCRM Project`.handover_date is not null"
        )
    if roles & {"Implementor", "Developer"}:
        conds.append(f"`tabCRM Project`.implementor = {esc}")
        conds.append(f"`tabCRM Project`.developer = {esc}")
        conds.append(
            "exists (select 1 from `tabCRM Project Stage` s "
            f"where s.parent = `tabCRM Project`.name and s.owner_user = {esc})"
        )
    return "(" + " or ".join(conds) + ")" if conds else "1=0"


def project_has_permission(doc, ptype=None, user=None, **kwargs):
    user = user or frappe.session.user
    if user == "Administrator":
        return True
    roles = set(frappe.get_roles(user))
    if roles & FULL_VIEW:
        return True
    if ("Support Team" in roles and doc.status == "Completed"
            and doc.handover_date):
        return True
    if roles & {"Implementor", "Developer"}:
        if user in (doc.implementor, doc.developer):
            return True
        if any(r.owner_user == user for r in doc.get("stages") or []):
            return True
    return False
