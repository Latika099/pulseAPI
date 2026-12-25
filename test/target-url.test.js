const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isBlockedHostname,
  isPublicAddress,
  parseTargetUrl,
  requestEndpoint,
  resolvePublicTarget,
} = require('../src/security/targetUrl');

test('accepts public HTTP and HTTPS URLs but rejects credentials and local hosts', () => {
  assert.equal(parseTargetUrl('https://status.example.com/health').protocol, 'https:');
  assert.equal(parseTargetUrl('http://8.8.8.8/status').hostname, '8.8.8.8');
  for (const value of [
    'file:///etc/passwd',
    'http://localhost/health',
    'http://localhost./health',
    'http://service.local/health',
    'https://user:password@example.com/health',
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
  ]) {
    assert.throws(() => parseTargetUrl(value), { message: /public|private|reserved/i }, value);
  }
});

test('blocks private, link-local, reserved and non-global IP ranges', () => {
  for (const address of [
    '0.1.2.3', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.1.1',
    '172.16.0.1', '192.168.1.1', '198.18.0.1', '203.0.113.8', '224.0.0.1',
    '::', '::1', 'fc00::1', 'fe80::1', 'ff02::1', '2001:db8::1', '2002::1',
  ]) assert.equal(isPublicAddress(address), false, address);

  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test('rejects DNS names resolving to any private address and pins the approved address', async () => {
  const url = parseTargetUrl('https://target.example/health');
  await assert.rejects(
    resolvePublicTarget(url, { lookup: async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.4', family: 4 }] }),
    /private or reserved/
  );

  const target = await resolvePublicTarget(url, {
    lookup: async () => [{ address: '8.8.8.8', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }],
  });
  assert.deepEqual(target, { address: '8.8.8.8', family: 4 });
});

test('times out DNS lookup without attempting a health-check request', async () => {
  const url = parseTargetUrl('https://slow-dns.example/health');
  await assert.rejects(
    resolvePublicTarget(url, { timeoutMs: 10, lookup: () => new Promise(() => {}) }),
    /DNS lookup failed or timed out/
  );
});

test('validates redirect destinations and refuses redirects to private networks', async () => {
  let requests = 0;
  await assert.rejects(requestEndpoint('https://target.example/start', {
    lookup: async () => [{ address: '8.8.8.8', family: 4 }],
    send: async () => {
      requests += 1;
      return { statusCode: 302, location: 'http://127.0.0.1/admin' };
    },
  }), /private or reserved/);
  assert.equal(requests, 1);
});

test('follows only a bounded chain of public redirects', async () => {
  let requests = 0;
  const result = await requestEndpoint('https://target.example/start', {
    lookup: async () => [{ address: '8.8.8.8', family: 4 }],
    send: async () => {
      requests += 1;
      return requests < 2
        ? { statusCode: 302, location: '/health' }
        : { statusCode: 204, location: null };
    },
  });
  assert.deepEqual(result, { statusCode: 204, ok: true });
  assert.equal(requests, 2);
});

test('blocks internal hostname suffixes', () => {
  assert.equal(isBlockedHostname('db.internal'), true);
  assert.equal(isBlockedHostname('router.home.arpa'), true);
  assert.equal(isBlockedHostname('public.example'), false);
});
