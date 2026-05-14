# Signer MVP Plan

## Product goal
Help organizations replace email-based invoice approvals with a simple, traceable workflow:

1. submit invoice/request
2. assign approver(s)
3. approve or reject
4. keep an audit trail

---

## Keep for the MVP

### 1) Authentication and role-based access
Keep login and role-aware routing/access control.

Why keep it:
- it is required for any internal approvals product
- it makes the demo feel real
- you already have JWT auth and role checks in place

Keep in simplified form:
- submitter
- approver
- admin

Do **not** force the demo to depend on many different org titles.

### 2) Request creation with amount, title, description, and PDF attachment
Keep the request creation flow and PDF upload.

Why keep it:
- this is the core entry point of the product
- the PDF is central to the invoice use case
- amount is useful if you later want approval rules

MVP version:
- title
- amount
- short description
- PDF upload
- optional category

### 3) Pending approvals queue
Keep the pending approvals list.

Why keep it:
- this is one of the most important screens in the product
- it proves the workflow is functioning
- it is where the value becomes obvious for approvers

### 4) Approve / reject actions with comments
Keep approve/reject and rejection reason/comments.

Why keep it:
- this is the decision engine of the app
- comments create accountability and context

### 5) Submitted requests tracking
Keep the request history/status view for the submitter.

Why keep it:
- the original pain was losing track in email
- a clean status page is part of the value proposition

### 6) Basic admin user management
Keep a lightweight admin function for demo setup.

Why keep it:
- you need a practical way to create demo users and roles
- it helps pilot customers test the system

MVP version:
- create user
- list users
- assign role

---

## Remove or defer from the MVP

### 1) Built-in PDF editor and signature drawing
Remove from MVP or move to phase 2.

Why remove it:
- it adds a lot of complexity
- it is not the main pain you described
- the stronger problem is routing, visibility, and audit trail
- signing on behalf of superiors is a compliance/process issue, not mainly a drawing-on-PDF issue

For MVP instead:
- preview/download attached PDF
- approve/reject with comments

### 2) Deep hierarchical role chain (Manager -> Director -> VP -> CFO)
Simplify heavily.

Why remove it:
- too many hardcoded org assumptions
- makes onboarding harder
- good for a custom internal tool, weak for a broader startup MVP

For MVP instead:
- either single approver
- or 2-step approval max
- or configurable approver list per request

### 3) Manual forwarding to a higher approver during approval
Defer it.

Why remove it:
- it complicates the mental model
- it overlaps with approval-routing logic
- it is not essential for the first usable version

### 4) Full admin dashboard statistics
Trim it.

Why remove it:
- investor demos care more about the core workflow than internal admin analytics
- stats are nice but not what makes the product useful initially

Keep only simple counts if already easy.

### 5) Password reset UI and heavy user-admin flows
Defer most of it.

Why remove it:
- useful operationally, but not part of the product's first proof of value
- adds maintenance surface before you have users

### 6) Too many categories / enterprise-style options
Simplify them.

Why remove it:
- every extra option makes the product feel heavier
- you want fast submission and fast approval

---

## Missing features you should build next

### 1) Explicit approval timeline / audit trail
Add a clear activity log on each request.

Needed because:
- this directly solves the email-loss problem
- it is one of the most convincing features in a demo

Each request should show:
- created by
- created at
- sent to approver
- approved/rejected by whom
- comments
- timestamps

### 2) Email notifications or in-app action alerts that matter
You already have notifications in the backend, but the MVP should make them visible and useful.

Needed because:
- approvers need to know when action is required
- submitters need to know when something is rejected or approved

MVP version:
- in-app notification badge/list
- optional email later

### 3) Simple configurable approval rule
Add a basic rule system without hardcoding a whole executive ladder.

Needed because:
- different organizations have different approval paths
- this makes the app more reusable beyond one workplace

MVP version:
- requests under X: one approver
- requests over X: two approvers

### 4) Request details page
Add one dedicated page/modal for a single request.

Needed because:
- it becomes the place for status, PDF preview, comments, and history
- much cleaner than spreading information across tables only

### 5) Better status states
Use more precise states than only pending/approved/rejected.

Recommended:
- draft (optional)
- pending
- in_review
- approved
- rejected

### 6) Basic organization setup model
Add a lightweight organization/company concept later in MVP+ if you want this to become a real product.

Needed because:
- investors will eventually ask how multiple companies use it safely
- right now the app looks more like a single-company internal system

Not urgent for first demo, but important before real deployment.

### 7) Better production readiness basics
Before talking seriously about deployment or pilots, add:
- environment config cleanup
- production auth/session review
- file storage plan
- backups
- error logging
- seed/demo data strategy

---

## Recommended simple MVP scope

## MVP statement
A staff member uploads an invoice/request as a PDF, submits it for approval, the assigned approver approves or rejects it with comments, and everyone can track the full status history in one place.

## MVP roles
- submitter
- approver
- admin

## MVP screens
1. Login
2. Dashboard
3. New Request
4. My Requests
5. Pending Approvals
6. Request Details
7. Simple Admin Users page

## MVP features
### Authentication
- login
- logout
- protected routes

### Request submission
- create request
- title
- amount
- description
- PDF upload
- assign approver

### Approval workflow
- approver sees pending requests
- open request details
- preview/download PDF
- approve or reject
- mandatory rejection reason
- optional approval comment

### Tracking
- submitter sees request status
- activity timeline / audit trail
- counts for pending/approved/rejected

### Admin
- create users
- assign roles
- basic user list

---

## Suggested feature cuts for your current codebase

### Keep now
- auth
- create request
- pending approvals
- completed/submitted request views
- basic dashboard
- lightweight admin user creation
- notifications if surfaced simply

### Cut now
- advanced PDF editing
- signature placement tools
- moving/deleting PDF annotations
- complex forwarding flows
- deep hierarchy assumptions
- heavy admin operations beyond basic setup

---

## Suggested build order

### Phase 1 - clean MVP demo
- simplify roles
- simplify approval routing
- keep PDF upload + preview only
- add request details page with audit timeline
- make notifications visible

### Phase 2 - pilot-ready
- configurable approval rules
- better admin setup
- email notifications
- company/org separation

### Phase 3 - investor / market test ready
- multi-tenant architecture
- compliance/security hardening
- integrations with accounting/ERP tools
- analytics and reporting

---

## One-sentence pitch
Signer helps organizations replace messy email-based invoice approvals with a clear workflow that tracks who submitted, reviewed, approved, or rejected every request.
