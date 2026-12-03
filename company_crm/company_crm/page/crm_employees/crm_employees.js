frappe.pages["crm-employees"].on_page_load = function (wrapper) {
  wrapper.crm_employees = new CRMEmployeeDirectory(wrapper);
};
frappe.pages["crm-employees"].on_page_show = function (wrapper) {
  wrapper.crm_employees && wrapper.crm_employees.load();
};

const employeeEsc = (value) => frappe.utils.escape_html(value == null ? "" : String(value));

class CRMEmployeeDirectory {
  constructor(wrapper) {
    this.page = frappe.ui.make_app_page({ parent: wrapper, title: __("Employees"), single_column: true });
    this.$main = $('<div style="padding:4px"></div>').appendTo(this.page.main);
    this.searchText = "";
    this.start = 0;
    this.loading = false;
    this.page.set_primary_action(__("New Employee"), () => frappe.new_doc("Employee"));
    this.page.set_secondary_action(__("Refresh"), () => this.load());
    this.search = this.page.add_field({
      fieldname: "employee_search", label: __("Search employees"), fieldtype: "Data",
      change: () => { this.searchText = (this.search.get_value() || "").trim(); this.start = 0; this.load(); }
    });
    this.status = this.page.add_field({
      fieldname: "employee_status", label: __("Status"), fieldtype: "Select",
      options: "\nActive\nInactive\nSuspended\nLeft",
      change: () => { this.start = 0; this.load(); }
    });
    this.load();
  }

  load(append = false) {
    if (this.loading) return;
    this.loading = true;
    if (!append) this.$main.html('<div class="text-muted" style="padding:24px;text-align:center">' + __("Loading employees...") + '</div>');
    frappe.call({
      method: "company_crm.api.get_employee_directory",
      args: { search: this.searchText, status: this.status.get_value(), start: append ? this.start : 0, page_length: 50 }
    }).then((r) => {
      this.loading = false;
      this.data = r.message || { employees: [], has_more: false, next_start: 0 };
      this.start = this.data.next_start || 0;
      if (append) this.renderRows(true); else this.render();
    }).catch((error) => {
      this.loading = false;
      this.$main.html('<div class="alert alert-danger">' + employeeEsc(error.message || __("Unable to load employees. Check your Employee read permission.")) + '</div>');
    });
  }

  render() {
    this.$main.html(
      '<div class="text-muted" style="margin:0 0 12px">' + __("Employee records are read from ERPNext Employee. Create or update records using the standard Employee form. Workload counts active CRM stage assignments linked to an ERPNext User.") + '</div>' +
      '<div style="overflow-x:auto"><table class="table table-bordered"><thead><tr><th>' + __("Employee") + '</th><th>' + __("Department") + '</th><th>' +
      __("Designation") + '</th><th>' + __("Company") + '</th><th>' + __("Email / Mobile") + '</th><th>' + __("Stage Assignments") + '</th><th>' +
      __("Status") + '</th></tr></thead><tbody class="crm-employee-rows"></tbody></table></div>' +
      '<div class="crm-employee-more" style="text-align:center;margin:12px"></div>'
    );
    this.renderRows(false);
  }

  renderRows(append) {
    const rows = this.data.employees || [];
    const html = rows.map((e) =>
      '<tr class="crm-employee-row" data-name="' + employeeEsc(e.name) + '" style="cursor:pointer"><td><b>' + employeeEsc(e.employee_name) +
      '</b><div class="text-muted small">' + employeeEsc(e.name) + '</div></td><td>' + employeeEsc(e.department || "-") + '</td><td>' +
      employeeEsc(e.designation || "-") + '</td><td>' + employeeEsc(e.company || "-") + '</td><td>' + employeeEsc(e.company_email || "-") +
      '<div class="text-muted small">' + employeeEsc(e.cell_number || "") + '</div></td><td>' + (e.active_stage_assignments || 0) +
      '</td><td>' + employeeEsc(e.status || "-") + '</td></tr>'
    ).join("");
    const $body = this.$main.find(".crm-employee-rows");
    if (append) $body.append(html);
    else $body.html(html || '<tr><td colspan="7" class="text-muted text-center">' + __("No employees found or you do not have permission to view Employee records.") + '</td></tr>');
    this.$main.find(".crm-employee-more").html(this.data.has_more ? '<button class="btn btn-default btn-sm crm-employee-more-btn">' + __("Load more") + '</button>' : "");
    this.$main.find(".crm-employee-row").off("click").on("click", (e) => this.open($(e.currentTarget).data("name")));
    this.$main.find(".crm-employee-more-btn").off("click").on("click", () => this.load(true));
  }

  open(name) {
    frappe.call({ method: "company_crm.api.get_employee_detail", args: { employee: name } }).then((r) => this.detail(r.message))
      .catch((error) => frappe.msgprint({ title: __("Unable to open employee"), message: employeeEsc(error.message || __("You may not have permission to read this employee.")), indicator: "red" }));
  }

  detail(e) {
    const assignments = (e.assignments || []).map((a) =>
      '<tr><td><a href="/app/crm-project/' + encodeURIComponent(a.parent) + '">' + employeeEsc(a.parent) + '</a></td><td>' +
      employeeEsc(a.stage_no + ". " + a.stage_name) + '</td><td>' + employeeEsc(a.status) + '</td><td>' + employeeEsc(a.due_date || "-") + '</td></tr>'
    ).join("");
    this.$main.html(
      '<button class="btn btn-default btn-sm crm-employee-back">← ' + __("Back to employees") + '</button>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:16px 0"><div><h3 style="margin:0">' +
      employeeEsc(e.employee_name) + '</h3><div class="text-muted">' + employeeEsc(e.name) + '</div></div>' +
      '<button class="btn btn-primary btn-sm crm-employee-edit">' + __("Open Employee Form") + '</button></div>' +
      '<div class="row"><div class="col-sm-6"><p><b>' + __("Department") + ':</b> ' + employeeEsc(e.department || "-") +
      '</p><p><b>' + __("Designation") + ':</b> ' + employeeEsc(e.designation || "-") + '</p><p><b>' + __("Company") + ':</b> ' +
      employeeEsc(e.company || "-") + '</p></div><div class="col-sm-6"><p><b>' + __("Reports To") + ':</b> ' + employeeEsc(e.reports_to || "-") +
      '</p><p><b>' + __("ERPNext User") + ':</b> ' + employeeEsc(e.user_id || "-") + '</p><p><b>' + __("Email / Mobile") + ':</b> ' +
      employeeEsc(e.company_email || "-") + " / " + employeeEsc(e.cell_number || "-") + '</p><p><b>' + __("Status") + ':</b> ' +
      employeeEsc(e.status || "-") + '</p></div></div><h4 style="margin-top:24px">' + __("CRM Stage Assignments") +
      '</h4><div style="overflow-x:auto"><table class="table table-bordered"><thead><tr><th>' + __("Project") + '</th><th>' +
      __("Stage") + '</th><th>' + __("Status") + '</th><th>' + __("Due Date") + '</th></tr></thead><tbody>' +
      (assignments || '<tr><td colspan="4" class="text-muted">' + __("No visible CRM stage assignments linked to this employee's ERPNext User.") +
      '</td></tr>') + '</tbody></table></div>'
    );
    this.$main.find(".crm-employee-back").on("click", () => this.load());
    this.$main.find(".crm-employee-edit").on("click", () => frappe.set_route("Form", "Employee", e.name));
  }
}
