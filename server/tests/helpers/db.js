// In-memory MongoDB for tests, so they never touch a real database.
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

async function connect() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), {
    // The MongoDB driver loads `os` with a dynamic import(), which Jest's sandbox
    // rejects. The driver hides that error and the server then refuses the
    // handshake ("Missing required sub-document 'driver'"). Passing the module
    // in directly avoids the import. Only needed under Jest.
    runtimeAdapters: { os: require('os') },
  });
}

async function clear() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

async function close() {
  await mongoose.disconnect();
  await mongod.stop();
}

module.exports = { connect, clear, close };
