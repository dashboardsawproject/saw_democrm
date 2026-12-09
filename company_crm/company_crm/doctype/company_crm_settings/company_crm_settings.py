import frappe
from frappe import _
from frappe.model.document import Document

EXPECTED_STAGES = [
    "Excel Reading",
    "Development",
    "Internal Testing",
    "Customer Deployment in UAT",
    "Training",
    "Closure",
    "Signoff",
    "Payment Collection",
    "Final TDL Deployment",
    "Project User Manual",
    "Support Desk Handover",
]


class CompanyCRMSettings(Document):
    def validate(self):
        rows = sorted(self.get("stage_template") or [], key=lambda row: row.stage_no or 0)
        names = [row.stage_name for row in rows]

        if len(rows) != len(EXPECTED_STAGES):
            frappe.throw(_("The CRM workflow must contain exactly 11 stages. You may change planned days and default owners, but not add or remove stages."))

        if [row.stage_no for row in rows] != list(range(1, 12)):
            frappe.throw(_("Stage numbers must remain sequential from 1 to 11."))

        if names != EXPECTED_STAGES:
            frappe.throw(_("The approved 11-stage sequence and stage names cannot be changed."))

        for row in rows:
            if not row.planned_days or row.planned_days < 1:
                frappe.throw(_("Stage {0}: planned days must be at least 1.").format(row.stage_no))

        if self.stuck_multiplier is not None and self.stuck_multiplier <= 1:
            frappe.throw(_("The stuck threshold multiplier must be greater than 1."))
