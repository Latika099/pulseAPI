const Endpoint = require('../models/Endpoint');
const MonitoringHistory = require('../models/MonitoringHistory');
const { requestEndpoint } = require('../security/targetUrl');

const intervalMs = positiveInteger(process.env.CHECK_INTERVAL_MS, 60_000);
const timeoutMs = positiveInteger(process.env.REQUEST_TIMEOUT_MS, 10_000);

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

async function checkEndpoint(endpoint, dependencies = {}) {
  const EndpointModel = dependencies.EndpointModel || Endpoint;
  const HistoryModel = dependencies.HistoryModel || MonitoringHistory;
  const request = dependencies.request || requestEndpoint;
  const requestTimeoutMs = dependencies.timeoutMs || timeoutMs;
  const checkedAt = new Date();
  const startedAt = Date.now();
  let status = 'down';
  let statusCode = null;
  let errorMessage = null;

  try {
    const response = await request(endpoint.url, { timeoutMs: requestTimeoutMs });
    statusCode = response.statusCode;
    status = response.ok ? 'up' : 'down';
    if (!response.ok) errorMessage = `HTTP ${response.statusCode}`;
  } catch (error) {
    errorMessage = /timed out/i.test(error.message)
      ? `Request timed out after ${requestTimeoutMs}ms`
      : 'Health check request failed';
  }

  const responseTimeMs = Math.max(0, Date.now() - startedAt);
  await HistoryModel.create({
    endpoint: endpoint._id,
    checkedAt,
    status,
    statusCode,
    responseTimeMs,
    error: errorMessage,
  });

  const [upChecks, totalChecks] = await Promise.all([
    HistoryModel.countDocuments({ endpoint: endpoint._id, status: 'up' }),
    HistoryModel.countDocuments({ endpoint: endpoint._id }),
  ]);

  await EndpointModel.updateOne(
    { _id: endpoint._id },
    {
      $set: {
        lastCheckedAt: checkedAt,
        lastStatus: status,
        lastResponseTimeMs: responseTimeMs,
        uptimePercentage: totalChecks ? (upChecks / totalChecks) * 100 : 100,
      },
    }
  );
}

async function performHealthChecks(dependencies = {}) {
  const EndpointModel = dependencies.EndpointModel || Endpoint;
  const HistoryModel = dependencies.HistoryModel || MonitoringHistory;
  const endpoints = await EndpointModel.find({ enabled: true }).select('_id url');
  const results = await Promise.allSettled(endpoints.map((endpoint) => checkEndpoint(endpoint, { ...dependencies, EndpointModel, HistoryModel })));
  const failures = results.filter((result) => result.status === 'rejected');
  for (const failure of failures) {
    console.error('Endpoint health check could not be recorded:', {
      name: failure.reason?.name || 'Error',
      code: failure.reason?.code || 'UNKNOWN',
    });
  }
  return { checked: endpoints.length, failedToRecord: failures.length };
}

let activeHealthCheckRun;

function runHealthChecks(dependencies = {}) {
  if (activeHealthCheckRun) return activeHealthCheckRun;
  activeHealthCheckRun = performHealthChecks(dependencies).finally(() => {
    activeHealthCheckRun = undefined;
  });
  return activeHealthCheckRun;
}

function startHealthChecks() {
  let running = false;
  let stopped = false;
  let activeRun;

  const tick = async () => {
    if (running || stopped) return;
    running = true;
    activeRun = runHealthChecks()
      .then((summary) => console.log(`Health check cycle complete: ${summary.checked} checked, ${summary.failedToRecord} failed`))
      .catch((error) => console.error('Health check cycle failed:', error))
      .finally(() => {
        running = false;
        activeRun = undefined;
      });
    await activeRun;
  };

  const timer = setInterval(() => void tick(), intervalMs);
  void tick();

  return async function stopHealthChecks() {
    stopped = true;
    clearInterval(timer);
    if (activeRun) await activeRun;
  };
}

module.exports = { checkEndpoint, startHealthChecks, runHealthChecks };
