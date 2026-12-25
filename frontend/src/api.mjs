export function createApi({ baseUrl = '', fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  async function request(path, options = {}) {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });

    if (response.status === 204) return null;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  }

  return {
    async getEndpoints() {
      const firstPage = await request('/api/endpoints?page=1&limit=100');
      const pages = Math.ceil((firstPage.pagination?.total || 0) / 100);
      if (pages <= 1) return firstPage;
      const remainingPages = await Promise.all(
        Array.from({ length: pages - 1 }, (_item, index) => request(`/api/endpoints?page=${index + 2}&limit=100`))
      );
      return { ...firstPage, data: [firstPage.data, ...remainingPages.map((page) => page.data)].flat() };
    },
    getHistory() {
      return request('/api/monitoring/history?limit=100');
    },
    createEndpoint(endpoint) {
      return request('/api/endpoints', { method: 'POST', body: JSON.stringify(endpoint) });
    },
    updateEndpoint(id, update) {
      return request(`/api/endpoints/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(update),
      });
    },
    deleteEndpoint(id) {
      return request(`/api/endpoints/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    runCheck() {
      return request('/api/monitoring/check', { method: 'POST' });
    },
  };
}

export const api = createApi();
