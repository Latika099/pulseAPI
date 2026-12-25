const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');

const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 10_000;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const blockedHostnames = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.google',
  'metadata.azure.internal',
]);

function hostWithoutBrackets(hostname) {
  return hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
}

function isPublicIpv4(address) {
  const octets = address.split('.').map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;

  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && c === 0) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function ipv4FromMappedIpv6(groups) {
  const high = groups[6];
  const low = groups[7];
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

function expandIpv6(address) {
  let value = address.toLowerCase();
  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':');
    const ipv4 = value.slice(lastColon + 1);
    if (net.isIP(ipv4) !== 4) return null;
    const [a, b, c, d] = ipv4.split('.').map(Number);
    value = `${value.slice(0, lastColon)}:${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right].map((part) => Number.parseInt(part, 16));
  return groups.length === 8 && groups.every((part) => Number.isInteger(part) && part >= 0 && part <= 0xffff) ? groups : null;
}

function isPublicIpv6(address) {
  const groups = expandIpv6(address);
  if (!groups) return false;
  const allFirstFiveZero = groups.slice(0, 5).every((part) => part === 0);
  if (allFirstFiveZero && groups[5] === 0xffff) return isPublicIpv4(ipv4FromMappedIpv6(groups));
  if (groups.slice(0, 6).every((part) => part === 0)) return false;

  // Restrict IPv6 targets to global unicast space and reject transition and documentation ranges.
  if ((groups[0] & 0xe000) !== 0x2000) return false;
  if (groups[0] === 0x2001 && (groups[1] === 0 || groups[1] <= 0x01ff || groups[1] === 0x0db8)) return false;
  if (groups[0] === 0x2002) return false;
  return true;
}

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return isPublicIpv4(address);
  if (family === 6) return isPublicIpv6(address);
  return false;
}

function isBlockedHostname(hostname) {
  const host = hostWithoutBrackets(hostname);
  return blockedHostnames.has(host)
    || ['.localhost', '.local', '.internal', '.home.arpa'].some((suffix) => host.endsWith(suffix));
}

function parseTargetUrl(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A valid public HTTP or HTTPS URL is required');
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('A valid public HTTP or HTTPS URL is required');
  }

  const hostname = hostWithoutBrackets(url.hostname);
  if (!['http:', 'https:'].includes(url.protocol) || !hostname || url.username || url.password || isBlockedHostname(hostname)) {
    throw new Error('A valid public HTTP or HTTPS URL is required');
  }
  if (net.isIP(hostname) && !isPublicAddress(hostname)) {
    throw new Error('Monitoring private or reserved network addresses is not allowed');
  }
  return url;
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Health check request timed out')), timeoutMs);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function resolvePublicTarget(url, { lookup = dns.lookup, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const hostname = hostWithoutBrackets(url.hostname);
  const family = net.isIP(hostname);
  if (family) return { address: hostname, family };
  if (isBlockedHostname(hostname)) throw new Error('Monitoring private or reserved network addresses is not allowed');

  let addresses;
  try {
    addresses = await withTimeout(lookup(hostname, { all: true, verbatim: true }), timeoutMs);
  } catch {
    throw new Error('Health check DNS lookup failed or timed out');
  }
  if (!Array.isArray(addresses) || addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Monitoring private or reserved network addresses is not allowed');
  }
  return addresses[0];
}

function sendRequest(url, resolved, timeoutMs) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const hostname = hostWithoutBrackets(url.hostname);
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const timer = setTimeout(() => {
      request.destroy(new Error('Health check request timed out'));
    }, timeoutMs);

    const request = client.request({
      protocol: url.protocol,
      hostname,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      headers: { host: url.host, 'user-agent': 'PulseAPI-Monitor/1.0' },
      ...(url.protocol === 'https:' && !net.isIP(hostname) ? { servername: hostname } : {}),
      lookup(_requestedHost, options, callback) {
        const respond = typeof options === 'function' ? options : callback;
        if (options && options.all) respond(null, [resolved]);
        else respond(null, resolved.address, resolved.family);
      },
    }, (response) => {
      response.on('error', () => {});
      const result = { statusCode: response.statusCode || 0, location: response.headers.location || null };
      response.destroy();
      finish(resolve, result);
    });

    request.on('error', (error) => finish(reject, error));
    request.end();
  });
}

async function requestEndpoint(value, { timeoutMs = DEFAULT_TIMEOUT_MS, lookup = dns.lookup, send = sendRequest } = {}) {
  let url = parseTargetUrl(value);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const resolved = await resolvePublicTarget(url, { lookup, timeoutMs });
    const response = await send(url, resolved, timeoutMs);
    if (!REDIRECT_CODES.has(response.statusCode) || !response.location) {
      return {
        statusCode: response.statusCode,
        ok: response.statusCode >= 200 && response.statusCode < 300,
      };
    }
    if (redirects === MAX_REDIRECTS) throw new Error('Health check exceeded the redirect limit');
    url = parseTargetUrl(new URL(response.location, url).toString());
  }
  throw new Error('Health check exceeded the redirect limit');
}

module.exports = {
  isBlockedHostname,
  isPublicAddress,
  parseTargetUrl,
  requestEndpoint,
  resolvePublicTarget,
};
