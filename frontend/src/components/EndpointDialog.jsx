import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

export default function EndpointDialog({ endpoint, saving, error, onClose, onSubmit }) {
  const [name, setName] = useState(endpoint?.name || '');
  const [url, setUrl] = useState(endpoint?.url || '');

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    onSubmit({ name: name.trim(), ...(endpoint ? {} : { url: url.trim() }) });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="endpoint-modal-title">
        <div className="modal-heading">
          <div><div className="eyebrow">ENDPOINT SETTINGS</div><h2 id="endpoint-modal-title">{endpoint ? 'Rename endpoint' : 'Add endpoint'}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><Icon name="plus" className="close-icon" /></button>
        </div>
        <p className="modal-description">{endpoint ? 'Choose a clear name for this monitored service.' : 'Add an HTTP endpoint to your monitoring workspace.'}</p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="endpoint-name">Endpoint name</label>
          <input id="endpoint-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Production API" maxLength="120" autoFocus required />
          {!endpoint && <><label className="field-label" htmlFor="endpoint-url">URL</label><input id="endpoint-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://api.example.com/health" maxLength="2048" required /></>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="modal-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? 'Saving…' : endpoint ? 'Save name' : 'Add endpoint'}</button></div>
        </form>
      </section>
    </div>
  );
}
