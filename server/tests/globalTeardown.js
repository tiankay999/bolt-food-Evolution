module.exports = async function globalTeardown() {
  await globalThis.__MONGO__?.stop();
};
