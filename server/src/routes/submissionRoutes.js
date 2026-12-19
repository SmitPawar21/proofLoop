const express = require('express');
const { getSubmission } = require('../controllers/submissionController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Creating and listing submissions live under /api/tasks/:id/submissions.
router.get('/:id', authenticate, getSubmission);

module.exports = router;
