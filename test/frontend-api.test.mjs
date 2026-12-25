import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createApi } from '../frontend/src/api.mjs';

const require = createRequire(import.meta.url);
const apiRoutes = require('../shared/api-routes.json');
const endpointRoutes = require('../src/routes/endpoints.js');

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
}

test('frontend client loads every endpoint page and the real monitoring history route', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('/api/endpoints?page=1')) {
      return jsonResponse({ data: [{ _id: 'a' }], pagination: { page: 1, limit: 100, total: 101 } });
    }
    if (url.includes('/api/endpoints?page=2')) {
      return jsonResponse({ data: [{ _id: 'b' }], pagination: { page: 2, limit: 100, total: 101 } });
    }
    if (url.includes('/api/monitoring/history')) return jsonResponse({ data: [{ status: 'up', responseTimeMs: 42 }], pagination: { total: 1 } });
    throw new Error(`Unexpected request ${url}`);
  };
  const api = createApi({ baseUrl: 'http://pulseapi.test', fetchImpl });
  const endpoints = await api.getEndpoints();
  const history = await api.getHistory();

  assert.deepEqual(endpoints.data.map((item) => item._id), ['a', 'b']);
  assert.equal(history.data[0].responseTimeMs, 42);
  assert.deepEqual(calls, [
    `http://pulseapi.test${apiRoutes.endpoints}?page=1&limit=100`,
    `http://pulseapi.test${apiRoutes.endpoints}?page=2&limit=100`,
    `http://pulseapi.test${apiRoutes.monitoringHistory}?limit=100`,
  ]);
});

test('frontend client uses backend CRUD and manual-check routes with JSON payloads', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    return options.method === 'DELETE' ? new Response(null, { status: 204 }) : jsonResponse({ data: { ok: true } });
  };
  const api = createApi({ fetchImpl });
  await api.createEndpoint({ name: 'API', url: 'https://api.example' });
  await api.updateEndpoint('endpoint-1', { name: 'Renamed' });
  await api.deleteEndpoint('endpoint-1');
  await api.runCheck();

  assert.deepEqual(calls.map(({ url, options }) => [url, options.method || 'GET']), [
    [apiRoutes.endpoints, 'POST'],
    [`${apiRoutes.endpoints}/endpoint-1`, 'PATCH'],
    [`${apiRoutes.endpoints}/endpoint-1`, 'DELETE'],
    [apiRoutes.manualCheck, 'POST'],
  ]);
  assert.equal(JSON.parse(calls[0].options.body).name, 'API');
  assert.equal(JSON.parse(calls[1].options.body).name, 'Renamed');
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
});

test('frontend client presents backend errors and accepts no-content deletes', async () => {
  const failedApi = createApi({ fetchImpl: async () => jsonResponse({ error: 'Invalid endpoint id' }, 400) });
  await assert.rejects(failedApi.getHistory(), /Invalid endpoint id/);

  const api = createApi({ fetchImpl: async () => new Response(null, { status: 204 }) });
  assert.equal(await api.deleteEndpoint('endpoint-1'), null);
});

test('frontend endpoint payload uses the backend route and validation contract', async () => {
  const calls = [];
  const api = createApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    const error = endpointRoutes.validateEndpointInput(JSON.parse(options.body));
    return error ? jsonResponse({ error }, 400) : jsonResponse({ data: JSON.parse(options.body) }, 201);
  } });

  await assert.rejects(api.createEndpoint({ name: 'Private target', url: 'http://127.0.0.1/admin' }), /private or reserved/);
  assert.equal(calls[0].url, apiRoutes.endpoints);
  assert.equal(calls[0].options.method, 'POST');
});
