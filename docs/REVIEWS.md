# Review and verification

Reviewers check each piece of submitted evidence and approve or reject it. An approval completes the task. A rejection sends it back to the contributor with a reason.

## Lifecycle

```
            contributor submits                 reviewer approves
  (none) ─────────────────────> Pending Review ─────────────────────> Approved   (final)
                                      │
                                      │ reviewer rejects (reason required)
                                      ▼
                                  Rejected   (final for this version)
                                      │
                                      │ contributor submits version n+1
                                      ▼
                                Pending Review ...
```

Each submission is reviewed **once**. A correction is a new submission (a new version), not a change to the old one. Old versions keep their own decision, so the history shows every attempt and every reason.

## Valid transitions

Statuses never come from a request body. Each change has its own endpoint and its own checks.

**Submission status**

| From           | To        | Trigger                                    | Who                  |
| -------------- | --------- | ------------------------------------------ | -------------------- |
| –              | `Pending Review` | `POST /api/tasks/:id/submissions`   | Assigned contributor |
| `Pending Review` | `Approved` | `POST /api/submissions/:id/approve`     | Reviewer             |
| `Pending Review` | `Rejected` | `POST /api/submissions/:id/reject` with `reason` | Reviewer    |
| `Approved` / `Rejected` | anything | not possible: **409**            | –                    |

**Task status, which follows the evidence**

| From          | To            | Trigger                                              |
| ------------- | ------------- | ---------------------------------------------------- |
| `Assigned`    | `In Progress` | The contributor starts the task or submits evidence  |
| `In Progress` | `In Progress` | A submission is rejected (the contributor must resubmit) |
| `In Progress` | `Completed`   | A submission is approved                             |

Admins can no longer set task status by hand: `PATCH /api/tasks/:id` with `status` returns **400**. That keeps "Completed" meaning "has approved evidence", always.

### Examples

1. **Happy path.** An admin creates a task: `Assigned`. The contributor submits a link: submission v1 `Pending Review`, task `In Progress`. A reviewer approves: v1 `Approved`, task `Completed`.
2. **Rejection and resubmission.** v1 is rejected with "Footer is missing on mobile": v1 `Rejected`, task stays `In Progress`. The contributor sees the reason and submits v2 (`Pending Review`). A reviewer approves v2: task `Completed`. The history shows v2 Approved and v1 Rejected with its reason.
3. **Blocked moves.**
   - Approving v1 a second time returns 409 "already been approved".
   - Rejecting an approved submission returns 409.
   - A contributor submitting while v2 is pending returns 409.
   - Submitting after approval returns 409.
   - An admin sending `{"status": "Completed"}` gets 400.
   - An admin editing a completed task gets 409.
4. **Two reviewers at once.** Reviewer A approves and reviewer B rejects v2 within the same millisecond. Exactly one request returns 200, the other gets 409 "already been approved" (or "rejected"), and the task matches whichever decision won.

## Approval and rejection rules

- Only users with the **reviewer** role can approve or reject. Admins, contributors and the submitter get **403**. Admins can still *read* the review queue and history.
- **Rejecting** requires a reason of 10 to 1000 characters. Missing, blank or too-short reasons are refused with **400**, and nothing changes.
- **Approving** accepts an optional comment, also stored as `reason`.
- Each review stores `review.reviewer`, `review.decision`, `review.reason` and `review.reviewedAt` on the submission. They are written once and never changed.
- Contributors see the decision, the reviewer's name and the reason on the submission page, on the task page and on the resubmission form.
- While a submission is awaiting review, its task can't be reassigned (**409**). The evidence belongs to the current assignee. Other edits are allowed.

## How consistency is maintained

**1. The status check and the write are one atomic operation.**

```js
Submission.findOneAndUpdate(
  { _id: id, status: 'Pending Review' },              // only matches while still pending
  { $set: { status: decision, review: { ... } } }
)
```

MongoDB applies updates to a single document atomically. When two requests race, the first update matches and changes the status. The second no longer matches anything, so it returns `null` and the API answers **409**. There is no window between "check if pending" and "write the decision". The concurrency tests fire four simultaneous approvals, and a simultaneous approve and reject, and check that exactly one wins.

**2. The task follows the submission, and a failure rolls back.** After an approval, the task is set to `Completed`. If that write fails, the approval is undone: the submission goes back to `Pending Review` and the review is removed. The API returns 500, the reviewer can simply try again, and the two documents never disagree. A rejection doesn't change the task, so it needs no second write.

**3. Other rules keep the invariants true:**

- Only one submission per task can be pending (Stage 4).
- Version numbers are unique per task (a database index).
- Task status can't be set by hand.
- Completed tasks can't be edited.
- Tasks with pending evidence can't be reassigned.

**4. The frontend prevents accidental double clicks.** The confirm button disables itself, and a ref ignores a second submit that arrives before React re-renders. If someone else decided first, the page shows the 409 message and reloads the latest state. The server rule in (1) is what actually guarantees correctness.

A multi-document transaction would be another way to do (2), but it requires MongoDB running as a replica set. The approach above works on any MongoDB, including a local single server.

## API

| Method | Path                               | Who               | Success |
| ------ | ---------------------------------- | ----------------- | ------- |
| GET    | `/api/reviews/queue`               | Reviewer, admin   | 200: pending submissions, oldest first |
| GET    | `/api/reviews/history?decision=`   | Reviewer, admin   | 200: decided submissions, newest first; `decision` is `Approved` or `Rejected` |
| POST   | `/api/submissions/:id/approve`     | Reviewer          | 200. Body: `{ "reason"?: string }` |
| POST   | `/api/submissions/:id/reject`      | Reviewer          | 200. Body: `{ "reason": string }` (required) |

Errors: **400** invalid reason, **401** not logged in, **403** not a reviewer, **404** unknown submission, **409** already reviewed.

## Upgrading from Stage 4

Stage 4 called the pending status `Pending`. On a database with Stage 4 submissions, run this once:

```bash
cd server && npm run migrate:review-status
```

Running it again is harmless.

## Limitations

- **A decision can't be undone.** There is no "reopen" for a mistaken approval; an admin would have to delete and recreate the task.
- **Any reviewer can review any pending submission.** Work isn't assigned to particular reviewers.
- **Nobody is notified of decisions.** Contributors see them when they open the app.
