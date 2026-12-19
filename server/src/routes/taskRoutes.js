const express = require('express');
const {
  listTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  updateMyTaskStatus,
} = require('../controllers/taskController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', listTasks); // filtered by role inside the controller
router.post('/', authorize('admin'), createTask);
router.get('/my', authorize('contributor'), listTasks);
router.get('/:id', getTask);
router.patch('/:id', authorize('admin'), updateTask);
router.delete('/:id', authorize('admin'), deleteTask);
router.patch('/:id/status', authorize('contributor'), updateMyTaskStatus);

module.exports = router;
