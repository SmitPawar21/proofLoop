# Authentication and authorization

## Registration

1. The user fills in name, email, password and a password confirmation on `/register`. The form checks them before anything is sent.
2. The client sends `POST /api/auth/register` with `{ name, email, password }`. It never sends a role.
3. The server validates the input again, lowercases the email and rejects it with **409** if the email is already taken.
4. The password is hashed with bcrypt and the user is saved as a **contributor**.
5. The server responds with `{ token, user }`, so the new user is logged in right away.

## Login

1. `POST /api/auth/login` with `{ email, password }`.
2. The server looks up the user and checks the password with `bcrypt.compare`.
3. A wrong password and an unknown email return the same **401 "Invalid email or password"**, so nobody can find out which emails are registered.
4. On success the server returns `{ token, user }` and the client sends the user to their role's dashboard. If they were redirected to login from a protected page, they go back to that page.

## JWT

- The token is signed with HS256 using `JWT_SECRET`. It contains only the user id (`sub`) and its issue and expiry times. The default lifetime is `JWT_EXPIRES_IN=1d`.
- The client stores the token in `localStorage` and sends it as `Authorization: Bearer <token>`.
- The `authenticate` middleware ([server/src/middleware/auth.js](../server/src/middleware/auth.js)) checks the signature, the expiry time and the algorithm, then loads the user from the database into `req.user`. Missing, invalid or expired tokens, and tokens for deleted users, all get a **401**.
- On page load the client calls `GET /api/auth/me` to restore the session. Any 401 from the API clears the stored token and logs the user out.
- Logout removes the token on the client. There is no server-side session to end.

## Roles

| Role        | How you get it                     | Can access                                 |
| ----------- | ---------------------------------- | ------------------------------------------ |
| contributor | Default for every new account      | `/api/auth/me`, contributor dashboard      |
| reviewer    | Set by an admin                    | `/api/auth/me`, review queue; approve or reject evidence |
| admin       | Set by an admin or `make-admin`    | Everything above, plus `/api/users`        |

What each role can do with tasks is described in [TASKS.md](TASKS.md).

Admin-only user endpoints:

- `GET /api/users`: list all users.
- `PATCH /api/users/:id/role` with `{ role }`: change a user's role. Admins can't change their own role, so they can't lock themselves out by accident. A contributor with open tasks can't be moved to another role until those tasks are reassigned.

The first admin is created from the command line after that person registers normally:

```bash
cd server && npm run make-admin -- someone@example.com
```

Routes are protected with `authorize(...roles)`, for example `router.get('/x', authenticate, authorize('admin'), handler)`.

## Security decisions

- **Plain-text passwords are never stored.** The database holds a bcrypt hash only (cost factor 12, set by `BCRYPT_ROUNDS`). Passwords must be 8 to 72 bytes long and contain a letter and a number. bcrypt ignores everything after 72 bytes, so longer passwords are rejected.
- **The hash never leaves the server.** `passwordHash` is excluded from queries by default, and the model's `toJSON` removes it even if it was loaded.
- **Roles from the client are ignored.** Registration reads only name, email and password. The role in the token isn't trusted either: it isn't in the token at all and is read from the database on every request, so a role change or a deleted account takes effect immediately.
- **The API enforces access on its own.** React route guards only decide which page to show. Every protected endpoint checks the token and the role itself.
- **Inputs are checked strictly.** Fields that aren't strings (for example `{ "$gt": "" }`) are treated as empty, which blocks attempts to inject MongoDB query operators.
- **Repeated failed logins are slowed down.** After 10 failed attempts for the same email from the same IP within 15 minutes, login returns 429 with a `Retry-After` header until the window passes. A successful login clears the count. The counter lives in memory (`middleware/loginLimiter.js`), so it resets when the server restarts and isn't shared between instances. Behind a proxy, set `TRUST_PROXY=1` so the real visitor IP is used.
- **Login doesn't reveal which emails exist.** An unknown email and a wrong password get the same 401 message, and an unknown email still runs a bcrypt comparison (against a dummy hash), so both take about the same time.
- **`JWT_SECRET` comes from the environment.** The server refuses to start if it is missing or shorter than 32 characters. Only HS256 is accepted, so unsigned (`alg: none`) tokens are rejected.

## Known limitations

- **The token is stored in `localStorage`.** This is simple, but any script injected into the page (XSS) could read it. An httpOnly cookie would be safer but needs CSRF protection. The short token lifetime limits the damage.
- **A token can't be revoked before it expires.** Logout only clears it in the browser. Deleting the user or changing their role still takes effect immediately, because the user is reloaded on each request.
- **There are no refresh tokens.** Users log in again after `JWT_EXPIRES_IN`.
- **The login limiter is per server process.** It is held in memory, so it resets on restart and doesn't work across several instances. A shared store (for example Redis) would be needed for that.
- **Registration still says when an email is taken** (409). That is needed for a usable sign-up form, but it does let someone check whether an email has an account.
