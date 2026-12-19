const express = require('express');
const {
  listTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  updateMyTaskStatus,
} = require('../controllers/taskController');
const { createSubmission, listSubmissions } = require('../controllers/submissionController');
const { listTaskActivity } = require('../controllers/activityController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadEvidence } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);

router.get('/', listTasks); // filtered by role inside the controller
router.post('/', authorize('admin'), createTask);
router.get('/my', authorize('contributor'), listTasks);
router.get('/:id', getTask);
router.patch('/:id', authorize('admin'), updateTask);
router.delete('/:id', authorize('admin'), deleteTask);
router.patch('/:id/status', authorize('contributor'), updateMyTaskStatus);

// Evidence. The role check runs before Multer, so other roles' uploads are
// rejected without reading the file.
router.get('/:id/submissions', listSubmissions);
router.post('/:id/submissions', authorize('contributor'), uploadEvidence, createSubmission);

// Audit trail. Read-only: nothing in the API edits or deletes audit records.
router.get('/:id/activity', listTaskActivity);

module.exports = router;
