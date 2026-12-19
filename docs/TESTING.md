# Testing

ProofLoop has two independent test suites: one per package. Neither needs a running server, a real database or Cloudinary.

## Running the tests

```bash
# Backend: Jest + Supertest against an in-memory MongoDB
cd server
npm install
npm test                         # all suites
npx jest tests/reviews.test.js   # one file
npx jest -t "concurrent"         # tests whose name matches

# Frontend: Vitest + React Testing Library in jsdom
cd client
npm install
npm test                         # all tests, once
npm run test:watch               # re-run on save
npx vitest run src/pages/TaskFormPage.test.jsx
```

The first backend run downloads a MongoDB binary for `mongodb-memory-server` (about 100 MB, cached afterwards). Backend tests never touch the database in `MONGO_URI`.

Also run `npm run build` in `client/` to catch build errors the tests can't see.

## How the suites are built

| | Backend (`server/tests`) | Frontend (`client/src/**/*.test.jsx`) |
|---|---|---|
| Runner | Jest 30 | Vitest |
| Requests | Supertest calls the Express app directly (no open port) | `fetch` and `XMLHttpRequest` are replaced by fakes in `src/test/utils.jsx` |
| Database | `mongodb-memory-server`, emptied after every test | none; each test describes the API responses it needs |
| External services | Cloudinary is replaced by `jest.mock` | none |
| Helpers | `tests/helpers/db.js`, `tests/helpers/users.js` (create a user + token) | `signInAs(user, routes)`, `renderApp(path)`, `mockUpload()`, `makeTask()`, `makeSubmission()` |

Frontend tests render the whole app at a URL and use it the way a person would: by visible text, labels and roles, with `user-event` for clicks and typing. They fail if an accessible name changes, which is deliberate.

## Workflows covered

**Backend (228 tests)**

- **Auth and roles:** register, login, duplicate emails, invalid input, invalid and expired tokens, role checks on every protected route, admin-only role changes.
- **Tasks:** create, edit, delete, assign to contributors only, validation of required fields and deadlines, what each role can see, search and filters.
- **Evidence:** image, PDF and link submissions, file type checked by content, size limits, upload failures, only the assignee may submit, one pending version at a time, resubmission after rejection.
- **Reviews:** approve, reject with a required reason, no second decision, two reviewers deciding at the same moment (exactly one wins), task status kept in step, review history.
- **Security** (`security.test.js`): MongoDB operator objects in login, register, task, role and review bodies are refused; operators and regex characters in query strings are ignored or treated as plain text; malformed ids on every route; broken and oversized JSON; forged tokens (`alg: none`, wrong secret, wrong algorithm, wrong scheme); password hashes never appear in responses; the same answer for an unknown email and a wrong password; the login limiter; another contributor's task is hidden on every task route.
- **Error handling:** unexpected 5xx messages are hidden in production, while messages written for the user (like "File uploads are not configured") are kept. This test was added in Stage 8 after the end-to-end run found the bug.
- **Activity:** audit records for every action, records can't be changed or deleted, the admin activity feed, dashboard numbers checked against database counts, notification recipients, read and unread, no access to other users' notifications.

**Frontend (152 tests)**

- **Navigation:** each role's menu and the current page, the mobile menu, the skip link, redirects for signed-out users and wrong roles, logout.
- **Dashboards:** statistics for each role, the admin overview (urgent tasks, team workload, recent activity), the task list, the review queue and history.
- **Forms:** login, register, task and evidence forms. Errors appear next to each field, focus moves to the first invalid field, and server errors are shown.
- **Submissions:** uploads with progress, type and size errors, failures that keep the form filled in, resubmission after a rejection.
- **Approve and reject:** confirmation dialogs, the required reason, double clicks, another reviewer deciding first, the feedback shown to the contributor.
- **Loading, empty and error states:** a loading message for every page, retry after a failed load, "not found" pages, empty lists with a next step, clearing filters.
- **Keyboard:** dialogs take focus, keep Tab inside, close on Escape and return focus; arrow keys switch the review tabs; Escape closes notifications.
- **Notifications:** unread count, polling, marking as read, opening the related page.

## Manual check at desktop and mobile sizes

`screenshots/` holds desktop (1440 × 900) and mobile (390 × 844) captures of every main screen, taken from the real app with demo data. To repeat the check:

1. Start the server against a throwaway database: `MONGO_URI=mongodb://127.0.0.1:27017/proofloop_demo npm run dev`.
2. Start the client and register an admin, a contributor and a reviewer. Use `npm run make-admin` and the Users page to set the roles.
3. In the browser's device toolbar, check every page at about 390 px wide: nothing should scroll sideways, task tables turn into cards, and the menu button replaces the navigation links.
4. Using only the keyboard, tab through a page, open and close a dialog, and switch review tabs with the arrow keys.

## End-to-end check (Stage 8)

Before submission the whole workflow was run in a real browser (headless Chrome) against the real server and a throwaway local MongoDB database, twice: once with the Vite dev server and once with the production build (`vite build`, `NODE_ENV=production`, the API on a separate origin so CORS was exercised). The run covered:

1. Registering three accounts, promoting the admin with `npm run make-admin` and making one user a reviewer on the Users page.
2. The admin creating a task (empty form first, to check validation) and assigning it to the contributor.
3. The contributor seeing the task and the assignment notification, starting it, trying an image upload (which fails cleanly because Cloudinary isn't configured locally) and submitting a link.
4. The reviewer rejecting without a reason (refused), then with a reason.
5. The contributor seeing the reason and notification and submitting version 2.
6. The reviewer approving; the contributor seeing the task completed with no further submissions offered.
7. The admin seeing all 7 audit entries on the task, and the admin and reviewer dashboard numbers matching the database.
8. No errors in the browser console.

This script is not part of the repository, because it needs Chrome and a local MongoDB.

## Known limitations

- **No end-to-end tests in CI.** The full-stack run above was done by hand before submission. In CI, the two suites each replace the other side with fakes, so a mismatch between them would not fail a test.
- **jsdom has no layout engine.** Responsive layout, colours and focus rings can't be tested automatically. They were checked from the screenshots.
- **Cloudinary is always mocked.** Real uploads, and real Cloudinary errors, are not tested, and no image or PDF was uploaded during the end-to-end check.
- **No automated accessibility audit** (for example with axe). Accessibility is covered by role- and label-based queries and the keyboard tests, which catch missing labels but not colour contrast.
- **Timing-dependent behaviour** (search debounce, 30-second notification polling) is tested with fake timers, not real time.
- **No load or performance tests.**
