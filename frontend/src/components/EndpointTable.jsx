import Icon from './Icon.jsx';
import StatusBadge from './StatusBadge.jsx';

function formatDuration(value) {
  return value == null ? '—' : `${Math.round(value)} ms`;
}

function formatDate(value) {
  if (!value) return 'Not checked yet';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not checked yet' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function EndpointTable({ endpoints, onRename, onDelete }) {
  if (!endpoints.length) {
    return <div className="empty-state"><div className="empty-icon"><Icon name="pulse" size={22} /></div><strong>No endpoints match</strong><span>Try another search or add a monitored endpoint.</span></div>;
  }

  return (
    <div className="table-scroll">
      <table className="endpoint-table">
        <thead><tr><th>ENDPOINT</th><th>STATUS</th><th>RESPONSE</th><th>UPTIME</th><th>LAST CHECKED</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{endpoints.map((endpoint) => {
          const status = !endpoint.enabled ? 'paused' : endpoint.lastStatus === 'up' || endpoint.lastStatus === 'down' ? endpoint.lastStatus : 'unknown';
          return <tr key={endpoint._id}>
            <td><div className="endpoint-name">{endpoint.name}</div><div className="endpoint-url">{endpoint.url}</div></td>
            <td><StatusBadge status={status} /></td>
            <td className="table-number">{formatDuration(endpoint.lastResponseTimeMs)}</td>
            <td className="table-number">{endpoint.lastCheckedAt ? `${Number(endpoint.uptimePercentage ?? 0).toFixed(2)}%` : '—'}</td>
            <td className="last-checked">{formatDate(endpoint.lastCheckedAt)}</td>
            <td><div className="row-actions"><button className="icon-button small" onClick={() => onRename(endpoint)} aria-label={`Rename ${endpoint.name}`} title="Rename"><Icon name="edit" size={16} /></button><button className="icon-button small danger-hover" onClick={() => onDelete(endpoint)} aria-label={`Delete ${endpoint.name}`} title="Delete"><Icon name="trash" size={16} /></button></div></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  );
}
