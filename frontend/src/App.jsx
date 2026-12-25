import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.mjs';
import EndpointDialog from './components/EndpointDialog.jsx';
import EndpointTable from './components/EndpointTable.jsx';
import HistoryTable from './components/HistoryTable.jsx';
import Icon from './components/Icon.jsx';
import MetricCard from './components/MetricCard.jsx';
import ResponseChart from './components/ResponseChart.jsx';
import Sidebar from './components/Sidebar.jsx';

function timeAgo(value) {
  if (!value) return 'Waiting for first sync';
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ago`;
}

function LoadingRows() {
  return <div className="loading-rows" aria-label="Loading monitoring data"><span /><span /><span /></div>;
}

export default function App() {
  const [endpoints, setEndpoints] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dialogEndpoint, setDialogEndpoint] = useState(undefined);
  const [saving, setSaving] = useState(false);

  const refreshDashboard = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    else setRefreshing(true);
    try {
      const [endpointResult, historyResult] = await Promise.all([api.getEndpoints(), api.getHistory()]);
      setEndpoints(Array.isArray(endpointResult.data) ? endpointResult.data : []);
      setHistory(Array.isArray(historyResult.data) ? historyResult.data : []);
      setLastUpdated(new Date());
      setError('');
      setLoaded(true);
    } catch (requestError) {
      setError(requestError.message || 'Could not load monitoring data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refreshDashboard(true);
    const interval = window.setInterval(() => refreshDashboard(), 30_000);
    return () => window.clearInterval(interval);
  }, [refreshDashboard]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(''), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const counts = useMemo(() => {
    const operational = endpoints.filter((item) => item.enabled && item.lastStatus === 'up').length;
    const failed = endpoints.filter((item) => item.enabled && item.lastStatus === 'down').length;
    const responseTimes = endpoints
      .filter((item) => item.lastResponseTimeMs != null)
      .map((item) => Number(item.lastResponseTimeMs))
      .filter(Number.isFinite);
    const average = responseTimes.length ? responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length : null;
    return { operational, failed, average };
  }, [endpoints]);

  const filteredEndpoints = useMemo(() => {
    const query = search.trim().toLowerCase();
    return endpoints.filter((endpoint) => {
      const matchesSearch = !query || endpoint.name.toLowerCase().includes(query) || endpoint.url.toLowerCase().includes(query);
      const status = !endpoint.enabled ? 'paused' : endpoint.lastStatus || 'unknown';
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [endpoints, search, statusFilter]);

  async function saveEndpoint(values) {
    setSaving(true);
    setActionError('');
    try {
      if (dialogEndpoint) {
        await api.updateEndpoint(dialogEndpoint._id, { name: values.name });
        setToast('Endpoint name updated');
      } else {
        await api.createEndpoint(values);
        setToast('Endpoint added to monitoring');
      }
      setDialogEndpoint(undefined);
      await refreshDashboard();
    } catch (requestError) {
      setActionError(requestError.message || 'Could not save endpoint.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteEndpoint(endpoint) {
    if (!window.confirm(`Delete “${endpoint.name}”? Existing monitoring history will remain.`)) return;
    setActionError('');
    try {
      await api.deleteEndpoint(endpoint._id);
      setToast('Endpoint deleted');
      await refreshDashboard();
    } catch (requestError) {
      setActionError(requestError.message || 'Could not delete endpoint.');
    }
  }

  async function runManualCheck() {
    setChecking(true);
    setActionError('');
    try {
      const result = await api.runCheck();
      const summary = result.data || {};
      setToast(`Check complete · ${summary.checked ?? 0} endpoint${summary.checked === 1 ? '' : 's'} checked`);
      await refreshDashboard();
    } catch (requestError) {
      setActionError(requestError.message || 'Could not run a manual health check.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>Overview</strong></div>
          <div className="topbar-right"><span className="sync-note"><span className={`sync-dot${error ? ' warning' : ''}`} />{error ? 'Sync issue' : `Updated ${timeAgo(lastUpdated)}`}</span><button className="avatar" aria-label="Pulse workspace account">P</button></div>
        </header>

        <div className="dashboard-content">
          <section className="page-heading">
            <div><div className="eyebrow">SYSTEM HEALTH</div><h1>Overview</h1><p>A clear view of your APIs, uptime, and performance.</p></div>
            <div className="heading-actions"><button className="button secondary refresh-button" onClick={() => refreshDashboard()} disabled={refreshing || loading}><Icon name="refresh" className={refreshing ? 'spin' : ''} size={16} />Refresh</button><button className="button primary" onClick={() => { setActionError(''); setDialogEndpoint(null); }}><Icon name="plus" size={17} />Add endpoint</button></div>
          </section>

          {error && <div className="alert-banner" role="alert"><span>{error}</span><button onClick={() => refreshDashboard(true)}>Try again</button></div>}
          {actionError && <div className="alert-banner action-alert" role="alert"><span>{actionError}</span><button onClick={() => setActionError('')} aria-label="Dismiss error">Dismiss</button></div>}

          <section className="metrics-grid" aria-label="API metrics">
            {loading && !loaded ? <>{[0, 1, 2, 3].map((item) => <div className="metric-card metric-skeleton" key={item}><span /><i /><span /></div>)}</> : <>
              <MetricCard label="Total APIs" value={endpoints.length} caption="Endpoints in your workspace" icon={<Icon name="grid" size={17} />} tone="blue" />
              <MetricCard label="Operational" value={counts.operational} caption="Currently responding" icon={<span className="metric-status green" />} tone="green" />
              <MetricCard label="Failed" value={counts.failed} caption="Need your attention" icon={<span className="metric-status red" />} tone="red" />
              <MetricCard label="Avg. response time" value={counts.average == null ? '—' : `${Math.round(counts.average)} ms`} caption="Across endpoints with a check" icon={<Icon name="activity" size={18} />} tone="purple" />
            </>}
          </section>

          <section className="section-card endpoints-card" id="endpoints">
            <div className="section-heading endpoints-heading">
              <div><div className="title-line"><h2>Endpoints</h2><span className="count-pill">{endpoints.length}</span></div><p>Live status and performance for your monitored APIs.</p></div>
              <button className="button check-button" onClick={runManualCheck} disabled={checking || loading}><Icon name="refresh" className={checking ? 'spin' : ''} size={15} />{checking ? 'Checking…' : 'Run health check'}</button>
            </div>
            <div className="table-toolbar"><label className="search-box"><Icon name="search" size={16} /><input aria-label="Search endpoints" placeholder="Search endpoints…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label className="filter-select"><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="up">Operational</option><option value="down">Failed</option><option value="paused">Paused</option><option value="unknown">Waiting</option></select></label></div>
            {loading && !loaded ? <LoadingRows /> : error && !loaded ? <div className="empty-state"><div className="empty-icon"><Icon name="activity" size={22} /></div><strong>Monitoring data is unavailable</strong><span>Check that the PulseAPI server is running, then try again.</span><button className="button secondary" onClick={() => refreshDashboard(true)}>Retry connection</button></div> : endpoints.length === 0 ? <div className="empty-state"><div className="empty-icon"><Icon name="pulse" size={22} /></div><strong>Your monitoring starts here</strong><span>Add your first endpoint to begin collecting live health data.</span><button className="button primary" onClick={() => { setActionError(''); setDialogEndpoint(null); }}><Icon name="plus" size={16} />Add endpoint</button></div> : <EndpointTable endpoints={filteredEndpoints} onRename={(endpoint) => { setActionError(''); setDialogEndpoint(endpoint); }} onDelete={deleteEndpoint} />}
          </section>

          <div className="lower-grid" id="monitoring">
            <section className="section-card chart-card">
              <div className="section-heading"><div><h2>Response time</h2><p>Recent health check performance</p></div><span className="chart-legend"><i /> Response time</span></div>
              {loading && !loaded ? <div className="chart-loading"><span /></div> : <ResponseChart history={history} />}
            </section>
            <section className="section-card history-card">
              <div className="section-heading"><div><h2>Recent activity</h2><p>Latest recorded health checks</p></div><a className="text-link" href="#endpoints">All endpoints <Icon name="arrow" size={14} /></a></div>
              {loading && !loaded ? <LoadingRows /> : <HistoryTable history={history} />}
            </section>
          </div>
          <footer className="page-footer"><span>PulseAPI Monitor</span><span>Health data refreshes every 30 seconds</span></footer>
        </div>
      </main>

      {dialogEndpoint !== undefined && <EndpointDialog endpoint={dialogEndpoint || undefined} saving={saving} error={actionError} onClose={() => setDialogEndpoint(undefined)} onSubmit={saveEndpoint} />}
      {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
    </div>
  );
}
