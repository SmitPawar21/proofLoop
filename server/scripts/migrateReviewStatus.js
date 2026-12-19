// Stage 5 renamed the submission status "Pending" to "Pending Review".
// Run once against a database created before Stage 5: npm run migrate:review-status
// Running it again changes nothing.
const mongoose = require('mongoose');
const env = require('../src/config/env');
const connectDB = require('../src/config/db');

async function main() {
  await connectDB(env.mongoUri);
  const result = await mongoose.connection
    .collection('submissions')
    .updateMany({ status: 'Pending' }, { $set: { status: 'Pending Review' } });
  console.log(`Updated ${result.modifiedCount} submission(s) to "Pending Review".`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
