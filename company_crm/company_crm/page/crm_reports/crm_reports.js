frappe.pages["crm-reports"].on_page_load = function (wrapper) {
  wrapper.crm_reports = new CRMReports(wrapper);
};
frappe.pages["crm-reports"].on_page_show = function (wrapper) {
  wrapper.crm_reports && wrapper.crm_reports.load();
};

const reportEsc = (value) => frappe.utils.escape_html(value == null ? "" : String(value));

class CRMReports {
  constructor(wrapper) {
    this.page = frappe.ui.make_app_page({ parent: wrapper, title: __("CRM Reports"), single_column: true });
    this.$main = $('<div style="padding:4px"></div>').appendTo(this.page.main);
    this.reportType = "Project Status";
    this.searchText = "";
    this.rows = [];
    this.columns = [];
    this.page.set_secondary_action(__("Refresh"), () => this.load());
    this.report = this.page.add_field({
      fieldname: "report_type", label: __("Report"), fieldtype: "Select",
      options: "Project Status\nActive Projects\nCompleted Projects\nDelayed Projects\nStage-wise\nEmployee Workload\nPayment Follow-up\nSignoff Pending\nSupport Handover",
      default: this.reportType,
      change: () => { this.reportType = this.report.get_value(); this.load(); }
    });
    this.search = this.page.add_field({
      fieldname: "report_search", label: __("Search"), fieldtype: "Data",
      change: () => { this.searchText = (this.search.get_value() || "").trim(); this.load(); }
    });
    this.page.add_inner_button(__("Export CSV"), () => this.exportCSV());
    this.load();
  }

  load() {
    this.$main.html('<div class="text-muted" style="padding:24px;text-align:center">' + __("Preparing report...") + '</div>');
    frappe.call({
      method: "company_crm.api.get_crm_report",
      args: { report_type: this.reportType, search: this.searchText, start: 0, page_length: 1000 }
    }).then((r) => {
      const result = r.message || {};
      this.columns = result.columns || [];
      this.rows = result.rows || [];
      this.render();
    }).catch((error) => {
      this.$main.html('<div class="alert alert-danger">' + reportEsc(error.message || __("Unable to run this report. Check your CRM permissions.")) + '</div>');
    });
  }

  render() {
    const headings = this.columns.map((c) => '<th>' + reportEsc(c.replaceAll("_", " ")) + '</th>').join("");
    const body = this.rows.map((row) => '<tr>' + this.columns.map((c) => {
      const value = row[c];
      if (c === "project" && value) return '<td><a href="/app/crm-project/' + encodeURIComponent(value) + '">' + reportEsc(value) + '</a></td>';
      if (c === "name" && value) return '<td><a href="/app/crm-project/' + encodeURIComponent(value) + '">' + reportEsc(value) + '</a></td>';
      return '<td>' + reportEsc(value == null ? "-" : value) + '</td>';
    }).join("") + '</tr>').join("");
    this.$main.html(
      '<div class="text-muted" style="margin-bottom:10px">' + __("Reports use actual CRM project, stage, customer and employee records visible to your account. Payment Follow-up is restricted to authorised finance roles.") + '</div>' +
      '<div style="overflow-x:auto"><table class="table table-bordered"><thead><tr>' + headings +
      '</tr></thead><tbody>' + (body || '<tr><td colspan="' + Math.max(this.columns.length, 1) +
      '" class="text-muted text-center">' + __("No records match this report.") + '</td></tr>') + '</tbody></table></div>' +
      '<div class="text-muted small">' + this.rows.length + ' ' + __("records shown (maximum 1,000 per run).") + '</div>'
    );
  }

  exportCSV() {
    if (!this.columns.length || !this.rows.length) {
      frappe.msgprint(__("There are no report rows to export."));
      return;
    }
    const quote = (value) => '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
    const lines = [this.columns.map(quote).join(",")];
    this.rows.forEach((row) => lines.push(this.columns.map((column) => quote(row[column])).join(",")));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "crm-" + this.reportType.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
}
