// Runs before each test file, before any app module reads process.env.
process.env.JWT_SECRET = 'test-secret';
process.env.MONGO_URI = '';
