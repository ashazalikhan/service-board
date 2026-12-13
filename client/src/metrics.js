export const COLORS = {
  operational: '#00E69A',
  low: '#F5D642',
  medium: '#FFB52E',
  high: '#F04432',
  critical: '#F04432',
};

const SEVERITY_RANK = { low: 1, medium: 2, high: 3, critical: 4 };

export function lighten(hex, amount = 0.48) {
  const value = parseInt(hex.slice(1), 16);
  const mix = (channel) => Math.round(channel + (255 - channel) * amount);
  const red = mix((value >> 16) & 255);
  const green = mix((value >> 8) & 255);
  const blue = mix(value & 255);
  return `rgb(${red}, ${green}, ${blue})`;
}

export function levelFromIncidents(incidents) {
  let worst = 0;
  for (const incident of incidents) {
    if (incident.status === 'resolved') continue;
    worst = Math.max(worst, SEVERITY_RANK[incident.severity] || 2);
  }
  if (worst >= 4) return 'critical';
  if (worst >= 1) return 'warning';
  return 'operational';
}

export function countOpen(incidents) {
  return incidents.filter((incident) => incident.status !== 'resolved').length;
}

export function formatUptime(percent) {
  return `${percent.toFixed(2)}%`;
}