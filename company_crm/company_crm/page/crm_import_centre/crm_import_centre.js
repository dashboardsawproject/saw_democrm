frappe.pages["crm-import-centre"].on_page_load = function (wrapper) {
  wrapper.crm_import = new CRMImportCentre(wrapper);
};
frappe.pages["crm-import-centre"].on_page_show = function (wrapper) {
  wrapper.crm_import && wrapper.crm_import.reset();
};

const importEsc = (value) => frappe.utils.escape_html(value == null ? "" : String(value));

class CRMImportCentre {
  constructor(wrapper) {
    this.page = frappe.ui.make_app_page({ parent: wrapper, title: __("Import Centre"), single_column: true });
    this.$main = $('<div style="padding:4px"></div>').appendTo(this.page.main);
    this.target = "Customer";
    this.csvText = "";
    this.preview = null;
    this.page.set_secondary_action(__("Reset"), () => this.reset());
    this.targetField = this.page.add_field({
      fieldname: "import_target", label: __("Import into"), fieldtype: "Select",
      options: "Customer\nCRM Project", default: "Customer",
      change: () => { this.target = this.targetField.get_value(); this.csvText = ""; this.preview = null; this.render(); }
    });
    this.render();
  }

  reset() {
    this.csvText = "";
    this.preview = null;
    this.render();
  }

  template() {
    const templates = {
      Customer: {
        headers: ["customer_name", "customer_type", "customer_group", "territory", "email_id", "mobile_no", "website", "tax_id"],
        sample: ["Sample Customer Ltd", "Company", "SELECT-EXISTING-CUSTOMER-GROUP", "SELECT-EXISTING-TERRITORY", "accounts@example.com", "9000000000", "https://example.com", "GSTIN-OPTIONAL"]
      },
      "CRM Project": {
        headers: ["customer", "project_name", "description", "start_date", "expected_completion", "priority", "notes"],
        sample: ["CUSTOMER-ID", "Sample CRM Project", "Project description", "2026-12-03", "2027-01-15", "Medium", "Imported from approved CSV"]
      }
    };
    const item = templates[this.target];
    const quote = (value) => '"' + String(value).replace(/"/g, '""') + '"';
    const csv = [item.headers.map(quote).join(","), item.sample.map(quote).join(",")].join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = this.target.toLowerCase().replace(/\s+/g, "-") + "-import-template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  render() {
    this.$main.html(
      '<div class="alert alert-info">' +
      __("Import creates new records only. Existing records are never overwritten. Upload a CSV, preview every row, correct errors, then explicitly confirm the import. Maximum 500 rows and 2 MB per file.") +
      '</div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">' +
      '<button class="btn btn-default btn-sm crm-template">' + __("Download CSV Template") + '</button>' +
      '<input class="crm-csv-file" type="file" accept=".csv,text/csv" />' +
      '<button class="btn btn-primary btn-sm crm-preview" disabled>' + __("Preview & Validate") + '</button></div>' +
      '<div class="crm-import-file text-muted small" style="margin-bottom:12px">' + (this.csvText ? __("CSV loaded. Preview it before importing.") : __("No file selected.")) + '</div>' +
      '<div class="crm-import-results"></div>'
    );
    this.$main.find(".crm-template").on("click", () => this.template());
    this.$main.find(".crm-csv-file").on("change", (e) => {
      const file = e.target.files && e.target.files[0];
      this.preview = null;
      if (!file) { this.csvText = ""; this.render(); return; }
      if (!file.name.toLowerCase().endsWith(".csv") || file.size > 2 * 1024 * 1024) {
        frappe.msgprint(__("Select a CSV file no larger than 2 MB."));
        this.csvText = "";
        this.render();
        return;
      }
      file.text().then((content) => {
        this.csvText = content;
        this.$main.find(".crm-import-file").text(file.name + " · " + file.size + " bytes");
        this.$main.find(".crm-preview").prop("disabled", false);
      }).catch(() => frappe.msgprint(__("Unable to read this file.")));
    });
    this.$main.find(".crm-preview").on("click", () => this.runPreview());
    if (this.preview) this.renderPreview();
  }

  runPreview() {
    if (!this.csvText) return;
    frappe.call({
      method: "company_crm.api.preview_csv_import",
      args: { target: this.target, csv_text: this.csvText },
      freeze: true,
      freeze_message: __("Validating CSV without creating records...")
    }).then((r) => {
      this.preview = r.message;
      this.renderPreview();
    }).catch((error) => {
      frappe.msgprint({ title: __("Preview failed"), message: importEsc(error.message || __("Unable to validate CSV.")), indicator: "red" });
    });
  }

  renderPreview() {
    const p = this.preview;
    if (!p) return;
    const summary = '<div class="row" style="margin:12px 0">' +
      '<div class="col-sm-4"><b>' + __("Ready to create") + ': ' + p.ready + '</b></div>' +
      '<div class="col-sm-4"><b>' + __("Will be skipped") + ': ' + p.skipped + '</b></div>' +
      '<div class="col-sm-4"><b>' + __("Errors") + ': ' + p.errors + '</b></div></div>';
    const rows = (p.rows || []).map((row) => {
      const details = (row.errors || []).concat(row.warnings || []).map(importEsc).join("<br>");
      const statusClass = row.status === "Error" ? "text-danger" : (row.status === "Ready" ? "text-success" : "text-muted");
      return '<tr><td>' + row.row_number + '</td><td class="' + statusClass + '"><b>' + importEsc(row.status) +
        '</b></td><td>' + importEsc(row.values.customer_name || row.values.project_name || "") +
        '</td><td>' + importEsc(row.values.customer || "") + '</td><td>' + details + '</td></tr>';
    }).join("");
    this.$main.find(".crm-import-results").html(
      summary + '<div style="overflow-x:auto"><table class="table table-bordered"><thead><tr><th>' + __("CSV Row") +
      '</th><th>' + __("Result") + '</th><th>' + __("Record") + '</th><th>' + __("Customer ID") +
      '</th><th>' + __("Validation details") + '</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5">' + __("The CSV has no data rows.") + '</td></tr>') +
      '</tbody></table></div><button class="btn btn-primary crm-import-confirm" ' +
      (p.errors || !p.ready ? "disabled" : "") + '>' + __("Import " + p.ready + " New Records") + '</button>'
    );
    this.$main.find(".crm-import-confirm").on("click", () => this.confirmImport());
  }

  confirmImport() {
    if (!this.preview || this.preview.errors || !this.preview.ready) return;
    frappe.confirm(
      __("Create {0} new {1} record(s)? Existing records will be skipped and never overwritten.", [this.preview.ready, this.target]),
      () => {
        frappe.call({
          method: "company_crm.api.import_csv_records",
          args: { target: this.target, csv_text: this.csvText },
          freeze: true,
          freeze_message: __("Creating new records...")
        }).then((r) => {
          const result = r.message || {};
          frappe.msgprint({
            title: __("Import complete"),
            message: __("Created: {0}<br>Skipped existing/duplicate rows: {1}", [result.created_count || 0, result.skipped_count || 0]),
            indicator: "green"
          });
          this.reset();
        }).catch((error) => frappe.msgprint({
          title: __("Import stopped"),
          message: importEsc(error.message || __("No records were imported. Review the CSV and try again.")),
          indicator: "red"
        }));
      }
    );
  }
}
