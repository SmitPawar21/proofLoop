# Activity: audit trail, dashboard statistics and notifications

Three read-mostly features built on the existing task, submission and review logic. None of them changes how a task or submission moves through its lifecycle.

## Audit trail

Every important action writes an `AuditLog` record from the server, after the action itself has succeeded.

| Action | Written by | `details` |
|---|---|---|
| `task.created` | admin creates a task | `title`, `priority`, `deadline` |
| `task.assigned` | on create, and when an admin reassigns | `to: {id, name}`, plus `from` on a reassignment |
| `task.updated` | admin edits title, description, priority or deadline | `changes: {field: {from, to}}`; description is recorded only as `{changed: true}` |
| `task.started` | contributor clicks "Start task" | — |
| `task.deleted` | admin deletes a task | `title` |
| `submission.submitted` | contributor's first submission (version 1) | `version`, `type` |
| `submission.resubmitted` | any later version, after a rejection | `version`, `type` |
| `submission.approved` | reviewer approves | `version` |
| `submission.rejected` | reviewer rejects | `version`, `reason` |

Each record stores `actor`, `action`, `task`, `submission` (when there is one), `details` and `createdAt`.

**Trust.** The actor is always `req.user` (from the verified token) and the details come from the saved documents, never from the request body. An edit that changes nothing writes no `task.updated` record, and a failed or refused action writes nothing.

**Immutability.** The API has no route that creates, changes or deletes audit records: the only one is `GET /api/tasks/:id/activity`. The model also refuses every update and delete operation (`updateOne`, `findOneAndUpdate`, `deleteMany`, a second `save()` and so on), so application code can't alter history by mistake either. Records are kept when their task is deleted.

**Admin feed.** `GET /api/activity?limit=20` (admins only, at most 50) returns the latest records across all tasks, with each task's title. It feeds "Recent activity" on the admin overview. Records of deleted tasks come back with `task: null`, and the title is in `details`.

**Visibility.** `GET /api/tasks/:id/activity` uses the same visibility check as `GET /api/tasks/:id`. Anyone who can see a task sees its full history, newest first, and everyone else gets a 404. The task details page shows it in an "Activity" section.

## Dashboard statistics

`GET /api/stats` returns the numbers for the logged-in user's role. They are counted from the current tasks and submissions on every request. There are no stored counters, so a number can never drift from the records.

| Role | Number | Counted as |
|---|---|---|
| Admin | Total tasks | all tasks |
| | Assigned tasks | tasks with status `Assigned` (not started) |
| | Pending reviews | submissions with status `Pending Review` |
| | Approved / rejected submissions | submissions with that status, all versions |
| | Overdue tasks | tasks not `Completed` whose deadline has passed |
| Contributor | Assigned / in progress tasks | their tasks with that status |
| | Pending / approved / rejected | their submissions with that status |
| Reviewer | Pending reviews | the whole queue, since any reviewer can take any submission |
| | Reviewed / approved / rejected | submissions where they made the decision |

Each role uses at most two aggregation queries, run in parallel (`$group` by status, plus a `$facet` for the overdue count or the reviewer's own decisions). Rejected counts include every rejected version, so a submission rejected twice counts twice.

The numbers appear as a row of tiles on the admin overview (`/admin`), the contributor dashboard (`/contributor`) and the review queue (`/reviewer`).

## Notifications

A `Notification` is stored in MongoDB when:

| Event | Recipient |
|---|---|
| A task is created, or reassigned to someone else | the new assignee |
| Evidence is approved | the contributor who submitted it |
| Evidence is rejected (message includes the reason) | the contributor who submitted it |

Nobody is notified of their own action, and an edit that keeps the same assignee sends nothing. Deleting a task deletes its notifications.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/notifications` | latest 50, plus `unreadCount` |
| GET | `/api/notifications/unread-count` | just the count, polled by the navbar |
| PATCH | `/api/notifications/:id/read` | mark one as read; marking it again changes nothing |
| PATCH | `/api/notifications/read-all` | mark all of yours as read |

Every query is filtered by `recipient: req.user`, so users only see and change their own. Someone else's notification gets the same 404 as a missing one.

**In the client:** the navbar shows a "Notifications" button with the unread count. The count is refreshed every 30 seconds and whenever the window regains focus. This is plain polling, with no WebSockets. Opening the panel loads the list. Clicking a notification marks it read and opens the related submission or task.

## Failure handling

Audit and notification writes run after the main action has succeeded. If one fails, the error is logged (`Audit log write failed: …` or `Notification write failed: …`) and the request still succeeds. The task or review is the source of truth, so a missing history line is better than refusing work that is already saved. The trade-off is that a record can occasionally be missing: these writes are not in a transaction with the action.
