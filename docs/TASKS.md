# Task management

Admins create tasks and assign them to contributors. Contributors see and start their own tasks. Reviewers see tasks where work has started. Evidence and reviews come in later stages.

## Data model

`Task` ([server/src/models/Task.js](../server/src/models/Task.js)):

| Field         | Type                 | Notes                                                   |
| ------------- | -------------------- | ------------------------------------------------------- |
| `title`       | String, required     | Up to 120 characters                                    |
| `description` | String, required     | Up to 2000 characters                                   |
| `assignedTo`  | ObjectId → `User`    | Required. Must be a user with the contributor role      |
| `createdBy`   | ObjectId → `User`    | Set by the server to the admin who created the task     |
| `priority`    | `Low` / `Medium` / `High` | Defaults to `Medium`                               |
| `deadline`    | Date, required       | Must be in the future when it is set or changed         |
| `status`      | `Assigned` / `In Progress` / `Completed` | Always `Assigned` on create         |
| `createdAt`, `updatedAt` | Date      | Set automatically by Mongoose                           |

Responses include `assignedTo` and `createdBy` as small objects (`id`, `name`, `email`), never password hashes.

## Assignment

1. The admin opens **New task**. The assignee list is built from `GET /api/users`, filtered to contributors.
2. The server checks again: `assignedTo` must be the id of an existing user whose role is `contributor`. Otherwise it returns **400** with `errors.assignedTo`.
3. Reassigning works the same way, through `PATCH /api/tasks/:id`.
4. A contributor with unfinished tasks can't have their role changed (**409**). Their open tasks must be reassigned or completed first, so a task always belongs to a contributor who can see it.

## Permissions

| Action                         | Admin | Contributor            | Reviewer                       |
| ------------------------------ | :---: | :--------------------: | :----------------------------: |
| Create, edit, assign, delete   | ✓     | –                      | –                              |
| List and view tasks            | All   | Only tasks assigned to them | Tasks `In Progress` or `Completed` |
| Start a task (Assigned → In Progress) | via edit | Own tasks only  | –                              |

- Every read goes through one function (`visibleTo` in [taskController.js](../server/src/controllers/taskController.js)), so search and filters can never widen what a role sees.
- Asking for a task you aren't allowed to see returns **404 Task not found**, the same as a task that doesn't exist. That way task IDs can't be probed.
- Fields the client sends but shouldn't control (`createdBy`, and `status` on create) are ignored.
- The frontend hides buttons by role, but every rule above is enforced by the API.

## Status lifecycle

```
Assigned ──(contributor starts)──> In Progress ──(admin, for now)──> Completed
```

- New tasks are always `Assigned`.
- The assigned contributor can move their task from `Assigned` to `In Progress`, and only that. Starting a task twice returns **409**. Submitting evidence also moves an `Assigned` task to `In Progress` (see [EVIDENCE.md](EVIDENCE.md)).
- Admins can set any status when editing.
- When evidence review arrives, `Completed` will be set by a reviewer approving the evidence instead of by an admin.
- A task is shown as **Overdue** when its deadline has passed and it isn't `Completed`. This is computed on display, not stored.

## API

All endpoints need `Authorization: Bearer <token>`.

| Method | Path                     | Who         | Success | Description |
| ------ | ------------------------ | ----------- | ------- | ----------- |
| GET    | `/api/tasks`             | Any role    | 200     | Tasks the user may see. Query: `search`, `status`, `priority` |
| GET    | `/api/tasks/my`          | Contributor | 200     | Tasks assigned to the current contributor. Same filters |
| GET    | `/api/tasks/:id`         | Any role    | 200     | One task, if the user may see it; otherwise 404 |
| POST   | `/api/tasks`             | Admin       | 201     | Create. Body: `title`, `description`, `assignedTo`, `deadline`, `priority?` |
| PATCH  | `/api/tasks/:id`         | Admin       | 200     | Update any subset of `title`, `description`, `assignedTo`, `priority`, `deadline`, `status` |
| PATCH  | `/api/tasks/:id/status`  | Contributor | 200     | Body `{ "status": "In Progress" }` to start an assigned task |
| DELETE | `/api/tasks/:id`         | Admin       | 204     | Delete, including its evidence submissions |

- `search` matches the title or description, ignoring case. Regex characters are treated as plain text.
- `status` and `priority` must be valid values or the request returns **400**.
- Results are sorted by nearest deadline.
- Errors: **400** validation (with per-field `errors`), **401** not logged in, **403** wrong role, **404** not found or not visible, **409** status or role conflict.

## Limitations

- There is no pagination. Lists return every matching task, which is fine at this scale.
- Deleting a task is permanent, including its evidence; there is no archive or undo.
- Search uses a regular expression, not a text index, so it will slow down with many thousands of tasks.
- What reviewers can see is a placeholder rule (`In Progress` or `Completed`). It will become "tasks with submitted evidence" once evidence submission exists.
