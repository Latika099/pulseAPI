import Icon from './Icon.jsx';

const items = [
  { label: 'Overview', icon: 'grid', href: '#overview' },
  { label: 'Endpoints', icon: 'pulse', href: '#endpoints' },
  { label: 'Monitoring', icon: 'activity', href: '#monitoring' },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <a className="brand" href="#overview" aria-label="PulseAPI home">
        <span className="brand-mark"><Icon name="pulse" size={21} /></span>
        <span>pulse<span className="brand-light">api</span></span>
      </a>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {items.map((item, index) => (
          <a className={`nav-item${index === 0 ? ' active' : ''}`} href={item.href} key={item.label}>
            <Icon name={item.icon} size={17} />
            <span>{item.label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-live"><span className="live-dot" /> Monitoring active</div>
        <div className="account-card">
          <div className="account-avatar">P</div>
          <div className="account-copy"><strong>Pulse workspace</strong><span>API monitoring</span></div>
          <Icon name="more" size={17} />
        </div>
      </div>
    </aside>
  );
}
