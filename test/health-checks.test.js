const test = require('node:test');
const assert = require('node:assert/strict');
const { checkEndpoint, runHealthChecks } = require('../src/services/healthChecks');

function fakeDependencies(request) {
  const endpoints = [{ _id: 'endpoint-1', url: 'https://target.example/health' }];
  const history = [];
  const updates = [];
  const EndpointModel = {
    find(filter) {
      assert.deepEqual(filter, { enabled: true });
      return { select: async () => endpoints };
    },
    updateOne: async (...args) => updates.push(args),
  };
  const HistoryModel = {
    create: async (record) => history.push(record),
    countDocuments: async (filter) => history.filter((item) => item.endpoint === filter.endpoint
      && (!filter.status || item.status === filter.status)).length,
  };
  return { EndpointModel, HistoryModel, request, timeoutMs: 50, history, updates };
}

test('records successful health checks and updates status, response time and uptime', async () => {
  const dependencies = fakeDependencies(async (_url, options) => {
    assert.equal(options.timeoutMs, 50);
    return { statusCode: 204, ok: true };
  });

  const result = await runHealthChecks(dependencies);
  assert.deepEqual(result, { checked: 1, failedToRecord: 0 });
  assert.equal(dependencies.history[0].status, 'up');
  assert.equal(dependencies.history[0].statusCode, 204);
  assert.equal(dependencies.updates[0][1].$set.lastStatus, 'up');
  assert.equal(dependencies.updates[0][1].$set.uptimePercentage, 100);
  assert.ok(dependencies.updates[0][1].$set.lastResponseTimeMs >= 0);
});

test('records HTTP failures as down without losing response code', async () => {
  const dependencies = fakeDependencies(async () => ({ statusCode: 503, ok: false }));
  await runHealthChecks(dependencies);
  assert.equal(dependencies.history[0].status, 'down');
  assert.equal(dependencies.history[0].statusCode, 503);
  assert.equal(dependencies.history[0].error, 'HTTP 503');
  assert.equal(dependencies.updates[0][1].$set.uptimePercentage, 0);
});

test('calculates uptime from both successful and failed recorded checks', async () => {
  const results = [{ statusCode: 200, ok: true }, { statusCode: 500, ok: false }];
  const dependencies = fakeDependencies(async () => results.shift());
  await runHealthChecks(dependencies);
  await runHealthChecks(dependencies);
  assert.equal(dependencies.history.length, 2);
  assert.equal(dependencies.updates[1][1].$set.uptimePercentage, 50);
});

test('turns request timeouts into safe recorded failures', async () => {
  const dependencies = fakeDependencies(async () => { throw new Error('Health check request timed out'); });
  await runHealthChecks(dependencies);
  assert.equal(dependencies.history[0].status, 'down');
  assert.equal(dependencies.history[0].statusCode, null);
  assert.equal(dependencies.history[0].error, 'Request timed out after 50ms');
});

test('does not expose network error details in stored check history', async () => {
  const dependencies = fakeDependencies(async () => { throw new Error('connection refused for https://secret.example/token'); });
  await checkEndpoint({ _id: 'endpoint-1', url: 'https://target.example/health' }, dependencies);
  assert.equal(dependencies.history[0].error, 'Health check request failed');
  assert.doesNotMatch(dependencies.history[0].error, /secret|token/);
});

test('coalesces a manual and scheduled check cycle while one cycle is still active', async () => {
  let releaseRequest;
  let findCalls = 0;
  const dependencies = fakeDependencies(() => new Promise((resolve) => { releaseRequest = () => resolve({ statusCode: 200, ok: true }); }));
  const originalFind = dependencies.EndpointModel.find;
  dependencies.EndpointModel.find = (...args) => {
    findCalls += 1;
    return originalFind(...args);
  };

  const first = runHealthChecks(dependencies);
  const second = runHealthChecks(dependencies);
  assert.equal(first, second);
  await new Promise((resolve) => setImmediate(resolve));
  releaseRequest();
  await Promise.all([first, second]);
  assert.equal(findCalls, 1);
  assert.equal(dependencies.history.length, 1);
});
