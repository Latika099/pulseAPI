const labels = { up: 'Operational', down: 'Failed', unknown: 'Waiting', paused: 'Paused' };

export default function StatusBadge({ status }) {
  const value = labels[status] ? status : 'unknown';
  return <span className={`status-badge ${value}`}><span className="status-dot" />{labels[value]}</span>;
}
