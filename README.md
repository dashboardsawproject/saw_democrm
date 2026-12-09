# Company CRM (Frappe + ERPNext)

## What is built (Session 1)
- CRM Project with 11 auto-generated stages (template editable in Company CRM Settings)
- Server-side strict sequence: submit -> approve -> next stage unlocks (all in validate, not frontend)
- Closure emails (configurable recipients, duplicate-proof, success/failure log)
- Health: On Track / At Risk / Stuck by configurable rule + daily refresh
- Dashboard page (cards, searchable table, delayed view, my tasks)
- Roles + per-user visibility, no deletion of completed projects

## Deploy on Frappe Cloud
1. Create a private GitHub repo, upload this folder's contents (pyproject.toml must be at repo root).
2. Frappe Cloud > your Bench > Apps > Add App > From GitHub > pick the repo > Deploy.
3. Site > Apps > Install "Company CRM". (ERPNext must already be installed.)
4. Site > Email Account: set up an outgoing email account. Open CRM Settings and add Sandeep ji's email.
5. Open /app/crm-dashboard.

## Added in session 2
- Sample data loader (dashboard button for System Manager, or `bench --site SITE execute company_crm.sample_data.load`) - idempotent, labelled DEMO
- 11-segment progress bar per project, clickable status cards, stuck-project detail view
- Stage list pre-filled on the New Project form; duplicate project guard
- Roles created before model sync (fixes first-install ordering risk)

## Added in session 3
- Customer directory reusing ERPNext Customer records, with search, type filter, linked CRM project counts and project history
- Employee directory reusing ERPNext Employee records, with search, status filter and active CRM stage-assignment workload
- Both directories open the standard ERPNext master form for create/edit; no parallel customer or employee master data is created
- Dashboard navigation to Customers and Employees
- Customer and Employee APIs check native ERPNext read permissions and CRM project visibility
- Project payment tracking with invoice reference, currency, amount received, outstanding balance and automatic Pending/Partially Paid/Paid/Overdue status
- Financial fields restricted to permission level 1 for System Manager, Project Manager, Account Manager and Management
- Customer signoff and detailed support handover fields
- Operational reports for project status, active/completed/delayed work, stage-wise progress, employee workload, payment follow-up, pending signoff and support handover
- CSV export from the CRM Reports page
- Daily recalculation refreshes payment overdue status as well as project health
- Manager-only CSV and Excel (.xlsx) Import Centre for ERPNext Customers and CRM Projects
- CSV/XLSX preview validates required fields, existing references, dates, priorities and duplicate rows before any insert (first worksheet for XLSX)
- Explicit confirmation required; existing records are skipped and never overwritten; 500-row / 2 MB limits
- XLSX support uses the declared openpyxl dependency; download the CSV template and open/save it in Excel if a template is needed
- CRM Settings now validates the fixed 11-stage sequence; project detail hides notification log details from users without permission

## ERPNext compatibility note
- The custom singleton DocType is `Company CRM Settings`; ERPNext owns the native `CRM Settings` DocType. Do not rename the custom DocType back to `CRM Settings`.
- Install first on a dedicated test site running Frappe/ERPNext v16. Do not install on a shared site without explicit site-owner approval and a backup.

## Still not built / not verified
- Vtiger migration/integration (requires Vtiger export/API access and field mapping)
- Employee/customer assignment administration beyond standard ERPNext forms
- Full Frappe Cloud install, migration, browser, permission and end-to-end tests

GitHub Actions checks syntax, JSON structure, JavaScript syntax and selected static safeguards. These are not a substitute for running the app on a Frappe v16 site.
