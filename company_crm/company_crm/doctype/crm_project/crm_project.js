frappe.ui.form.on("CRM Project", {
  refresh(frm) {
    frm.set_df_property("stages", "cannot_add_rows", true);
    frm.set_df_property("stages", "cannot_delete_rows", true);
    if (frm.is_new() && !(frm.doc.stages || []).length) {
      // Show the 11 mandatory stages up front so owners/dates can be set at handover.
      frappe.call({ method: "company_crm.api.get_stage_template" }).then((r) => {
        // The form may have been saved while the request was in flight.
        if (!frm.is_new() || (frm.doc.stages || []).length) return;
        (r.message || []).forEach((t) => {
          frm.add_child("stages", { stage_no: t.stage_no, stage_name: t.stage_name,
                                    planned_days: t.planned_days, status: "Locked" });
        });
        frm.refresh_field("stages");
      }).catch(() => {
        frappe.show_alert({ message: __("Could not load the stage template. The server will still create the required stages when you save."), indicator: "orange" });
      });
    }
    if (!frm.is_new()) {
      frm.add_custom_button(__("Open Dashboard"), () => frappe.set_route("crm-dashboard"));
    }
  },
});
