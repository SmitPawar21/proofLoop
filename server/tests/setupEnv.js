// Runs before every test file, before any app code loads.
// Values set here take priority over server/.env (dotenv never overwrites).
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_ROUNDS = '4'; // fast hashing in tests
