const test = require('node:test');
const assert = require('node:assert/strict');
const apiRoutes = require('../shared/api-routes.json');
const endpointRoutes = require('../src/routes/endpoints');
const { errorHandler, notFound } = require('../src/middleware/errors');

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('backend and browser share the endpoint and monitoring route bases', () => {
  assert.equal(apiRoutes.health, '/health');
  assert.equal(apiRoutes.endpoints, '/api/endpoints');
  assert.equal(apiRoutes.monitoring, '/api/monitoring');
  assert.equal(apiRoutes.monitoringHistory, `${apiRoutes.monitoring}/history`);
  assert.equal(apiRoutes.manualCheck, `${apiRoutes.monitoring}/check`);
});

test('endpoint input validation accepts public URLs and rejects private targets', () => {
  assert.equal(endpointRoutes.validateEndpointInput({ name: 'Status API', url: 'https://status.example.com' }), null);
  assert.match(endpointRoutes.validateEndpointInput({ name: 'Local API', url: 'http://127.0.0.1/admin' }), /private or reserved/i);
  assert.match(endpointRoutes.validateEndpointInput({ name: 'Bad URL', url: 'file:///tmp/data' }), /public HTTP or HTTPS/i);
});

test('malformed JSON returns a safe 400 response', () => {
  const response = mockResponse();
  errorHandler({ type: 'entity.parse.failed' }, {}, response, () => {});
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: 'Request body must be valid JSON' });
});

test('oversized requests and cast errors return safe responses', () => {
  const tooLarge = mockResponse();
  errorHandler({ type: 'entity.too.large' }, {}, tooLarge, () => {});
  assert.equal(tooLarge.statusCode, 413);

  const cast = mockResponse();
  errorHandler({ name: 'CastError', message: 'secret connection string' }, {}, cast, () => {});
  assert.equal(cast.statusCode, 400);
  assert.deepEqual(cast.body, { error: 'Invalid request value' });
});

test('unknown route response is JSON 404', () => {
  const response = mockResponse();
  notFound({}, response);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { error: 'Route not found' });
});
