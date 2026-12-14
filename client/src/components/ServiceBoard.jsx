import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addIncidentNote,
  createIncident,
  getBoard,
  getServiceIncidents,
  resolveIncident,
} from '../api';
import { countOpen, formatUptime, levelFromIncidents } from '../metrics';
import DayStrip from './DayStrip';
import GuideOverlay from './GuideOverlay';
import IncidentPanel from './IncidentPanel';

const STATUS_LABEL = {
  operational: 'Operational',
  warning: 'Degraded',
  critical: 'Critical',
  loading: 'Loading',
  unknown: 'Unknown',
};

function normalizeBoard(data) {
  const metrics = data?.metrics;
  return {
    services: Array.isArray(data?.services) ? data.services : [],
    incidents: Array.isArray(data?.incidents) ? data.incidents : [],
    metrics:
      metrics && Array.isArray(metrics.days) && typeof metrics.uptimePercent === 'number'
        ? metrics
        : null,
  };
}

export default function ServiceBoard() {
  const [board, setBoard] = useState(null);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState('');
  const [histories, setHistories] = useState({});
  const [selectedSlug, setSelectedSlug] = useState('');
  const [panelIncidents, setPanelIncidents] = useState([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState('');
  const [guideStep, setGuideStep] = useState(0);
  const [guidePick, setGuidePick] = useState(0);
  const requestGen = useRef(0);
  const panelGen = useRef(0);
  const selectedSlugRef = useRef('');
  const guidePickBaseline = useRef(null);
  const guideOpenBaseline = useRef(null);
  const guideSawOpen = useRef(false);

  const loadHistories = useCallback(async (services, gen, { quiet = false } = {}) => {
    if (!quiet) {
      setHistories(
        Object.fromEntries(
          services.map((service) => [service.slug, { loading: true, error: '', incidents: [] }]),
        ),
      );
    }

    const entries = await Promise.all(
      services.map(async (service) => {
        try {
          const data = await getServiceIncidents(service.slug);
          return [
            service.slug,
            {
              loading: false,
              error: '',
              incidents: Array.isArray(data?.incidents) ? data.incidents : [],
            },
          ];
        } catch (error) {
          return [service.slug, { loading: false, error: error.message, incidents: [] }];
        }
      }),
    );

    if (gen !== requestGen.current) return;
    setHistories(Object.fromEntries(entries));
  }, []);

  const loadBoard = useCallback(async () => {
    const gen = requestGen.current + 1;
    requestGen.current = gen;
    setBoardLoading(true);
    setBoardError('');
    try {
      const data = normalizeBoard(await getBoard());
      if (gen !== requestGen.current) return;
      setBoard(data);
      setBoardLoading(false);
      await loadHistories(data.services, gen);
    } catch (error) {
      if (gen !== requestGen.current) return;
      setBoardError(error.message);
      setBoardLoading(false);
    }
  }, [loadHistories]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    if (guideStep !== 1) {
      guidePickBaseline.current = null;
      return;
    }
    if (guidePickBaseline.current == null) {
      guidePickBaseline.current = guidePick;
    }
    if (selectedSlug && guidePick !== guidePickBaseline.current) {
      setGuideStep(2);
    }
  }, [guideStep, guidePick, selectedSlug]);

  useEffect(() => {
    if (guideStep !== 2) {
      guideOpenBaseline.current = null;
      return;
    }
    if (panelLoading) return;
    if (guideOpenBaseline.current == null) {
      guideOpenBaseline.current = new Set(
        panelIncidents
          .filter((incident) => incident.status !== 'resolved')
          .map((incident) => incident._id),
      );
      return;
    }
    const opened = panelIncidents.some(
      (incident) =>
        incident.status !== 'resolved' && !guideOpenBaseline.current.has(incident._id),
    );
    if (opened) setGuideStep(3);
  }, [guideStep, panelLoading, panelIncidents]);

  useEffect(() => {
    if (guideStep !== 3) {
      guideSawOpen.current = false;
      return;
    }
    if (panelLoading) return;
    const open = panelIncidents.filter((incident) => incident.status !== 'resolved').length;
    if (open > 0) {
      guideSawOpen.current = true;
      return;
    }
    if (guideSawOpen.current) setGuideStep(0);
  }, [guideStep, panelLoading, panelIncidents]);

  const services = board?.services ?? [];
  const selected = services.find((service) => service.slug === selectedSlug) || null;

  const historyState = useMemo(() => {
    const records = services.map((service) => ({
      service,
      history: histories[service.slug],
    }));
    const pending = records.some((record) => !record.history || record.history.loading);
    const failures = records.filter((record) => record.history && record.history.error);
    const incidents = records.flatMap((record) =>
      record.history && !record.history.loading && !record.history.error
        ? record.history.incidents
        : [],
    );
    return { pending, failures, incidents, settled: services.length === 0 || !pending };
  }, [services, histories]);

  const days = useMemo(() => {
    const raw = board?.metrics?.days;
    if (!Array.isArray(raw)) return [];
    return raw.map((day) => ({
      key: day.date,
      num: day.day,
      count: day.count,
      color: day.color,
      ratio: day.ratio,
      label: `${day.date} · ${day.count} incident${day.count === 1 ? '' : 's'}`,
    }));
  }, [board?.metrics]);

  const uptime = board?.metrics ? formatUptime(board.metrics.uptimePercent) : '…';
  const metricsReady = Boolean(board?.metrics);

  function levelFor(service) {
    const history = histories[service.slug];
    if (!history || history.loading) return 'loading';
    if (history.error) return 'unknown';
    return levelFromIncidents(history.incidents);
  }

  function countFor(service) {
    const history = histories[service.slug];
    if (!history || history.loading) return '…';
    if (history.error) return '—';
    return String(history.incidents.length);
  }

  const overall = services.reduce((worst, service) => {
    const level = levelFor(service);
    if (level === 'critical' || worst === 'critical') return 'critical';
    if (level === 'warning' || worst === 'warning') return 'warning';
    if (level === 'unknown' || worst === 'unknown') return 'unknown';
    if (level === 'loading' || worst === 'loading') return 'loading';
    return 'operational';
  }, 'operational');

  const openCount = historyState.settled
    ? countOpen(historyState.incidents)
    : null;
  const serviceCount = board ? services.length : null;
  const boardIncidentCount = board ? board.incidents.length : null;
  const boardOpenCount = board
    ? board.incidents.filter((incident) => incident.status !== 'resolved').length
    : null;

  const headline = describeBoard({
    loading: boardLoading,
    error: boardError,
    hasBoard: Boolean(board),
    serviceCount: services.length,
    overall,
    openCount: boardOpenCount ?? openCount,
    incidentTotal: historyState.incidents.length,
    failed: historyState.failures.length > 0,
    pending: historyState.pending && services.length > 0,
  });

  async function selectService(service) {
    const gen = panelGen.current + 1;
    panelGen.current = gen;
    setSelectedSlug(service.slug);
    if (guideStep === 1) setGuidePick((current) => current + 1);
    setPanelLoading(true);
    setPanelError('');
    setPanelIncidents([]);
    try {
      const data = await getServiceIncidents(service.slug);
      if (gen !== panelGen.current) return;
      setPanelIncidents(Array.isArray(data?.incidents) ? data.incidents : []);
      setPanelLoading(false);
    } catch (error) {
      if (gen !== panelGen.current) return;
      setPanelError(error.message);
      setPanelLoading(false);
    }
  }

  selectedSlugRef.current = selectedSlug;

  async function refreshAfterWrite(slug) {
    const gen = requestGen.current + 1;
    requestGen.current = gen;
    const data = normalizeBoard(await getBoard());
    if (gen !== requestGen.current) return;
    setBoard(data);
    const stillThere = data.services.some((service) => service.slug === slug);
    if (!stillThere) {
      setSelectedSlug('');
      setPanelIncidents([]);
      setPanelError('');
    }
    await loadHistories(data.services, gen, { quiet: true });
    if (gen !== requestGen.current || selectedSlugRef.current !== slug) return;
    const panel = await getServiceIncidents(slug);
    if (gen !== requestGen.current || selectedSlugRef.current !== slug) return;
    setPanelIncidents(Array.isArray(panel?.incidents) ? panel.incidents : []);
    setPanelError('');
    setPanelLoading(false);
  }

  const chartError = board && !metricsReady ? 'Board metrics are unavailable from the API.' : '';

  return (
    <main className="page">
      <section className="frame">
        <header className="topbar">
          <span>[ System status</span>
          <span className="topbar-end">
            {guideStep === 0 ? (
              <button type="button" className="demo-launch" onClick={() => setGuideStep(1)}>
                [ Try this demo ]
              </button>
            ) : null}
            <span>Status.v1.0 ]</span>
          </span>
        </header>

        <p className="intro">A demo status page for a fictional API platform. Click a service to see its incidents, or open a new one below to see the board react.</p>

        <div className="hero">
          <h1 className="pixel">
            <span>{headline.line1}</span>
            <span>{headline.line2}</span>
          </h1>
          <ul className="stats">
            <li>[ Uptime: {board && metricsReady ? uptime : '…'} ]</li>
            <li>[ Services: {serviceCount == null ? '…' : serviceCount} ]</li>
            <li>[ Incidents: {boardIncidentCount == null ? '…' : boardIncidentCount} ]</li>
            <li>[ Open incidents: {boardOpenCount == null ? '…' : boardOpenCount} ]</li>
          </ul>
          <p className="sub">
            {headline.sub1}
            <br />
            {headline.sub2}
          </p>
        </div>

        {boardError && board ? <p className="banner">{boardError}</p> : null}

        {board ? (
          <>
            <div className="rule">
              <span className="line stub" />
              <h2>Live services</h2>
              <span className="line" />
              {services.length > 0 ? (
                <span className={`badge state-${overall}`}>
                  <span className="dot" />
                  {STATUS_LABEL[overall]}
                </span>
              ) : null}
            </div>

            {services.length === 0 ? (
              <p className="sub">No services reported.</p>
            ) : (
              <div className="services" data-guide="services">
                {services.map((service) => {
                  const level = levelFor(service);
                  return (
                    <button
                      key={service._id}
                      type="button"
                      className={service.slug === selectedSlug ? 'row is-selected' : 'row'}
                      aria-pressed={service.slug === selectedSlug}
                      onClick={() => selectService(service)}
                    >
                      <span className="row-name">[ {service.name} ]</span>
                      <span className="row-desc">{service.description || service.slug}</span>
                      <span className={`row-state state-${level}`}>
                        <span className="dot" />
                        {STATUS_LABEL[level]}
                      </span>
                      <span className="row-count">[ {countFor(service)} ]</span>
                    </button>
                  );
                })}
              </div>
            )}

            {selected ? (
              <IncidentPanel
                key={selected.slug}
                service={selected}
                services={services}
                incidents={panelIncidents}
                loading={panelLoading}
                error={panelError}
                onCreate={async (payload) => {
                  await createIncident(payload);
                  try {
                    await refreshAfterWrite(selected.slug);
                  } catch (error) {
                    setPanelError(error.message);
                  }
                }}
                onResolve={async (id) => {
                  await resolveIncident(id);
                  try {
                    await refreshAfterWrite(selected.slug);
                  } catch (error) {
                    setPanelError(error.message);
                  }
                }}
                onAddNote={async (id, note) => {
                  await addIncidentNote(id, note);
                  const panel = await getServiceIncidents(selected.slug);
                  setPanelIncidents(
                    Array.isArray(panel?.incidents) ? panel.incidents : [],
                  );
                }}
              />
            ) : null}

            <DayStrip
              days={days}
              uptime={uptime}
              loading={boardLoading || !metricsReady}
              error={chartError}
            />
          </>
        ) : null}

        {boardError && !board ? (
          <button className="button retry" type="button" onClick={loadBoard}>
            Retry
          </button>
        ) : null}
      </section>
      <GuideOverlay step={guideStep} onDismiss={() => setGuideStep(0)} />
    </main>
  );
}

function describeBoard({
  loading,
  error,
  hasBoard,
  serviceCount,
  overall,
  openCount,
  incidentTotal,
  failed,
  pending,
}) {
  if (loading && !hasBoard) {
    return {
      line1: 'System',
      line2: 'Status',
      sub1: 'Loading system status…',
      sub2: 'Fetching the board from the API.',
    };
  }
  if (error && !hasBoard) {
    return {
      line1: 'Api is',
      line2: 'Down',
      sub1: error,
      sub2: 'The page stays up. Hit Retry when the API is reachable again.',
    };
  }
  if (hasBoard && serviceCount === 0) {
    return {
      line1: 'No',
      line2: 'Services',
      sub1: 'The board did not return any services.',
      sub2: 'There is nothing to monitor yet.',
    };
  }
  if (pending) {
    return {
      line1: 'System',
      line2: 'Status',
      sub1: 'Loading service history…',
      sub2: 'Incident counts and the day strip use the full history.',
    };
  }
  if (overall === 'critical') {
    return {
      line1: 'Major',
      line2: 'Outage',
      sub1: `${openCount} open incident${openCount === 1 ? '' : 's'}.`,
      sub2: failed
        ? 'At least one service has a critical open incident. Some histories failed to load.'
        : 'At least one service has a critical open incident.',
    };
  }
  if (overall === 'warning') {
    return {
      line1: 'Degraded',
      line2: 'Performance',
      sub1: `${openCount} open incident${openCount === 1 ? '' : 's'}.`,
      sub2: failed
        ? 'Some services need attention. Some histories failed to load.'
        : 'Some services need attention.',
    };
  }
  if (failed || overall === 'unknown') {
    return {
      line1: 'Status',
      line2: 'Unknown',
      sub1: 'Some service histories could not be loaded.',
      sub2: 'Counts and the day strip are incomplete.',
    };
  }
  return {
    line1: 'All systems',
    line2: 'Operational',
    sub1: incidentTotal > 0 ? 'No open incidents.' : 'No incidents reported.',
    sub2: 'All services are functioning normally.',
  };
}
