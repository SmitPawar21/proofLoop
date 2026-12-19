const express = require('express');
const { getSubmission } = require('../controllers/submissionController');
const { approveSubmission, rejectSubmission } = require('../controllers/reviewController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Creating and listing submissions live under /api/tasks/:id/submissions.
router.get('/:id', getSubmission);

// Explicit review transitions. There is no generic "set status" endpoint.
router.post('/:id/approve', authorize('reviewer'), approveSubmission);
router.post('/:id/reject', authorize('reviewer'), rejectSubmission);

module.exports = router;
