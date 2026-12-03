frappe.pages["crm-customers"].on_page_load = function (wrapper) {
  wrapper.crm_customers = new CRMCustomerDirectory(wrapper);
};
frappe.pages["crm-customers"].on_page_show = function (wrapper) {
  wrapper.crm_customers && wrapper.crm_customers.load();
};

const customerEsc = (value) => frappe.utils.escape_html(value == null ? "" : String(value));

class CRMCustomerDirectory {
  constructor(wrapper) {
    this.page = frappe.ui.make_app_page({ parent: wrapper, title: __("Customers"), single_column: true });
    this.$main = $('<div style="padding:4px"></div>').appendTo(this.page.main);
    this.searchText = "";
    this.start = 0;
    this.loading = false;
    this.page.set_primary_action(__("New Customer"), () => frappe.new_doc("Customer"));
    this.page.set_secondary_action(__("Refresh"), () => this.load());
    this.search = this.page.add_field({
      fieldname: "customer_search", label: __("Search customers"), fieldtype: "Data",
      change: () => {
        this.searchText = (this.search.get_value() || "").trim();
        this.start = 0;
        this.load();
      }
    });
    this.type = this.page.add_field({
      fieldname: "customer_type", label: __("Customer type"), fieldtype: "Select",
      options: "\nCompany\nIndividual", change: () => { this.start = 0; this.load(); }
    });
    this.load();
  }

  load(append = false) {
    if (this.loading) return;
    this.loading = true;
    if (!append) this.$main.html('<div class="text-muted" style="padding:24px;text-align:center">' + __("Loading customers...") + '</div>');
    frappe.call({
      method: "company_crm.api.get_customer_directory",
      args: { search: this.searchText, customer_type: this.type.get_value(), start: append ? this.start : 0, page_length: 50 }
    }).then((r) => {
      this.loading = false;
      this.data = r.message || { customers: [], has_more: false, next_start: 0 };
      this.start = this.data.next_start || 0;
      if (append) this.renderRows(true);
      else this.render();
    }).catch((error) => {
      this.loading = false;
      this.$main.html('<div class="alert alert-danger">' + customerEsc(error.message || __("Unable to load customers. Check your Customer read permission.")) + '</div>');
    });
  }

  render() {
    this.$main.html(
      '<div class="text-muted" style="margin:0 0 12px">' + __("Customer records are stored in ERPNext Customer. Use the standard Customer form to create or edit records.") + '</div>' +
      '<div style="overflow-x:auto"><table class="table table-bordered">' +
      '<thead><tr><th>' + __("Customer") + '</th><th>' + __("Type") + '</th><th>' + __("Group") + '</th><th>' + __("Territory") + '</th><th>' + __("Email / Mobile") + '</th><th>' + __("CRM Projects") + '</th><th>' + __("Status") + '</th></tr></thead>' +
      '<tbody class="crm-customer-rows"></tbody></table></div><div class="crm-customer-more" style="text-align:center;margin:12px"></div>'
    );
    this.renderRows(false);
  }

  renderRows(append) {
    const rows = this.data.customers || [];
    const html = rows.map((c) =>
      '<tr class="crm-customer-row" data-name="' + customerEsc(c.name) + '" style="cursor:pointer">' +
      '<td><b>' + customerEsc(c.customer_name) + '</b><div class="text-muted small">' + customerEsc(c.name) + (c.is_demo ? " · DEMO" : "") + '</div></td>' +
      '<td>' + customerEsc(c.customer_type || "-") + '</td><td>' + customerEsc(c.customer_group || "-") + '</td>' +
      '<td>' + customerEsc(c.territory || "-") + '</td><td>' + customerEsc(c.email_id || "-") + '<div class="text-muted small">' + customerEsc(c.mobile_no || "") + '</div></td>' +
      '<td>' + (c.project_count || 0) + '</td><td>' + (c.disabled ? __("Disabled") : __("Active")) + '</td></tr>'
    ).join("");
    const $body = this.$main.find(".crm-customer-rows");
    if (append) $body.append(html);
    else $body.html(html || '<tr><td colspan="7" class="text-muted text-center">' + __("No customers found or you do not have permission to view Customer records.") + '</td></tr>');
    this.$main.find(".crm-customer-more").html(this.data.has_more ? '<button class="btn btn-default btn-sm crm-load-more">' + __("Load more") + '</button>' : "");
    this.$main.find(".crm-customer-row").off("click").on("click", (e) => this.open($(e.currentTarget).data("name")));
    this.$main.find(".crm-load-more").off("click").on("click", () => this.load(true));
  }

  open(name) {
    frappe.call({ method: "company_crm.api.get_customer_detail", args: { customer: name } }).then((r) => this.detail(r.message))
      .catch((error) => frappe.msgprint({ title: __("Unable to open customer"), message: customerEsc(error.message || __("You may not have permission to read this customer.")), indicator: "red" }));
  }

  detail(c) {
    const projects = (c.projects || []).map((p) =>
      '<tr><td><a href="/app/crm-project/' + encodeURIComponent(p.name) + '">' + customerEsc(p.project_name) + '</a>' +
      (p.is_demo ? ' <span class="text-muted small">DEMO</span>' : "") + '</td><td>' + customerEsc(p.current_stage || "-") +
      '</td><td>' + customerEsc(p.status || "-") + '</td><td>' + Number(p.progress || 0) + '%</td><td>' +
      customerEsc(p.expected_completion || "-") + '</td></tr>'
    ).join("");
    this.$main.html(
      '<button class="btn btn-default btn-sm crm-customer-back">← ' + __("Back to customers") + '</button>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:16px 0"><div><h3 style="margin:0">' +
      customerEsc(c.customer_name) + '</h3><div class="text-muted">' + customerEsc(c.name) + '</div></div>' +
      '<button class="btn btn-primary btn-sm crm-customer-edit">' + __("Open Customer Form") + '</button></div>' +
      '<div class="row"><div class="col-sm-6"><p><b>' + __("Type") + ':</b> ' + customerEsc(c.customer_type || "-") +
      '</p><p><b>' + __("Group") + ':</b> ' + customerEsc(c.customer_group || "-") + '</p><p><b>' + __("Territory") + ':</b> ' +
      customerEsc(c.territory || "-") + '</p></div><div class="col-sm-6"><p><b>' + __("Email") + ':</b> ' +
      customerEsc(c.email_id || "-") + '</p><p><b>' + __("Mobile") + ':</b> ' + customerEsc(c.mobile_no || "-") +
      '</p><p><b>' + __("Phone") + ':</b> ' + customerEsc(c.phone || "-") + '</p></div></div>' +
      '<h4 style="margin-top:24px">' + __("Linked CRM Projects") + '</h4><div style="overflow-x:auto"><table class="table table-bordered">' +
      '<thead><tr><th>' + __("Project") + '</th><th>' + __("Current Stage") + '</th><th>' + __("Status") + '</th><th>' +
      __("Progress") + '</th><th>' + __("Expected Completion") + '</th></tr></thead><tbody>' +
      (projects || '<tr><td colspan="5" class="text-muted">' + __("No visible CRM projects linked to this customer.") + '</td></tr>') +
      '</tbody></table></div>'
    );
    this.$main.find(".crm-customer-back").on("click", () => this.load());
    this.$main.find(".crm-customer-edit").on("click", () => frappe.set_route("Form", "Customer", c.name));
  }
}
