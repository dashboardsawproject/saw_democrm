app_name = "company_crm"
app_title = "Company CRM"
app_publisher = "Company"
app_description = "Company CRM and Project Workflow Dashboard"
app_email = "admin@example.com"
app_license = "mit"
required_apps = ["erpnext"]

before_install = "company_crm.install.create_roles"
after_install = "company_crm.install.after_install"

permission_query_conditions = {
    "CRM Project": "company_crm.permissions.project_query",
}
has_permission = {
    "CRM Project": "company_crm.permissions.project_has_permission",
}

scheduler_events = {
    "daily": ["company_crm.company_crm.doctype.crm_project.crm_project.refresh_all_health"],
}
