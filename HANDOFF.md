# HANDOFF

## Current branch
- Repository: dashboardsawproject/saw_democrm
- Original development branch: crm-company-deployment
- Deployment preparation branch: cloud-deployment-prep
- The main branch has not been changed by this work.
- The custom app has not been installed on the shared Frappe Cloud site.
- Deployment preparation is isolated on `cloud-deployment-prep`; `crm-company-deployment` and `main` are preserved.
- Custom singleton settings use `Company CRM Settings` to avoid collision with ERPNext's native `CRM Settings` DocType.
- Cloud installation must target a dedicated site controlled by the user; do not install on the shared team site.

## Implemented
- CRM Project workflow and dashboard
- Fixed 11-stage template validation
- Permission-aware Customer directory using ERPNext Customer
- Permission-aware Employee directory using ERPNext Employee
- Customer/Employee navigation from the CRM dashboard
- Payment tracking, customer signoff, support handover fields and finance field-level permissions
- Operational CRM reports with CSV export
- Manager-only CSV and XLSX Import Centre for Customers and CRM Projects with preview, row validation, duplicate skipping, no-overwrite behavior and explicit confirmation
- GitHub Actions static validation

## Verification status
- Latest GitHub Actions run: to be checked after the XLSX commits.
- Static checks cover Python syntax, JSON structure, JavaScript syntax, selected permission safeguards and demo-data isolation.
- Not yet verified on a Frappe v16 runtime: app installation, migration, Desk routes, native Customer/Employee permissions, CRUD, project assignment counts or end-to-end workflow.
- Customer and Employee pages rely on the signed-in user's existing ERPNext read permissions. Create/edit actions open the standard ERPNext forms and rely on native create/write permissions.

## Next development
1. Complete Reports, payment tracking, signoff and support handover.
2. Build CSV/Excel import centre.
3. Plan Vtiger migration/integration as a later phase.
4. Add XLSX/Excel support and later assess Vtiger migration/integration requirements.\n5. Perform a controlled Frappe v16 site test only after code review and explicit approval for installation.
