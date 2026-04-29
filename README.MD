# ApprovalFlow — Hierarchical Approval System

A full-stack web application for managing document approval workflows inside an organization. Engineers submit requests with PDF attachments, and those requests are routed up the management chain for approval based on the requested amount.

---

## What it does

- **Engineers** create approval requests with a title, description, amount, category, and an optional PDF attachment.
- The system automatically determines how many approvers are needed based on the amount, then routes the request up the role hierarchy (Manager → Director → VP → CFO).
- **Approvers** review each pending request, view the attached PDF directly in the browser, optionally annotate or sign it with a built-in PDF editor, then approve or reject it.
- When approving, an approver can optionally forward the request to a higher-level approver.
- When rejecting, a notification is sent to the original submitter explaining the reason.
- **Admins** (and CFOs) can manage users: create, edit, delete, and reset passwords.

---

## Role hierarchy

| Role | Can submit requests | Can approve | Admin panel |
|---|---|---|---|
| `engineer` | Yes | No | No |
| `employee` | No | No | No |
| `manager` | No | Yes | No |
| `director` | No | Yes | No |
| `vp` | No | Yes | No |
| `cfo` | No | Yes | Yes (backup) |
| `admin` | No | No | Yes |

---

## Approval tiers (by amount)

| Amount | Approvers required |
|---|---|
| ≤ $1,000 | 1 (Manager) |
| $1,001 – $5,000 | 2 (Manager + Director) |
| $5,001 – $10,000 | 3 (Manager + Director + VP) |
| $10,001 – $25,000 | 4 (Manager + Director + VP + CFO) |
| > $25,000 | 5 |

---

## Tech stack

### Backend (`/server`)
- **Node.js + Express 5** — REST API
- **better-sqlite3** — embedded SQLite database (`signer.db`)
- **bcryptjs** — password hashing
- **jsonwebtoken** — JWT-based authentication (24 h expiry)
- **multer** — PDF file uploads (10 MB limit, stored in `server/uploads/`)
- **express-validator** — input validation

### Frontend (`/client`)
- **React 19** — SPA
- **React Router v6** — client-side routing
- **Axios** — HTTP client (proxied to `localhost:5000` in dev)
- **pdf-lib** — write text and signatures into PDF files in the browser
- **pdfjs-dist** — render PDF pages on a `<canvas>` for in-browser preview
- **Tailwind CSS** (utility classes used throughout)

---

## Project structure

```
Signer/
├── server/
│   ├── index.js          # Express app, all API routes, DB init
│   ├── constants.js      # ROLE_HIERARCHY and ALL_ROLES arrays
│   ├── signer.db         # SQLite database (auto-created on first run)
│   └── uploads/          # Uploaded and edited PDFs
├── client/
│   └── src/
│       ├── App.js                        # Root component, auth state, routing
│       └── components/
│           ├── Login.js                  # Login form + demo credentials list
│           ├── Sidebar.js                # Navigation, role-aware links
│           ├── Header.js                 # Top bar
│           ├── Dashboard.js              # Stats + recent requests summary
│           ├── CreateRequest.js          # Form to submit a new request (engineer only)
│           ├── MyApprovals.js            # Pending approvals + inline PDF editor
│           ├── CompletedApprovals.js     # History of past approve/reject decisions
│           ├── SubmittedRequests.js      # Engineer's own submitted requests
│           └── AdminPanel.js             # User management (admin / CFO)
├── Dockerfile
├── docker-entrypoint.sh
└── .dockerignore
```

---

## Database schema

**users** — `id, name, email, role, password_hash, created_at`

**requests** — `id, title, description, amount, category, attachment_path, status (pending/approved/rejected), user_id, created_at`

**approvals** — `id, request_id, approver_id, status (pending/approved/rejected), comments, created_at, updated_at`

**notifications** — `id, user_id, request_id, title, message, type (rejection/approval/info), read_status, created_at`

---

## API reference

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/login` | — | Login, returns JWT |
| GET | `/api/auth/me` | JWT | Current user info |
| POST | `/api/requests` | JWT (engineer) | Create request + upload PDF |
| GET | `/api/requests/my` | JWT | My submitted requests |
| GET | `/api/approvals/pending` | JWT | My pending approvals |
| GET | `/api/approvals/completed` | JWT | My completed approvals |
| PUT | `/api/approvals/:id` | JWT | Approve or reject (+ optional edited PDF upload) |
| GET | `/api/users/approvers` | JWT | Users with a higher role than mine |
| GET | `/api/notifications` | JWT | My notifications |
| PUT | `/api/notifications/:id/read` | JWT | Mark notification read |
| GET | `/api/users` | JWT (admin) | All users |
| POST | `/api/admin/users` | JWT (admin) | Create user |
| PUT | `/api/admin/users/:id` | JWT (admin) | Update user |
| DELETE | `/api/admin/users/:id` | JWT (admin) | Delete user |
| POST | `/api/admin/users/:id/reset-password` | JWT (admin) | Reset password |
| GET | `/api/admin/stats` | JWT (admin) | System statistics |
| GET | `/api/admin/requests` | JWT (admin) | All requests |
| GET | `/api/files/:filename` | — | Serve uploaded PDF |

---

## In-browser PDF editor

When a pending approval has an attached PDF, approvers get a full editor embedded in the review modal:

- **Render** — PDF pages are drawn onto an HTML `<canvas>` using PDF.js at 1.5× scale.
- **Add text** — type text, choose font size and color, click anywhere on the PDF to place it.
- **Add signature** — draw a signature on a popup canvas; click to place it on the page.
- **Edit mode** — drag/move any placed element; double-click text to edit it inline; Delete key or button removes the selected element.
- **Save** — pdf-lib writes all annotations into the PDF binary. The result is auto-saved when the approver clicks Approve/Reject, and the edited PDF replaces the original so the next approver always sees the most recent annotated version.

---

## Running locally

### Prerequisites
- Node.js 18+

### Server
```bash
cd server
npm install
node index.js          # listens on port 5000
# or for development:
npm run dev            # uses nodemon for auto-restart
```

### Client
```bash
cd client
npm install
npm start              # listens on port 3000, proxied to localhost:5000
```

### Default accounts (created automatically on first run)

| Role | Email | Password |
|---|---|---|
| Employee | employee@company.com | password123 |
| Engineer | engineer@company.com | password123 |
| Manager | manager@company.com | password123 |
| Director | director@company.com | password123 |
| VP | vp@company.com | password123 |
| CFO | cfo@company.com | password123 |
| Admin | admin@company.com | admin123 |

---

## Running with Docker

```bash
docker build -t approvalflow .
docker run -p 3000:3000 -p 5000:5000 approvalflow
```

The entrypoint starts both the Express server (port 5000) and a static file server for the React build (port 3000) using `concurrently`.

To persist the database and uploads between container restarts:

```bash
docker run --rm \
  -p 3000:3000 -p 5000:5000 \
  -v "$(pwd)/server/uploads:/app/server/uploads" \
  -v "$(pwd)/server/signer.db:/app/server/signer.db" \
  approvalflow
```

---

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` / `SERVER_PORT` | `5000` | Express server port |
| `CLIENT_PORT` | `3000` | Static file server port (Docker only) |
| `JWT_SECRET` | `your-secret-key-change-in-production` | JWT signing secret — **change this in production** |
| `NODE_ENV` | `production` (Docker) | Node environment |

---

## Security notes

- Passwords are hashed with bcrypt (cost factor 10).
- All routes except login require a valid JWT in the `Authorization: Bearer <token>` header.
- Only the `engineer` role can create requests; admin routes are restricted to `admin` (and `cfo` as fallback).
- File uploads are restricted to PDFs only (MIME type check) with a 10 MB size limit.
- An admin cannot delete or downgrade their own account.
- SQL injection is prevented throughout by using prepared statements (`better-sqlite3`).
