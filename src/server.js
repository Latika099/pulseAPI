require('dotenv').config();

const app = require('./app');
const connectDatabase = require('./config/database');
const { startHealthChecks } = require('./services/healthChecks');

const port = Number(process.env.PORT) || 3000;

async function start() {
  await connectDatabase();
  const stopHealthChecks = startHealthChecks();
  const server = app.listen(port, () => {
    console.log(`PulseAPI listening on port ${port}`);
  });

  const shutdown = async () => {
    await stopHealthChecks();
    server.close(async () => {
      const mongoose = require('mongoose');
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error('Failed to start PulseAPI. Check database configuration and availability.');
  process.exitCode = 1;
});
