const DAY_MS = 24 * 60 * 60 * 1000;

const SEVERE = new Set(['high', 'critical']);

function startOfLocalDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseInstant(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function incidentOpenAt(incident, instant) {
  const created = parseInstant(incident.createdAt);
  if (created == null || created > instant) return false;
  const resolved = parseInstant(incident.resolvedAt);
  if (resolved != null) return resolved > instant;
  return incident.status !== 'resolved';
}

function overlapsDay(incident, dayStart, dayEnd) {
  const created = parseInstant(incident.createdAt);
  if (created == null || created >= dayEnd) return false;
  const resolved = parseInstant(incident.resolvedAt);
  if (resolved != null && resolved <= dayStart) return false;
  return true;
}

function dayState(incidents, dayStart, dayEnd, now) {
  let count = 0;
  let state = 'operational';
  const isToday = now >= dayStart && now < dayEnd;
  const asOf = isToday ? now : dayEnd - 1;

  for (const incident of incidents) {
    if (!overlapsDay(incident, dayStart, dayEnd)) continue;
    count += 1;

    if (!incidentOpenAt(incident, asOf)) continue;
    if (SEVERE.has(incident.severity)) {
      state = 'critical';
    } else if (state !== 'critical') {
      state = 'warning';
    }
  }

  return { count, state };
}

function stateToColor(state) {
  if (state === 'critical') return '#F04432';
  if (state === 'warning') return '#FFB52E';
  return '#00E69A';
}

function buildDays(incidents, now = new Date()) {
  const nowMs = now.getTime();
  const todayStart = startOfLocalDay(now).getTime();
  const days = [];

  for (let offset = 29; offset >= 0; offset -= 1) {
    const dayStart = todayStart - offset * DAY_MS;
    const dayEnd = dayStart + DAY_MS;
    const { count, state } = dayState(incidents, dayStart, dayEnd, nowMs);
    const date = new Date(dayStart);
    days.push({
      date: date.toISOString().slice(0, 10),
      day: date.getDate(),
      count,
      state,
      color: stateToColor(state),
    });
  }

  return days;
}

function uptimePercent(incidents, now = new Date()) {
  const nowMs = now.getTime();
  const todayStart = startOfLocalDay(now).getTime();
  const windowStart = todayStart - 29 * DAY_MS;
  const windowEnd = todayStart + DAY_MS;
  const windowMs = windowEnd - windowStart;

  const intervals = [];
  for (const incident of incidents) {
    const created = parseInstant(incident.createdAt);
    if (created == null) continue;

    let end = parseInstant(incident.resolvedAt);
    if (end == null) {
      end = incident.status === 'resolved' ? created : windowEnd;
    }
    if (end < created) end = created;

    const from = Math.max(created, windowStart);
    const to = Math.min(end, windowEnd);
    if (to > from) intervals.push([from, to]);
  }

  intervals.sort((a, b) => a[0] - b[0]);
  let down = 0;
  let cursorStart = null;
  let cursorEnd = null;

  for (const [from, to] of intervals) {
    if (cursorStart == null) {
      cursorStart = from;
      cursorEnd = to;
      continue;
    }
    if (from <= cursorEnd) {
      cursorEnd = Math.max(cursorEnd, to);
    } else {
      down += cursorEnd - cursorStart;
      cursorStart = from;
      cursorEnd = to;
    }
  }

  if (cursorStart != null) down += cursorEnd - cursorStart;
  const percent = (1 - down / windowMs) * 100;
  return Math.max(0, Math.min(100, percent));
}

function buildDailyMetrics(incidents, now = new Date()) {
  const days = buildDays(incidents, now);
  const max = days.reduce((peak, day) => Math.max(peak, day.count), 0);
  const floor = 0.14;
  const ratioDays = days.map((day) => ({
    ...day,
    ratio: max === 0 ? floor : floor + (day.count / max) * (1 - floor),
  }));

  return {
    days: ratioDays,
    uptimePercent: uptimePercent(incidents, now),
  };
}

module.exports = {
  buildDailyMetrics,
  buildDays,
  uptimePercent,
};