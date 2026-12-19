# AI-assisted development

ProofLoop was built with an AI coding assistant, **Claude Code** (Anthropic), working inside this repository. It read the code, made changes, and ran the tests and the app. Each stage started from a written spec that said what to build and what to leave out, and each stage was committed separately after it was finished.

Below are five real activities from the project. For each one: what the task was, how the assistant helped, what was checked before accepting the result, and how it ended.

## 1. Test database failing under Jest (Stage 2)

**Task:** run the authentication tests against an in-memory MongoDB (`mongodb-memory-server`), so tests never touch the real database.

**How the assistant helped:** every test failed with a confusing handshake error from MongoDB ("Missing required sub-document 'driver'"). The assistant traced this to MongoDB driver 7, which loads Node's `os` module with a dynamic `import()` that Jest's sandbox blocks. The driver swallows that error and sends an incomplete handshake. The fix was to pass the module in directly (`runtimeAdapters: { os: require('os') }`) in `server/tests/helpers/db.js`.

**What was verified:**
- The fix is limited to the test helper; the application's own connection code is unchanged.
- The full backend suite passed afterwards.
- The real server still connected to MongoDB normally.

**Outcome:** every later backend test file uses this helper.

## 2. Two reviewers deciding at the same moment (Stage 5)

**Task:** make sure a submission gets exactly one decision, even if two reviewers press Approve and Reject at the same moment.

**How the assistant helped:**
- **The design:** a separate read-then-save step would let both reviewers succeed. The assistant suggested a single conditional update instead: `findOneAndUpdate({ _id, status: 'Pending Review' }, ...)`. Only one request can match a submission that is still pending, and the other gets 409 Conflict.
- **The test:** it wrote one that fires both decisions in parallel.

**What was verified:**
- The concurrency test passes repeatedly.
- After it runs, the database holds one decision and the task status matches that decision.
- The same race was tried by hand against a running server.

**Outcome:** the rule is documented in `docs/REVIEWS.md`, and the client also ignores double clicks.

## 3. Validating uploaded files (Stage 4)

**Task:** accept image and PDF evidence safely and store the files in Cloudinary.

**How the assistant helped:** it suggested not trusting the file name or the browser's `Content-Type`. Instead it detects the type from the file's first bytes (for example `%PDF-` for PDFs). Other choices it made:
- SVG and GIF are left out, because SVG files can contain scripts.
- Size limits differ by type.
- If MongoDB fails after a successful upload, the uploaded file is deleted again.
- Cloudinary is mocked in the tests, so failures can be simulated without a live account.

**What was verified:**
- Tests reject an executable renamed to `.png`, a PDF sent as an image, an SVG, and oversized files.
- A test confirms the stored file is deleted if saving the submission fails.
- A failed upload keeps the form filled in on the client.

**Outcome:** works with mocked Cloudinary in tests. A real upload to Cloudinary hasn't been tested yet (see Limitations in the README).

## 4. Security review before submission (Stage 8)

**Task:** review authentication, authorization, validation and error responses before handing in the project.

**How the assistant helped:**
- **The review:** it went through each area and wrote `server/tests/security.test.js` (33 tests) to check, rather than assume:
  - MongoDB operator objects in request bodies and query strings are refused.
  - Forged tokens are rejected: `alg: none`, the wrong secret or the wrong algorithm.
  - Password hashes never appear in responses.
  - Another contributor's tasks stay hidden.
- **What it found:** two real weaknesses, and fixed both. Login had no rate limiting, and an unknown email answered faster than a wrong password, which revealed which emails were registered.
- **Smaller fixes:** it removed the `X-Powered-By` header, and made the server refuse to start in production without `CLIENT_URL`.

**What was verified:**
- The new tests pass together with all existing tests.
- The limiter blocks after 10 failures and resets after a successful login.

**Outcome:** the decisions and their limits (the limiter is in memory and per server process) are written up in `docs/AUTH.md`.

## 5. End-to-end QA against the production build (Stage 8)

**Task:** confirm the complete workflow works in a real browser, with all parts running together: admin creates and assigns, contributor submits, reviewer rejects and then approves, plus audit trail, notifications and dashboards.

**How the assistant helped:** it wrote a throwaway script that drives headless Chrome through the whole workflow. It ran the script against a throwaway local database twice: once with the dev server, and once with the production build and `NODE_ENV=production`, with the API on a separate origin.

The production run found a bug the unit tests had missed. The production error handler hid every 5xx message, so contributors saw "Internal server error" instead of "File uploads are not configured on the server. Submit a link instead". The fix keeps the messages the app writes on purpose (made with `httpError`) and still hides unexpected ones. A regression test was added for it.

**What was verified:**
- The regression test fails without the fix and passes with it.
- All 16 workflow checks pass against both builds.
- The dashboard numbers match the database.
- No errors appeared in the browser console.

**Outcome:** fixed before submission. The steps are described in `docs/TESTING.md`.
