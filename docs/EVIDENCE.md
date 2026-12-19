# Evidence submission

The contributor assigned to a task submits evidence that the work is done. Each submission is kept as a numbered version. Reviewers then approve or reject each version; see [REVIEWS.md](REVIEWS.md).

## Evidence types

| Type    | What the contributor provides       | Stored where                            |
| ------- | ----------------------------------- | --------------------------------------- |
| `image` | JPEG, PNG or WebP file, up to 5 MB  | Cloudinary (`image` resource)           |
| `pdf`   | PDF file, up to 10 MB               | Cloudinary (`raw` resource)             |
| `url`   | A public `http://` or `https://` link | MongoDB only; nothing is uploaded     |

Every type can include an optional description of up to 1000 characters.

## Upload and storage flow

```
React form ──multipart/form-data──> Express ──buffer──> Cloudinary
  (XHR, progress bar)               │  checks          │
                                    │                  └─ secure_url, public_id
                                    └──> MongoDB: Submission { url, file metadata, ... }
```

1. **Browser.** [SubmitEvidencePage](../client/src/pages/SubmitEvidencePage.jsx) checks the type, size or URL, then sends a `FormData` with `type`, `description` and either `file` or `url` to `POST /api/tasks/:id/submissions`. It uses `XMLHttpRequest` instead of `fetch` because only XHR reports upload progress.
2. **Authentication.** `authenticate` and `authorize('contributor')` run before the body is read, so other roles' uploads are refused without reading the file.
3. **Multer** ([middleware/upload.js](../server/src/middleware/upload.js)) reads at most one file of up to 10 MB into memory. Nothing is written to the server's disk. A larger file stops with **413**.
4. **Checks**, in this order:
   - the task must exist and be assigned to this contributor (**404** otherwise);
   - the input must be valid (**400**);
   - the submission must be allowed right now (**409**, see the rules below).

   The file's real type is read from its first bytes. The browser's `Content-Type` and the file name are ignored, so an `.exe` renamed to `.png` is rejected.
5. **Cloudinary.** Only after every check passes is the file uploaded, by [services/cloudinary.js](../server/src/services/cloudinary.js), into `proofloop/evidence/<taskId>/`. If Cloudinary fails, the API returns **502** with a generic message, logs the real error on the server and saves nothing.
6. **MongoDB.** A `Submission` is saved with the Cloudinary `secure_url` plus metadata: original name, detected type, size, `public_id` and resource type. The file itself is never stored in MongoDB. If saving fails, the file just uploaded is deleted from Cloudinary so it isn't left behind.
7. **Task status.** If the task was `Assigned`, it moves to `In Progress`.

The API responses never include the Cloudinary `public_id` or any credentials. Credentials are read from `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in `server/.env`. If they are missing, the server still starts with a warning, file submissions return **503**, and links still work.

## Submission rules

- Only the contributor the task is assigned to can submit. Other contributors get **404**, the same as a task that doesn't exist. Admins and reviewers get **403**. If an admin reassigns a task, the new assignee can submit and the old one can't.
- A submission needs either a valid file of the chosen type or a valid URL, never both.
- At most one submission can be awaiting review. While the latest version is `Pending Review`, a new one is refused (**409**).
- Nothing can be submitted for a `Completed` task.
- Anyone who can see the task can read its submissions: the assignee, admins, and reviewers (who see tasks that are `In Progress` or `Completed`).

## Resubmission and history

- Submissions are never edited or deleted through the API. There are no update or delete endpoints.
- A correction is a **new submission** with the next `version` number. Earlier versions keep their status, file and description, and stay visible in the task's history.
- After a `Rejected` version, the contributor can submit the next one.
- After an `Approved` version, nothing more can be submitted (**409**), so approved evidence can't change.
- Deleting a task (admin only) deletes its submissions and makes a best-effort attempt to delete their files from Cloudinary.

## API

| Method | Path                           | Who                       | Success |
| ------ | ------------------------------ | ------------------------- | ------- |
| POST   | `/api/tasks/:id/submissions`   | Assigned contributor      | 201     |
| GET    | `/api/tasks/:id/submissions`   | Anyone who can see the task | 200 (newest first) |
| GET    | `/api/submissions/:id`         | Anyone who can see the task | 200     |

`POST` accepts `multipart/form-data` (`type`, `description`, `file` or `url`). For links it also accepts JSON.

## File restrictions

| Rule                 | Limit                                             |
| -------------------- | ------------------------------------------------- |
| Image formats        | JPEG, PNG, WebP. No GIF, SVG or HEIC              |
| Document formats     | PDF only                                          |
| Image size           | 5 MB                                              |
| PDF size             | 10 MB (anything larger is stopped by Multer: 413) |
| Files per submission | 1, in the field `file`                            |
| URL                  | `http`/`https`, real host name, at most 2048 characters |

SVG is excluded on purpose: SVG files can contain scripts.

## Limitations

- **Uploaded files are public to anyone who has the URL.** Cloudinary URLs are long and hard to guess, but not access-controlled. Signed or authenticated delivery would fix this.
- **Files are not virus-scanned.** The type check only confirms the format.
- **External links are not checked** for reachability or content.
- **Files are held in memory during upload**, up to 10 MB per request. That's fine at this scale; very busy servers would stream uploads directly to Cloudinary instead.
