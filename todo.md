# Product Readiness TODO

## Database
- [ ] Migrate from SQLite to PostgreSQL or MySQL (SQLite serializes writes, no replication, no failover)
- [ ] Implement a database backup strategy
- [ ] Add database migrations system (e.g. Flyway, node-pg-migrate)

## Authentication & Security
- [ ] Implement JWT token revocation / session store so logout actually invalidates tokens
- [ ] Add self-service password reset via email (currently admin-only)
- [ ] Remove demo credentials from the login page UI
- [ ] Add two-factor authentication (2FA)
- [ ] Add SSO / OAuth integration (Active Directory, Okta, Google Workspace)
- [ ] Enforce HTTPS

## Notifications
- [ ] Implement email notifications (request submitted, approved, rejected, reminders)
- [ ] Replace 30-second polling in Header.js with WebSocket or SSE

## Workflows
- [ ] Support multi-level approval chains (manager → director → CFO)
- [ ] Add approval delegation
- [ ] Add escalation rules and deadlines
- [ ] Add automatic reminders for overdue approvals

## Data & Audit
- [ ] Implement immutable audit log (required for finance, legal, healthcare)
- [ ] Fix: deleting a user must not erase their history from the timeline
- [ ] Add data retention and archival policy

## Performance & Scalability
- [ ] Add pagination to all list views (requests, users, approvals)
- [ ] Add search and filtering on request lists
- [ ] Add date range filtering

## Testing
- [ ] Write unit tests for all server-side business logic
- [ ] Write integration tests for all API endpoints (against a real test database)
- [ ] Write end-to-end tests for critical user flows (submit, approve, reject)
- [ ] Set up CI pipeline to run tests on every push

## Monitoring & Operations
- [ ] Add structured logging (e.g. Winston, Pino)
- [ ] Add error tracking (e.g. Sentry)
- [ ] Add a /health endpoint for uptime monitoring
- [ ] Add metrics (request latency, error rates)
- [ ] Write a deployment guide (Docker, reverse proxy, environment variables)
- [ ] Document all required environment variables (JWT_SECRET, CLIENT_ORIGIN, DB config, SMTP)

## UX & Accessibility
- [ ] Add user onboarding / first-run guide
- [ ] Add in-app help / documentation
- [ ] Add ARIA labels and keyboard navigation support
- [ ] Test with a screen reader

## Code Quality (remaining)
- [ ] Replace all alert() / window.confirm() calls with inline UI (AdminPanel.js)
- [ ] Replace CDN-hosted PDF.js worker with a locally bundled one
- [ ] Add TypeScript
