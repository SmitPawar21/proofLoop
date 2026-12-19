// Promotes an already registered user to admin.
// Usage: npm run make-admin -- someone@example.com
const mongoose = require('mongoose');
const env = require('../src/config/env');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: npm run make-admin -- <email>');
    process.exit(1);
  }

  await connectDB(env.mongoUri);
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { returnDocument: 'after' });

  if (user) {
    console.log(`${user.email} is now an admin.`);
  } else {
    console.error(`No user found with email ${email}. Register through the app first.`);
    process.exitCode = 1;
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
