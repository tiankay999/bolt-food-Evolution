// Runs once, outside the Jest sandbox: start one in-memory MongoDB for all API tests.
const { MongoMemoryServer } = require('mongodb-memory-server');

module.exports = async function globalSetup() {
  const mongo = await MongoMemoryServer.create();
  globalThis.__MONGO__ = mongo;
  process.env.TEST_MONGO_URI = mongo.getUri();
};
