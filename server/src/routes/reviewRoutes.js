const express = require('express');
const { listQueue, listHistory } = require('../controllers/reviewController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Reading the queue and history. Admins may look; only reviewers decide
// (see POST /api/submissions/:id/approve and /reject).
router.use(authenticate, authorize('reviewer', 'admin'));

router.get('/queue', listQueue);
router.get('/history', listHistory);

module.exports = router;
