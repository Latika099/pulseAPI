import StatusBadge from './StatusBadge.jsx';

function formatTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function HistoryTable({ history }) {
  if (!history.length) return <div className="history-empty">No checks have been recorded yet.</div>;
  return <div className="history-list">
    {history.slice(0, 8).map((item) => {
      const endpointName = item.endpoint?.name || 'Removed endpoint';
      return <div className="history-row" key={item._id}>
        <span className={`history-mark ${item.status === 'up' ? 'success' : 'failure'}`} />
        <div className="history-main"><strong>{endpointName}</strong><span>{item.error || (item.statusCode ? `HTTP ${item.statusCode}` : 'Health check')}</span></div>
        <div className="history-meta"><StatusBadge status={item.status} /><span>{Math.round(Number(item.responseTimeMs) || 0)} ms</span><time>{formatTime(item.checkedAt)}</time></div>
      </div>;
    })}
  </div>;
}
