const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');

async function start() {
  try {
    if (!env.jwtSecret || env.jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be set to at least 32 characters. Add it to server/.env');
    }
    await connectDB(env.mongoUri);
    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
}

start();
