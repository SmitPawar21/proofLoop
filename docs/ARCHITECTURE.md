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
│       ├── main.jsx          # React entry point
│       ├── App.jsx
│       ├── index.css         # Tailwind import
│       ├── pages/            # Route-level screens (HomePage)
│       ├── components/       # Reusable UI (HealthStatus)
│       └── services/         # API calls (api.js)
├── server/
│   ├── src/
│   │   ├── server.js         # Connects to MongoDB, then starts listening
│   │   ├── app.js            # Express app: middleware, routes, error handlers
│   │   ├── config/           # env.js (environment variables), db.js (Mongoose)
│   │   ├── routes/           # URL → controller mapping
│   │   ├── controllers/      # Request handlers
│   │   └── middleware/       # notFound + central error handler
│   └── tests/                # Jest + Supertest
└── docs/
```

A `models/` folder will be added when the first Mongoose schema is written. Empty folders aren't created ahead of time.

## Key decisions

- **`app.js` is separate from `server.js`.** Tests import the app without opening a port or connecting to a database.
- **All config is read in one place:** `config/env.js`. Nothing else reads `process.env` directly.
- **Errors go through one handler.** Routes throw an error or call `next(err)`, optionally with a `statusCode`. Express 5 forwards rejected promises from async handlers automatically, so no `asyncHandler` wrapper is needed. Unknown routes return a JSON 404. Stack traces are only included in development.
- **The server fails fast.** If MongoDB can't be reached within 5 seconds at startup, the process exits with a clear message instead of running without a database.
- **The health check reports the database state.** `GET /api/health` returns the API status plus the Mongoose connection state, so you can tell an API outage apart from a database outage.
- **CommonJS on the server, ES modules on the client.** Jest works with CommonJS without extra setup. Vite expects ES modules.
