# TRACKER
Statuses: Not Started | In Progress | Implemented | Tested | Verified | Blocked.
"Tested" = checked in a sandbox only (compile + logic). Nothing is "Verified" until run on the ERPNext site.

| ID | Feature | Status | Where | Evidence / remaining |
|---|---|---|---|---|
| 1 | CRM Project + 11 auto-generated stages (template in Company CRM Settings) | Implemented | crm_project.py | Not run on site |
| 2 | Backend sequence: submit -> approve -> next unlocks; no skipping/reopening | Implemented | crm_project.py enforce_workflow | Site test needed |
| 3 | Closure emails + log, no duplicates | Implemented | crm_project.py send_closure_email | Needs Email Account + recipients |
| 4 | Health (On Track/At Risk/Stuck), daily refresh | Implemented | calculate_health, recalculate | Logic matches sample spec on paper |
| 5 | Roles, per-user visibility | Implemented | install.py, permissions.py | Roles now created in before_install; role tests pending |
| 6 | Duplicate-project guard (same customer + name) | Implemented (session 2) | before_insert | Site test needed |
| 7 | Stages visible on new-project form (set owners/dates at handover) | Implemented (session 2) | crm_project.js | Site test needed |
| 8 | Dashboard: cards (click to filter), search, 11-segment bars, charts | Implemented (session 2) | crm_dashboard.js, api.get_dashboard | Browser test needed |
| 9 | Stuck-project detail view | Implemented (session 2) | api.get_project_detail, dashboard JS | Browser test needed |
| 10 | Idempotent SAMPLE/DEMO data (12 active: 7/3/2 + 1 completed) | Implemented (session 2) | sample_data.py | Site run needed |
| 11 | Employee directory using ERPNext Employee records; linked CRM stage workload | Implemented | api.py, crm_employees page | Uses standard Employee forms; native Employee permissions and site testing required |
| 12 | Customer directory using ERPNext Customer records; linked CRM project history | Implemented | api.py, crm_customers page | Uses standard Customer forms; native Customer permissions and site testing required |
| 13 | Payment tracking, balance validation, signoff and support handover fields | Implemented | CRM Project DocType, crm_project.py, api.py | Finance fields permission level 1; site workflow and accounting review required |
| 14 | Operational reports (status, delayed, stage-wise, workload, payment, signoff, handover) + CSV export | Implemented | api.get_crm_report, crm_reports page | Static CI only; site permission and export testing required |
| 15 | CSV import centre for Customer and CRM Project with preview, validation, duplicate skip and no-overwrite | Implemented | api.py, crm_import_centre page | Manager-only; CSV site tests required |
| 16 | XLSX/Excel import for Customer and CRM Project | Implemented | api.py, crm_import_centre page, pyproject.toml | First worksheet, 500 rows / 2 MB, preview before import, duplicate skip and no-overwrite; runtime tests pending |
| 17 | Vtiger migration/integration | Not Started | - | Confirm available Vtiger export/API access, field mapping and duplicate rules before implementation |

Notes: demo notification rows have status "Demo" (no email sent). Stage owners in demo data are fictional names (owner_name field), no logins created. Customer and Employee directories reuse ERPNext standard records and do not create duplicate CRM master records. GitHub CI checks syntax, JSON, page scripts and selected static safeguards; it is not an ERPNext runtime test.
