frappe.ui.form.on("CRM Project", {
  refresh(frm) {
    frm.set_df_property("stages", "cannot_add_rows", true);
    frm.set_df_property("stages", "cannot_delete_rows", true);
    if (frm.is_new() && !(frm.doc.stages || []).length) {
      // Show the 11 mandatory stages up front so owners/dates can be set at handover.
      frappe.db.get_doc("CRM Settings").then((s) => {
        (s.stage_template || []).sort((a, b) => a.stage_no - b.stage_no).forEach((t) => {
          frm.add_child("stages", { stage_no: t.stage_no, stage_name: t.stage_name, owner_user: t.default_owner,
                                    planned_days: t.planned_days, status: "Locked" });
        });
        frm.refresh_field("stages");
      });
    }
    if (!frm.is_new()) {
      frm.add_custom_button(__("Open Dashboard"), () => frappe.set_route("crm-dashboard"));
    }
  },
});
