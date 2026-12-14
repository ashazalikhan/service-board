import React, { useState } from 'react';

const SEVERITIES = ['low', 'medium', 'high', 'critical'];

function formatWhen(value) {
  if (!value) return 'Unknown time';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function IncidentPanel({
  service,
  services,
  incidents,
  loading,
  error,
  onCreate,
  onResolve,
  onAddNote,
}) {
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('low');
  const [serviceId, setServiceId] = useState(service._id);
  const [formError, setFormError] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [notes, setNotes] = useState({});
  const [noteError, setNoteError] = useState({});
  const [noteBusy, setNoteBusy] = useState({});
  const [resolveBusy, setResolveBusy] = useState({});
  const [resolveError, setResolveError] = useState({});

  const ordered = [...incidents].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  );

  async function submitIncident(event) {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) {
      setFormError('A title is required.');
      return;
    }
    if (!serviceId) {
      setFormError('A service id is required.');
      return;
    }
    setFormBusy(true);
    setFormError('');
    try {
      await onCreate({ title: nextTitle, severity, service: serviceId });
      setTitle('');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setFormBusy(false);
    }
  }

  async function submitNote(event, incidentId) {
    event.preventDefault();
    const note = (notes[incidentId] || '').trim();
    if (!note) {
      setNoteError((current) => ({ ...current, [incidentId]: 'A note is required.' }));
      return;
    }
    setNoteBusy((current) => ({ ...current, [incidentId]: true }));
    setNoteError((current) => ({ ...current, [incidentId]: '' }));
    try {
      await onAddNote(incidentId, note);
      setNotes((current) => ({ ...current, [incidentId]: '' }));
    } catch (err) {
      setNoteError((current) => ({ ...current, [incidentId]: err.message }));
    } finally {
      setNoteBusy((current) => ({ ...current, [incidentId]: false }));
    }
  }

  async function submitResolve(incidentId) {
    setResolveBusy((current) => ({ ...current, [incidentId]: true }));
    setResolveError((current) => ({ ...current, [incidentId]: '' }));
    try {
      await onResolve(incidentId);
    } catch (err) {
      setResolveError((current) => ({ ...current, [incidentId]: err.message }));
    } finally {
      setResolveBusy((current) => ({ ...current, [incidentId]: false }));
    }
  }

  return (
    <section className="panel" aria-live="polite">
      <div className="rule">
        <span className="line stub" />
        <h2>{service.name}</h2>
        <span className="line" />
      </div>

      {loading ? <p className="sub">Loading incidents…</p> : null}
      {error ? <p className="banner">{error}</p> : null}

      {!loading && !error && ordered.length === 0 ? (
        <p className="sub">No incidents reported for this service.</p>
      ) : null}

      {ordered.map((incident) => (
        <article
          className="incident"
          key={incident._id}
          data-guide={incident.status !== 'resolved' ? 'incident-card' : undefined}
        >
          <h3>{incident.title}</h3>
          <p className="incident-meta">
            <span className={`meta-severity state-${severityClass(incident.severity)}`}>
              {incident.severity}
            </span>
            {' · '}
            <span className={`meta-status state-${statusClass(incident.status)}`}>
              {incident.status}
            </span>
            {' · '}
            {formatWhen(incident.createdAt)}
            {incident.resolvedAt ? ` · Resolved ${formatWhen(incident.resolvedAt)}` : ''}
          </p>
          {Array.isArray(incident.updates) && incident.updates.length > 0 ? (
            <ul className="updates">
              {[...incident.updates]
                .sort(
                  (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
                )
                .map((update, index) => (
                  <li className="update" key={`${incident._id}-update-${index}`}>
                    <span className="update-note">{update.note}</span>
                    <span className="update-time">{formatWhen(update.createdAt)}</span>
                  </li>
                ))}
            </ul>
          ) : null}
          <form className="note-form" onSubmit={(event) => submitNote(event, incident._id)}>
            <input
              type="text"
              value={notes[incident._id] || ''}
              placeholder="Add a note"
              aria-label={`Note for ${incident.title}`}
              onChange={(event) => {
                const value = event.target.value;
                setNotes((current) => ({ ...current, [incident._id]: value }));
              }}
            />
            <button className="button" type="submit" disabled={noteBusy[incident._id]}>
              {noteBusy[incident._id] ? 'Saving' : 'Add'}
            </button>
            {incident.status !== 'resolved' ? (
              <button
                className="button"
                type="button"
                disabled={resolveBusy[incident._id]}
                onClick={() => submitResolve(incident._id)}
              >
                {resolveBusy[incident._id] ? 'Saving' : 'Resolve'}
              </button>
            ) : null}
            {noteError[incident._id] ? (
              <p className="inline-error">{noteError[incident._id]}</p>
            ) : null}
            {resolveError[incident._id] ? (
              <p className="inline-error">{resolveError[incident._id]}</p>
            ) : null}
          </form>
        </article>
      ))}

      <form className="open-form" data-guide="incident-form" onSubmit={submitIncident}>
        <p className="panel-label">Open incident</p>
        <label className="field">
          <span>Title</span>
          <input
            type="text"
            value={title}
            placeholder="Incident title"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Severity</span>
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            {SEVERITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Service</span>
          <select
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
          >
            {services.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {formError ? <p className="inline-error">{formError}</p> : null}
        <button className="button" type="submit" disabled={formBusy}>
          {formBusy ? 'Saving' : 'Open'}
        </button>
      </form>
    </section>
  );
}

function severityClass(severity) {
  if (severity === 'critical' || severity === 'high') return 'critical';
  if (severity === 'medium') return 'warning';
  if (severity === 'low') return 'low';
  return 'unknown';
}

function statusClass(status) {
  if (status === 'resolved') return 'operational';
  if (status === 'monitoring' || status === 'identified') return 'warning';
  if (status === 'investigating') return 'critical';
  return 'unknown';
}
