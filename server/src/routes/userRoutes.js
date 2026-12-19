const express = require('express');
const { listUsers, updateRole } = require('../controllers/userController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Every route here is admin-only.
router.use(authenticate, authorize('admin'));

router.get('/', listUsers);
router.patch('/:id/role', updateRole);

module.exports = router;
