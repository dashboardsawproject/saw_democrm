# TRACKER
Statuses: Not Started | In Progress | Implemented | Tested | Verified | Blocked.
"Tested" = checked in a sandbox only (compile + logic). Nothing is "Verified" until run on the ERPNext site.

| ID | Feature | Status | Where | Evidence / remaining |
|---|---|---|---|---|
| 1 | CRM Project + 11 auto-generated stages (template in CRM Settings) | Implemented | crm_project.py | Not run on site |
| 2 | Backend sequence: submit -> approve -> next unlocks; no skipping/reopening | Implemented | crm_project.py enforce_workflow | Site test needed |
| 3 | Closure emails + log, no duplicates | Implemented | crm_project.py send_closure_email | Needs Email Account + recipients |
| 4 | Health (On Track/At Risk/Stuck), daily refresh | Implemented | calculate_health, recalculate | Logic matches sample spec on paper |
| 5 | Roles, per-user visibility | Implemented | install.py, permissions.py | Roles now created in before_install; role tests pending |
| 6 | Duplicate-project guard (same customer + name) | Implemented (session 2) | before_insert | Site test needed |
| 7 | Stages visible on new-project form (set owners/dates at handover) | Implemented (session 2) | crm_project.js | Site test needed |
| 8 | Dashboard: cards (click to filter), search, 11-segment bars, charts | Implemented (session 2) | crm_dashboard.js, api.get_dashboard | Browser test needed |
| 9 | Stuck-project detail view | Implemented (session 2) | api.get_project_detail, dashboard JS | Browser test needed |
| 10 | Idempotent SAMPLE/DEMO data (12 active: 7/3/2 + 1 completed) | Implemented (session 2) | sample_data.py | Site run needed |
| 11 | Employees as ERPNext Employee records | Not Started | - | Demo owners are text names |
| 12 | Reports, payment/signoff tracking | Not Started | - | |
| 13 | CSV/Excel import, Vtiger | Not Started | - | |

Notes: demo notification rows have status "Demo" (no email sent). Stage owners in demo data are fictional names (owner_name field), no logins created.
