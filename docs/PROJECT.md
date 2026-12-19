# ProofLoop

## Objective

ProofLoop lets organizations check that assigned work was actually done. Instead of a task being marked "done" on someone's word, it is closed only after evidence has been submitted and reviewed.

## Problem

In most task trackers, completing a task means clicking a checkbox. Managers then have to chase people for screenshots, links or files to confirm the work, and that proof ends up scattered across chat and email. There's no single record of what was submitted, who checked it, or why it was rejected.

## Core workflow

1. **Assign:** an organization creates a task and assigns it to a contributor.
2. **Submit:** the contributor finishes the work and attaches evidence (files, links, notes).
3. **Review:** a reviewer looks at the evidence and either approves it or rejects it with a reason.
4. **Loop:** a rejected task goes back to the contributor, who can resubmit. An approved task is closed.

Every submission and decision is kept, so the full history of a task stays visible.

## Status

- **Stage 1 (foundation):** done. Client and server setup, MongoDB connection, health check, error handling and tests.
- **Stage 2 (authentication):** done. Registration, login, JWT, admin/contributor/reviewer roles. See [AUTH.md](AUTH.md).
- **Stage 3 (task management):** done. Admins create and assign tasks; contributors view and start them. See [TASKS.md](TASKS.md).
- **Stage 4 (evidence submission):** done. Contributors submit images, PDFs (stored in Cloudinary) or links, with version history. See [EVIDENCE.md](EVIDENCE.md).
- **Stage 5 (review and verification):** done. Reviewers approve evidence or reject it with a reason; approval completes the task. See [REVIEWS.md](REVIEWS.md).
- **Stage 6 (activity):** done. Audit trail on every task, role dashboards counted from live records, and in-app notifications for assignments and review decisions. See [ACTIVITY.md](ACTIVITY.md).
- **Stage 7 (frontend polish):** done. Consistent components and colours, an admin overview, responsive layouts, loading, empty and error states, success messages, confirmation dialogs and keyboard support. See [TESTING.md](TESTING.md) and `screenshots/`.
- **Stage 8 (final QA and deployment preparation):** done. Full workflow checked in a browser against the dev and production builds, security review (login rate limiting, equal login timing, production error messages), deployment configuration for Render and Vercel. See [DEPLOYMENT.md](DEPLOYMENT.md). The app is not deployed yet.
