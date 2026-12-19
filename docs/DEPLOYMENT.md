# Deployment

ProofLoop deploys as two separate pieces:

| Piece | Suggested host | Why |
|---|---|---|
| API (`server/`) | [Render](https://render.com) web service | Runs a long-lived Node process; free tier available; `render.yaml` is included |
| Client (`client/`) | [Vercel](https://vercel.com) (or Netlify) | Serves the static Vite build; `client/vercel.json` is included |
| Database | MongoDB Atlas | Managed MongoDB |
| Files | Cloudinary | Evidence images and PDFs |

The app is **not deployed yet**. The steps below are the configuration it was prepared and tested for. The production build and `NODE_ENV=production` server were run locally, with the client and API on different origins, and the full workflow passed (see [TESTING.md](TESTING.md#end-to-end-check-stage-8)).

## 1. MongoDB Atlas

1. Create a cluster (the free M0 tier is enough).
2. **Database Access:** add a database user with a generated password and the role *Read and write to any database*. Use this user in the connection string, not your Atlas login.
3. **Network Access:** Render's free tier has no fixed outbound IP, so allow `0.0.0.0/0`. The database is then protected only by the user's password, so make it long and random. On a paid plan, add Render's static outbound IPs instead.
4. Copy the connection string and add a database name:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/proofloop?retryWrites=true&w=majority`
   URL-encode the password if it contains `@ : / # %`.

## 2. Cloudinary

1. Create an account and copy **Cloud name**, **API key** and **API secret** from the dashboard.
2. Nothing else needs setting up: the folder (`CLOUDINARY_FOLDER`) is created on the first upload, and PDFs are stored as raw files (see [EVIDENCE.md](EVIDENCE.md)).

Without these values the API still runs, but only link evidence can be submitted.

## 3. API on Render

Either use **New → Blueprint** with this repository (it reads `render.yaml`), or create a **Web Service** by hand:

| Setting | Value |
|---|---|
| Root directory | `server` |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | 20.19 or newer (from `engines` in `package.json`) |

Environment variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` (hides stack traces and unexpected error messages) |
| `MONGO_URI` | the Atlas connection string |
| `JWT_SECRET` | a new random value, at least 32 characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_URL` | the client's origin, e.g. `https://proofloop.vercel.app` (no trailing slash; comma-separate several) |
| `TRUST_PROXY` | `1`, so the login limiter sees the visitor's IP rather than Render's proxy |
| `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS` | optional; defaults `1d` and `12` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | from step 2 |

The server refuses to start in production without `CLIENT_URL`, or with a `JWT_SECRET` shorter than 32 characters. Don't reuse the development secret.

Check `https://<your-api>.onrender.com/api/health`; it should return `"status":"ok","database":"connected"`. On the free tier the service sleeps when idle, and the first request after that can take about a minute.

## 4. Client on Vercel

| Setting | Value |
|---|---|
| Root directory | `client` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_URL=https://<your-api>.onrender.com` (no trailing slash) |

`VITE_API_URL` is baked in at build time, so redeploy the client after changing it. `vercel.json` sends every path to `index.html`, so reloading a page like `/tasks/123` works.

Then put the Vercel URL in the API's `CLIENT_URL` and redeploy the API.

## 5. First admin

Register the admin account through the deployed site, then promote it from your own machine with the production connection string:

```bash
cd server
MONGO_URI="<atlas connection string>" npm run make-admin -- admin@example.com
```

Further reviewers and admins are set on the Users page.

If the database already holds evidence from before Stage 5, also run `npm run migrate:review-status` once against it.

## Checklist

- [ ] `/api/health` reports the database as connected
- [ ] Registering and logging in work from the deployed client (no CORS errors in the browser console)
- [ ] Reloading a deep link such as `/admin/tasks` loads the page
- [ ] An image upload reaches Cloudinary
- [ ] No `.env` file or secret is committed (`git ls-files | grep .env` lists only the `.env.example` files)
