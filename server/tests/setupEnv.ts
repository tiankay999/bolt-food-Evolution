// Runs before each test file, before any app module reads process.env.
process.env.JWT_SECRET = 'test-secret';
process.env.MONGO_URI = '';
// Proof photos go to a throwaway folder, one per test worker.
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), `bolt-test-uploads-${process.pid}`);
