# Architecture

ProofLoop is a MERN app split into two independent packages:

- **client:** React (Vite) single-page app styled with Tailwind CSS.
- **server:** Express REST API that stores data in MongoDB through Mongoose.

```
Browser ──> Vite dev server (:5173) ──/api proxy──> Express (:5000) ──> MongoDB
```

In development, the client calls relative `/api/...` URLs and Vite forwards them to Express, so there are no cross-origin requests. CORS is still set up on the server (allowed origins come from `CLIENT_URL`) for when the client is hosted on a different origin.

## Folder structure

```
ProofLoop/
├── client/
│   ├── index.html
│   ├── vite.config.js        # Vite, Tailwind plugin, /api proxy, Vitest config
│   └── src/
│       ├── main.jsx          # React entry point (BrowserRouter)
│       ├── App.jsx           # AuthProvider, navbar and route table
│       ├── index.css         # Tailwind import
│       ├── pages/            # Home, Login, Register, Users, task dashboard/form/details, evidence submit, review dashboard/details
│       ├── components/       # Navbar, RouteGuards, FormField, AuthCard, TaskBadges, TaskFilters, SubmissionHistory, EvidencePreview, ReviewDecision, Dialog, HealthStatus, DashboardStats, ActivityLog, NotificationBell
│       ├── context/          # AuthContext: current user, login/register/logout
│       ├── services/         # api.js: fetch wrapper, XHR uploads with progress, token storage
│       ├── utils/            # auth.js, tasks.js, submissions.js: validation, formatting, role → path
│       └── test/             # Shared test helpers (fake API, render with router)
├── server/
│   ├── src/
│   │   ├── server.js         # Checks config, connects to MongoDB, starts listening
│   │   ├── app.js            # Express app: middleware, routes, error handlers
│   │   ├── config/           # env.js (environment variables), db.js (Mongoose)
│   │   ├── models/           # Mongoose schemas (User, Task, Submission, AuditLog, Notification)
│   │   ├── routes/           # URL → controller mapping
│   │   ├── controllers/      # Request handlers
│   │   ├── middleware/       # authenticate/authorize, Multer upload, notFound + error handler
│   │   ├── validators/       # Request body and file validation
│   │   ├── services/         # cloudinary.js (the only code that talks to Cloudinary), activity.js (audit + notification writes)
│   │   └── utils/            # httpError helper
│   ├── scripts/              # make-admin CLI, Stage 5 status migration
│   └── tests/                # Jest + Supertest (in-memory MongoDB)
└── docs/
```

Authentication is described in [AUTH.md](AUTH.md), task management in [TASKS.md](TASKS.md), evidence submission in [EVIDENCE.md](EVIDENCE.md) reviews in [REVIEWS.md](REVIEWS.md), and the audit trail, dashboard statistics and notifications in [ACTIVITY.md](ACTIVITY.md).

## Key decisions

- **`app.js` is separate from `server.js`.** Tests import the app without opening a port or connecting to a database.
- **All config is read in one place:** `config/env.js`. Nothing else reads `process.env` directly.
- **Errors go through one handler.** Routes throw an error or call `next(err)`, optionally with a `statusCode`. Express 5 forwards rejected promises from async handlers automatically, so no `asyncHandler` wrapper is needed. Unknown routes return a JSON 404. Stack traces are only included in development.
- **The server fails fast.** If MongoDB can't be reached within 5 seconds at startup, the process exits with a clear message instead of running without a database.
- **The health check reports the database state.** `GET /api/health` returns the API status plus the Mongoose connection state, so you can tell an API outage apart from a database outage.
- **CommonJS on the server, ES modules on the client.** Jest works with CommonJS without extra setup. Vite expects ES modules.
