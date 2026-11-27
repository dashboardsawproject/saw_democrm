frappe.pages['crm-dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __('Project Dashboard'), single_column: true });
	const esc = frappe.utils.escape_html;
	const colors = { 'On Track': '#16a34a', 'Completed': '#16a34a', 'At Risk': '#d97706', 'Stuck': '#dc2626', 'Active': '#6b7280' };
	const $root = $('<div></div>').appendTo(page.main);
	let projects = [];

	page.set_primary_action(__('New Project'), () => frappe.new_doc('CRM Project'));
	page.add_inner_button(__('Delayed Projects'), () => load_delayed());
	page.add_inner_button(__('My Tasks'), () => load_tasks());
	page.set_secondary_action(__('Refresh'), () => load());
	const $search = page.add_field({ fieldname: 'q', label: __('Search'), fieldtype: 'Data', change: () => draw_table() });

	const badge = s => `<span style="background:${colors[s] || '#6b7280'};color:#fff;padding:2px 10px;border-radius:12px;font-size:12px">${esc(s)}</span>`;
	const card = (l, v, c) => `<div style="flex:1;min-width:120px;border:1px solid var(--border-color);border-top:4px solid ${c};border-radius:8px;padding:12px;margin:6px">
		<div style="font-size:26px;font-weight:600">${v}</div><div class="text-muted">${l}</div></div>`;

	function load() {
		frappe.call({ method: 'company_crm.api.get_dashboard', callback: r => {
			const c = r.message.cards; projects = r.message.projects;
			$root.html(`<div style="display:flex;flex-wrap:wrap">${card(__('Total Projects'), c.total, '#2563eb')}${card(__('Active'), c.active, '#6b7280')}
				${card(__('On Track'), c.on_track, '#16a34a')}${card(__('At Risk'), c.at_risk, '#d97706')}${card(__('Stuck'), c.stuck, '#dc2626')}${card(__('Completed'), c.completed, '#16a34a')}</div>
				<div id="crm-table" style="margin-top:12px"></div>`);
			draw_table();
		}});
	}
	function draw_table() {
		const q = ((page.fields_dict.q && page.fields_dict.q.get_value()) || '').toLowerCase();
		const rows = projects.filter(p => !q || [p.project_name, p.customer, p.current_stage].join(' ').toLowerCase().includes(q));
		$('#crm-table').html(`<table class="table table-bordered"><thead><tr><th>${__('Project')}</th><th>${__('Customer')}</th><th>${__('Current Stage')}</th>
			<th>${__('Days')}</th><th>${__('Progress')}</th><th>${__('Status')}</th></tr></thead><tbody>${rows.map(p => `
			<tr style="cursor:pointer" data-name="${esc(p.name)}"><td>${esc(p.project_name)}</td><td>${esc(p.customer)}</td><td>${esc(p.current_stage || '')}</td>
			<td>${p.days_in_stage || 0}</td><td>${p.progress || 0}%</td><td>${badge(p.status)}</td></tr>`).join('')}</tbody></table>`)
			.find('tr[data-name]').on('click', function () { frappe.set_route('Form', 'CRM Project', $(this).data('name')); });
	}
	function load_delayed() {
		frappe.call({ method: 'company_crm.api.get_delayed_projects', callback: r => {
			$('#crm-table').html((r.message || []).map(p => `<div style="border:1px solid var(--border-color);border-left:5px solid ${colors[p.status]};border-radius:8px;padding:12px;margin:8px 0;cursor:pointer" data-name="${esc(p.name)}">
				<b>${esc(p.project_name)}</b> - ${esc(p.customer)} ${badge(p.status)}<br>
				${__('Stuck at')}: ${esc(p.current_stage)} &middot; ${__('Planned')}: ${p.expected_days}d &middot; ${__('Actual')}: ${p.days_in_stage}d (${__('delay')} ${p.delay_days}d)<br>
				${__('Waiting on')}: ${esc(p.waiting_on || '-')} &middot; ${__('Owner')}: ${esc(p.current_owner || '-')} &middot; ${__('Last email')}: ${esc(p.last_notification || '-')}<br>
				${__('Reason')}: ${esc(p.delay_reason || '-')} &middot; ${__('Next')}: ${esc(p.next_stage)}</div>`).join('') || `<p class="text-muted">${__('No delayed projects')}</p>`)
				.find('[data-name]').on('click', function () { frappe.set_route('Form', 'CRM Project', $(this).data('name')); });
		}});
	}
	function load_tasks() {
		frappe.call({ method: 'company_crm.api.get_my_tasks', callback: r => {
			$('#crm-table').html(`<table class="table table-bordered"><thead><tr><th>${__('Project')}</th><th>${__('Task')}</th><th>${__('Status')}</th><th>${__('Due')}</th></tr></thead><tbody>${
				(r.message || []).map(t => `<tr style="cursor:pointer" data-name="${esc(t.parent)}"><td>${esc(t.parent)}</td><td>${t.stage_no}. ${esc(t.stage_name)}</td><td>${esc(t.status)}</td>
				<td style="color:${t.due_date && t.due_date < frappe.datetime.get_today() ? '#dc2626' : 'inherit'}">${esc(t.due_date || '')}</td></tr>`).join('')}</tbody></table>`)
				.find('tr[data-name]').on('click', function () { frappe.set_route('Form', 'CRM Project', $(this).data('name')); });
		}});
	}
	load();
};
