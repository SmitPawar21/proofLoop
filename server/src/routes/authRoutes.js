const express = require('express');
const { register, login, me } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { limitLogins } = require('../middleware/loginLimiter');

const router = express.Router();

router.post('/register', register);
router.post('/login', limitLogins, login);
router.get('/me', authenticate, me);

module.exports = router;
