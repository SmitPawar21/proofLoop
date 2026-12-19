# ProofLoop

ProofLoop is a task tracker where a task is only closed once someone has checked the proof. An admin assigns a task, the contributor submits evidence (an image, a PDF or a link), and a reviewer approves it or rejects it with a reason. Every version, decision and action is kept.

Built with the MERN stack (MongoDB, Express, React, Node.js).

## The problem

In most task tools, "done" means someone ticked a checkbox. If a manager wants to know whether the work really happened, they ask for a screenshot in chat, and that proof gets lost. ProofLoop keeps the evidence, the review decision and the reason for it on the task itself.

## Features

- **Three roles:** admin, contributor and reviewer, enforced on the API, not only in the UI. New accounts are contributors; admins change roles.
- **Tasks:** admins create, edit, assign and delete tasks with a priority and deadline. Contributors see only their own tasks. Search and filters by status and priority.
- **Evidence:** contributors upload an image (PNG, JPEG or WebP, up to 5 MB) or a PDF (up to 10 MB), or submit a link, with a description. Files go to Cloudinary. File types are checked from the file's content, not its name.
- **Reviews:** reviewers approve, or reject with a required reason. A rejected submission can be corrected and resubmitted as a new version; an approved one is final and completes the task. If two reviewers click at the same moment, only one decision is saved.
- **Audit trail:** each task shows who created, assigned, edited, submitted, rejected and approved it, and when. Records are written by the server and can't be edited through the API.
- **Dashboards:** per-role numbers (for example tasks awaiting review, overdue tasks) counted from the live data.
- **Notifications:** in-app notices for new assignments and review decisions, with an unread count that refreshes every 30 seconds.
- **UI:** responsive (tables turn into cards on phones), with loading, empty and error states, confirmation dialogs and keyboard support.

## Tech stack

| Part | Technologies |
|---|---|
| Client | React 19, Vite, React Router 7, Tailwind CSS 4 |
| Server | Node.js, Express 5, Mongoose 9, JSON Web Tokens, bcrypt, Multer |
| Storage | MongoDB (Atlas in production), Cloudinary for files |
| Tests | Jest, Supertest, mongodb-memory-server (server); Vitest, React Testing Library (client) |

## Architecture

```
React SPA ──HTTPS + JWT──> Express API ──> MongoDB
                               └─────────> Cloudinary (evidence files)
```

- The client and server are separate packages (`client/`, `server/`). In development, Vite forwards `/api` to Express; in production the client calls `VITE_API_URL`.
- The server is organised as routes → middleware (`authenticate`, `authorize(role)`) → validators → controllers → Mongoose models. One error handler formats every error.
- The JWT holds only the user id. The user and their role are loaded from the database on every request, so role changes take effect immediately.
- Task and submission status only change through specific actions (start, submit, approve, reject). A review is saved with a conditional update that only matches a submission still awaiting review, which is how simultaneous decisions are prevented.

More detail: [Architecture](docs/ARCHITECTURE.md) · [Auth](docs/AUTH.md) · [Tasks](docs/TASKS.md) · [Evidence](docs/EVIDENCE.md) · [Reviews](docs/REVIEWS.md) · [Activity](docs/ACTIVITY.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md)

## Setup

Requirements: Node.js 20.19 or newer, and MongoDB (local, or a free Atlas cluster). Cloudinary is optional; without it only link evidence works.

```bash
git clone https://github.com/SmitPawar21/proofLoop.git
cd proofLoop

cd server
npm install
cp .env.example .env      # then set MONGO_URI and JWT_SECRET (see the comments in the file)

cd ../client
npm install
```

`client/.env` isn't needed for local development.

## Running

In two terminals:

```bash
cd server && npm run dev      # API on http://localhost:5000
cd client && npm run dev      # app on http://localhost:5173
```

Every new account is a contributor. To get started:

1. Register your own account in the app, then make it an admin:
   ```bash
   cd server && npm run make-admin -- you@example.com
   ```
2. Log in again. On the **Users** page you can make other accounts reviewers.

## Screenshots

| Admin overview | Task details and audit trail |
|---|---|
| ![Admin overview](screenshots/desktop-03-admin-overview.png) | ![Task details](screenshots/desktop-06-task-details-admin.png) |
| **Reviewing a submission** | **Rejecting with a reason** |
| ![Review](screenshots/desktop-12-review-submission.png) | ![Reject dialog](screenshots/desktop-13-reject-dialog.png) |
| **Contributor sees the feedback** | **Phone layout** |
| ![Feedback](screenshots/desktop-09-contributor-feedback.png) | ![Mobile](screenshots/mobile-04-task-details.png) |

All 26 desktop and mobile screenshots are in [`screenshots/`](screenshots/). They only show link evidence, because Cloudinary wasn't configured when they were taken.

## Tests

```bash
cd server && npm test     # 228 tests, uses an in-memory MongoDB
cd client && npm test     # 152 tests
cd client && npm run build
```

Neither suite needs a running server, a real database or Cloudinary. The server tests cover authentication, role checks, tasks, evidence uploads, reviews (including two reviewers at once), the audit trail, notifications, and a security file (injection attempts, forged tokens, login rate limiting). Before submission, the full workflow was also run in a real browser against both the dev and production builds. See [docs/TESTING.md](docs/TESTING.md).

## Deployment

Not deployed yet. The repository is prepared for Render (API, `render.yaml`) and Vercel (client, `client/vercel.json`) with MongoDB Atlas and Cloudinary. Settings and steps are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Known limitations

- The login token is kept in `localStorage`, and can't be revoked before it expires (one day).
- Uploaded files are public to anyone who has their URL.
- Any reviewer can review any submission; work isn't assigned to particular reviewers.
- Notifications are polled, so they can take up to 30 seconds to appear.
- No pagination; lists return every matching record.
- Real Cloudinary uploads haven't been tested end to end; Cloudinary is mocked in the tests.

## AI development experience

I built ProofLoop in eight stages, using an AI coding assistant for each one. Every stage started with a written spec of what to build and what not to build. The assistant read the existing code, wrote the changes and the tests, ran them, and reported back what changed and what was still missing. I set the order of the stages and the rules, decided what to keep, ran the app myself, and committed each stage.

What worked well was asking for tests together with each feature, and for an end-to-end run in a real browser before calling a stage done. The browser run found a bug that every unit test had missed: in production mode, the "file uploads are not configured" message was being replaced by "Internal server error". What needed watching was scope. The assistant sometimes needed small things the spec didn't mention (for example an admin endpoint to change roles), and those had to be called out and checked rather than taken for granted.

### Specific AI-assisted activities

Details for each are in [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md).

1. **Fixing the test database setup.** The server tests crashed with a MongoDB handshake error under Jest. The assistant traced it to the MongoDB driver loading a module in a way Jest blocks, and fixed it in the test helper only.
2. **Making simultaneous reviews safe.** It designed the review step as a single conditional database update, and wrote a test that sends two decisions at the same moment and checks that exactly one wins.
3. **Checking uploaded files by content.** Upload validation reads the first bytes of the file instead of trusting its name or browser-supplied type. Cloudinary is mocked so failures can be tested.
4. **Security review before submission.** It went through authentication, validation and error responses. It added login rate limiting and equal login timing, and wrote a 33-test security file.
5. **End-to-end QA against the production build.** It drove the whole workflow in headless Chrome. That found the production-only error-message bug, which got a fix and a regression test.
