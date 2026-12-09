import frappe

ROLES = ["Project Manager", "Account Manager", "Implementor", "Developer", "Management", "Support Team"]

DEFAULT_STAGES = [
    ("Excel Reading", 3), ("Development", 7), ("Internal Testing", 3),
    ("Customer Deployment in UAT", 3), ("Training", 3), ("Closure", 2),
    ("Signoff", 5), ("Payment Collection", 10), ("Final TDL Deployment", 2),
    ("Project User Manual", 3), ("Support Desk Handover", 2),
]


def create_roles():
    for role in ROLES:
        if not frappe.db.exists("Role", role):
            frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 1}).insert(ignore_permissions=True)


def after_install():
    create_roles()

    settings = frappe.get_single("Company CRM Settings")
    if not settings.stage_template:
        for i, (name, days) in enumerate(DEFAULT_STAGES, start=1):
            settings.append("stage_template", {"stage_no": i, "stage_name": name, "planned_days": days})
    settings.stuck_multiplier = settings.stuck_multiplier or 2
    settings.notify_lead = settings.notify_account_manager = settings.notify_implementor = settings.notify_developer = 1
    settings.save(ignore_permissions=True)
    frappe.db.commit()
