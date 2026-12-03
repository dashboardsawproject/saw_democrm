frappe.pages["crm-dashboard"].on_page_load = function (wrapper) {
  const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Project Dashboard"), single_column: true });
  wrapper.crm = new CRMDashboard(page);
};
frappe.pages["crm-dashboard"].on_page_show = function (wrapper) { wrapper.crm && wrapper.crm.load(); };

const C_SEG = { green: "#2e9d5b", amber: "#e8a317", red: "#d64545", blue: "#3b82c4", grey: "#cfd4da" };
const C_HEALTH = { "On Track": "#2e9d5b", "At Risk": "#e8a317", "Stuck": "#d64545", "Completed": "#3b82c4", "Active": "#6b7280" };
const esc = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

class CRMDashboard {
  constructor(page) {
    this.page = page; this.filter = null; this.q = "";
    this.$body = $(`<div style="padding:4px"></div>`).appendTo(page.main);
    $(`<style>
      .crm-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:14px}
      .crm-card{border:1px solid var(--border-color);border-radius:10px;padding:12px 14px;cursor:pointer;background:var(--card-bg)}
      .crm-card.sel{box-shadow:0 0 0 2px var(--primary)} .crm-card .n{font-size:30px;font-weight:700;line-height:1.1}
      .crm-card .l{font-size:12px;text-transform:uppercase;color:var(--text-muted)}
      .crm-tbl{width:100%;border-collapse:collapse;background:var(--card-bg);border:1px solid var(--border-color)}
      .crm-tbl th{font-size:11px;text-transform:uppercase;color:var(--text-muted);text-align:left;padding:8px 10px;border-bottom:1px solid var(--border-color)}
      .crm-tbl td{padding:10px;border-bottom:1px solid var(--border-color);vertical-align:middle}
      .crm-tbl tr.row{cursor:pointer} .crm-tbl tr.row:hover{background:var(--control-bg)}
      .crm-seg{display:inline-flex;gap:3px} .crm-seg i{display:block;width:16px;height:10px;border-radius:2px}
      .crm-pill{color:#fff;border-radius:12px;padding:2px 10px;font-size:12px;font-weight:600;white-space:nowrap}
      .crm-demo{font-size:10px;border:1px solid var(--border-color);border-radius:4px;padding:0 4px;margin-left:6px;color:var(--text-muted)}
      .crm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-top:16px}
      .crm-box{border:1px solid var(--border-color);border-radius:10px;padding:12px 14px;background:var(--card-bg)}
      .crm-bar{display:flex;align-items:center;gap:8px;margin:4px 0;font-size:12px}
      .crm-bar b{display:block;height:10px;background:var(--primary);border-radius:3px}
      .crm-scroll{overflow-x:auto} .crm-dg{display:grid;grid-template-columns:1.2fr 1fr;gap:16px}
      @media(max-width:900px){.crm-dg{grid-template-columns:1fr}}
      .crm-stage{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;border:1px solid var(--border-color);margin-bottom:6px}
      .crm-dot{width:12px;height:12px;border-radius:50%;flex:none}
      .crm-kv div{margin:5px 0} .crm-kv span{color:var(--text-muted);display:inline-block;min-width:140px}
    </style>`).appendTo(this.$body);
    this.$main = $(`<div></div>`).appendTo(this.$body);
    page.set_primary_action(__("New Project"), () => frappe.new_doc("CRM Project"));
    page.set_secondary_action(__("Refresh"), () => this.load());
    page.add_inner_button(__("My Tasks"), () => this.my_tasks());
    page.add_inner_button(__("Customers"), () => frappe.set_route("crm-customers"));
    page.add_inner_button(__("Employees"), () => frappe.set_route("crm-employees"));
    page.add_inner_button(__("Reports"), () => frappe.set_route("crm-reports"));
    if (frappe.user.has_role("System Manager") || frappe.user.has_role("Project Manager")) {
      page.add_inner_button(__("Import Centre"), () => frappe.set_route("crm-import-centre"));
    }
    this.search = page.add_field({ fieldname: "q", label: __("Search"), fieldtype: "Data",
      change: () => { this.q = (this.search.get_value() || "").toLowerCase(); this.data && this.render(); } });
    this.load();
  }

  load() {
    frappe.call({ method: "company_crm.api.get_dashboard" }).then((r) => { this.data = r.message; this.render(); });
  }

  render() {
    const d = this.data, c = d.cards;
    if (!d.projects.length) {
      this.$main.html(`<div class="crm-box" style="text-align:center;padding:40px"><h4>${__("No projects yet")}</h4>
        <p class="text-muted">${__("Create one with New Project")}${d.can_load_demo ? __(", or load clearly-labelled SAMPLE/DEMO data.") : "."}</p>
        ${d.can_load_demo ? `<button class="btn btn-primary btn-sm crm-load">${__("Load SAMPLE/DEMO data")}</button>` : ""}</div>`);
      this.$main.find(".crm-load").on("click", () => this.load_demo());
      return;
    }
    const cards = [[__("Active Projects"), c.active, "Active"], [__("On Track"), c.on_track, "On Track"],
      [__("At Risk"), c.at_risk, "At Risk"], [__("Stuck"), c.stuck, "Stuck"], [__("Completed"), c.completed, "Completed"]];
    const rows = d.projects.filter((p) => {
      if (this.filter === "Active" ? p.status === "Completed" : (this.filter && p.status !== this.filter)) return false;
      return !this.q || [p.project_name, p.customer, p.current_stage, p.owner].join(" ").toLowerCase().includes(this.q);
    });
    const bars = (o) => { const mx = Math.max(1, ...Object.values(o));
      return Object.entries(o).map(([k, v]) => `<div class="crm-bar"><span style="width:150px">${esc(k)}</span><b style="width:${Math.round(v / mx * 110) + 8}px"></b>${v}</div>`).join("") || `<span class="text-muted">${__("No data")}</span>`; };
    this.$main.html(`<div class="crm-cards">${cards.map((x) => `<div class="crm-card ${this.filter === x[2] ? "sel" : ""}" data-f="${x[2]}">
        <div class="n" style="color:${C_HEALTH[x[2]]}">${x[1]}</div><div class="l">${x[0]}</div></div>`).join("")}</div>
      <div class="crm-scroll"><table class="crm-tbl"><thead><tr><th>${__("Project / Customer")}</th><th>${__("Stage progress (11 steps)")}</th>
        <th>${__("Current stage")}</th><th>${__("Owner")}</th><th>${__("Days / planned")}</th><th>${__("Status")}</th><th>${__("Expected")}</th></tr></thead><tbody>
      ${rows.map((p) => `<tr class="row" data-n="${esc(p.name)}"><td><b>${esc(p.project_name)}</b>${p.is_demo ? '<span class="crm-demo">DEMO</span>' : ""}<br><span class="text-muted">${esc(p.customer)}</span></td>
        <td><div class="crm-seg">${p.segments.map((s) => `<i title="${esc(s.no + ". " + s.name + " - " + s.status)}" style="background:${C_SEG[s.color]}"></i>`).join("")}</div>
          <div class="text-muted" style="font-size:11px">${p.progress || 0}% ${__("complete")}</div></td>
        <td>${esc(p.current_stage || "")}${p.waiting_on ? `<br><span class="text-muted">${__("Waiting on")}: ${esc(p.waiting_on)}</span>` : ""}</td>
        <td>${esc(p.owner || "-")}</td><td>${p.status === "Completed" ? "-" : `${p.days_in_stage || 0}d <span class="text-muted">/ ${p.expected_days || 0}d</span>`}</td>
        <td><span class="crm-pill" style="background:${C_HEALTH[p.status] || "#6b7280"}">${esc(p.status)}</span></td><td>${esc(p.expected_completion || "-")}</td></tr>`).join("") ||
        `<tr><td colspan="7" class="text-muted">${__("No projects match.")}</td></tr>`}</tbody></table></div>
      <div class="text-muted" style="font-size:11px;margin-top:6px">${__("Green = closed, blue = current (on track), amber = current at risk, red = current stuck, grey = locked. Hover a segment for the stage name. Figures come from the database.")}</div>
      <div class="crm-grid"><div class="crm-box"><b>${__("Active projects by stage")}</b>${bars(d.by_stage)}</div>
        <div class="crm-box"><b>${__("Workload (active stages per owner)")}</b>${bars(d.workload)}</div>
        <div class="crm-box"><b>${__("Projects by customer")}</b>${bars(d.by_customer)}</div></div>`);
    this.$main.find(".crm-card").on("click", (e) => { const f = $(e.currentTarget).data("f"); this.filter = this.filter === f ? null : f; this.render(); });
    this.$main.find("tr.row").on("click", (e) => this.open($(e.currentTarget).data("n")));
  }

  load_demo() {
    frappe.call({ method: "company_crm.api.load_demo_data", freeze: true, freeze_message: __("Loading SAMPLE/DEMO data...") })
      .then((r) => { frappe.msgprint(`<b>Created:</b> ${esc((r.message.created || []).join(", ") || "none")}<br><b>Already existed:</b> ${esc((r.message.already_existed || []).join(", ") || "none")}`); this.load(); });
  }

  open(name) {
    frappe.call({ method: "company_crm.api.get_project_detail", args: { project: name } }).then((r) => this.detail(r.message));
  }

  detail(p) {
    const col = C_HEALTH[p.status] || "#6b7280";
    const dot = { Closed: C_SEG.green, Stuck: C_SEG.red, Locked: C_SEG.grey, "In Progress": C_SEG.blue, "Pending Approval": C_SEG.amber };
    const done = p.status === "Completed";
    const ln = p.last_notification;
    const hist = (p.history || []).map((h) => `<div style="margin:4px 0;font-size:12px"><span class="text-muted">${esc(h.creation.slice(0, 16))}</span> ${esc(h.content)}</div>`).join("") || `<span class="text-muted">${__("No comments yet.")}</span>`;
    this.$main.html(`<button class="btn btn-default btn-sm crm-back">&larr; ${__("All projects")}</button>
      <h3 style="margin:12px 0 2px">${esc(p.project_name)}${p.is_demo ? '<span class="crm-demo">DEMO</span>' : ""}</h3>
      <div class="text-muted">${esc(p.customer)} | ${p.progress || 0}% (${p.closed}/11) | <span class="crm-pill" style="background:${col}">${esc(p.status)}</span> |
        <a href="/app/crm-project/${encodeURIComponent(p.name)}">${__("Open project form (update stages)")}</a></div>
      <div class="crm-dg" style="margin-top:14px"><div>${p.tasks.map((t) => `<div class="crm-stage"><span class="crm-dot" style="background:${dot[t.display] || C_SEG.grey}"></span>
          <div style="flex:1"><b>${t.no}. ${esc(t.name)}</b> <span class="text-muted">- ${esc(t.display)}</span>
          <div class="text-muted" style="font-size:11px">${esc(t.owner || __("No owner"))}${t.completed_on ? " | " + __("closed") + " " + esc(t.completed_on) : t.due_date ? " | " + __("due") + " " + esc(t.due_date) : ""}${t.waiting_on && t.status !== "Closed" ? " | " + __("waiting") + ": " + esc(t.waiting_on) : ""}</div></div></div>`).join("")}</div>
        <div>${done ? `<div class="crm-box"><b>${__("Project complete")}</b><p class="text-muted">${__("All 11 stages are closed.")}</p></div>` : `
          <div class="crm-box" style="border-left:5px solid ${col}"><div class="text-muted" style="text-transform:uppercase;font-size:11px">${p.status === "Stuck" ? __("Stuck at stage") : __("Current stage")} ${p.current_no}</div>
            <div style="font-size:28px;font-weight:700">${p.days} ${__("days")} <span class="text-muted" style="font-size:14px">${__("in")} ${esc(p.current_name)} (${__("planned")}: ${p.planned} ${__("days")})</span></div>
            <div class="crm-kv" style="margin-top:8px"><div><span>${__("Waiting on")}</span><b>${esc(p.waiting_on || "-")}</b></div>
              <div><span>${__("Task owner")}</span><b>${esc(p.owner || "-")}</b></div><div><span>${__("Days overdue")}</span><b>${p.delay_days || 0}</b></div>
              <div><span>${__("Why this status")}</span>${esc(p.health_reason || "-")}</div><div><span>${__("Follow-up note")}</span>${esc(p.delay_reason || "-")}</div>
              <div><span>${__("Last notification")}</span>${ln ? `${__("Stage")} ${ln.stage_no} ${__("closed")} - ${esc(String(ln.sent_on).slice(0, 16))} (${esc(ln.status)}${ln.status === "Demo" ? ": no email sent" : ""})` : __("None recorded")}</div>
              <div><span>${__("Last activity")}</span>${esc(p.last_activity ? p.last_activity.slice(0, 16) : "-")}</div>
              <div><span>${__("Next available task")}</span>${esc(p.next_task || "-")}</div>
              <div><span>${__("Still locked")}</span>${p.locked.length ? esc(p.locked.join(", ")) : "-"}</div></div></div>`}
          <div class="crm-box" style="margin-top:12px"><b>${__("Payment Tracking")}</b>
            <div class="crm-kv"><div><span>${__("Invoice")}</span>${esc(p.invoice_ref || "-")}</div>
              <div><span>${__("Payment Status")}</span>${esc(p.payment_status || "Not Invoiced")}</div>
              <div><span>${__("Invoice Amount")}</span>${esc(p.currency || "")} ${esc(p.invoice_amount || 0)}</div>
              <div><span>${__("Received")}</span>${esc(p.currency || "")} ${esc(p.amount_received || 0)}</div>
              <div><span>${__("Outstanding")}</span>${esc(p.currency || "")} ${esc(p.outstanding_amount || 0)}</div>
              <div><span>${__("Due / Follow-up")}</span>${esc(p.payment_due_date || "-")} / ${esc(p.payment_follow_up_date || "-")}</div>
              <div><span>${__("Notes")}</span>${esc(p.payment_notes || "-")}</div></div>
            <div style="margin-top:8px"><b>${__("Customer Signoff")}</b></div>
            <div class="crm-kv"><div><span>${__("Status / Date")}</span>${esc(p.signoff_status || "Not Requested")} / ${esc(p.signoff_date || "-")}</div>
              <div><span>${__("Customer Representative")}</span>${esc(p.signoff_customer_rep || "-")}</div>
              <div><span>${__("Comments")}</span>${esc(p.signoff_comments || "-")}</div></div>
            <div style="margin-top:8px"><b>${__("Support Handover")}</b></div>
            <div class="crm-kv"><div><span>${__("Handover Date")}</span>${esc(p.handover_date || "-")}</div>
              <div><span>${__("Receiving Team")}</span>${esc(p.handover_team || "-")}</div>
              <div><span>${__("Confirmed")}</span>${p.handover_confirmed ? __("Yes") : __("No")}</div>
              <div><span>${__("Summary")}</span>${esc(p.handover_summary || "-")}</div>
              <div><span>${__("Known Issues")}</span>${esc(p.known_issues || "-")}</div>
              <div><span>${__("Pending Items")}</span>${esc(p.pending_items || "-")}</div></div>
          </div>
          <div class="crm-box" style="margin-top:12px"><b>${__("Comments & follow-ups")}</b>${hist}</div></div></div>`);
    this.$main.find(".crm-back").on("click", () => this.load());
  }

  my_tasks() {
    frappe.call({ method: "company_crm.api.get_my_tasks" }).then((r) => {
      const t = r.message || [];
      this.$main.html(`<button class="btn btn-default btn-sm crm-back">&larr; ${__("All projects")}</button><table class="crm-tbl" style="margin-top:10px"><thead><tr><th>${__("Project")}</th><th>${__("Task")}</th><th>${__("Status")}</th><th>${__("Due")}</th></tr></thead><tbody>${
        t.map((x) => `<tr class="row" data-n="${esc(x.parent)}"><td>${esc(x.parent)}</td><td>${x.stage_no}. ${esc(x.stage_name)}</td><td>${esc(x.status)}</td><td>${esc(x.due_date || "")}</td></tr>`).join("") || `<tr><td colspan="4" class="text-muted">${__("No tasks assigned to you.")}</td></tr>`}</tbody></table>`);
      this.$main.find(".crm-back").on("click", () => this.load());
      this.$main.find("tr.row").on("click", (e) => this.open($(e.currentTarget).data("n")));
    });
  }
}
