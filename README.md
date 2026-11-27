# Company CRM (Frappe + ERPNext)

## What is built (Session 1)
- CRM Project with 11 auto-generated stages (template editable in CRM Settings)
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

## Not built yet
Customer/Employee friendly screens, reports, Vtiger import tool, custom sidebar workspace, user guide.
Nothing here has been run on a live Frappe site yet.
