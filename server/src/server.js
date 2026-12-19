const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');
const cloudinary = require('./services/cloudinary');

async function start() {
  try {
    if (!env.jwtSecret || env.jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be set to at least 32 characters. Add it to server/.env');
    }
    if (!process.env.NODE_ENV) {
      console.warn('NODE_ENV is not set, so development mode is used (error responses include stack traces). Set NODE_ENV=production when deploying.');
    }
    if (env.nodeEnv === 'production' && !process.env.CLIENT_URL) {
      throw new Error('CLIENT_URL must be set in production to the deployed frontend origin(s)');
    }
    if (!cloudinary.isConfigured()) {
      console.warn('Cloudinary is not configured: file evidence is disabled, links still work.');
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
