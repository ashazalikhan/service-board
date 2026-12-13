const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDailyMetrics } = require('../src/domain/dailyMetrics');

const now = new Date(2026, 11, 13, 15, 0, 0, 0);

test('a day with no incidents is green with stub height', () => {
  const { days, uptimePercent: uptime } = buildDailyMetrics([], now);
  assert.equal(days.length, 30);
  assert.ok(days.every((day) => day.state === 'operational' && day.color === '#00E69A'));
  assert.equal(uptime, 100);
});

test('a day whose incidents are all resolved is green', () => {
  const { days } = buildDailyMetrics(
    [
      {
        severity: 'high',
        status: 'resolved',
        createdAt: new Date(2026, 11, 13, 9, 0, 0, 0),
        resolvedAt: new Date(2026, 11, 13, 10, 0, 0, 0),
      },
    ],
    now,
  );
  const today = days[days.length - 1];
  assert.equal(today.count, 1);
  assert.equal(today.state, 'operational');
  assert.equal(today.color, '#00E69A');
});

test('open high or critical incidents render the day red', () => {
  const { days } = buildDailyMetrics(
    [
      {
        severity: 'high',
        status: 'investigating',
        createdAt: new Date(2026, 11, 13, 9, 0, 0, 0),
        resolvedAt: null,
      },
    ],
    now,
  );
  const today = days[days.length - 1];
  assert.equal(today.state, 'critical');
  assert.equal(today.color, '#F04432');
});

test('open low or medium incidents render the day amber', () => {
  const { days } = buildDailyMetrics(
    [
      {
        severity: 'medium',
        status: 'monitoring',
        createdAt: new Date(2026, 11, 13, 9, 0, 0, 0),
        resolvedAt: null,
      },
    ],
    now,
  );
  const today = days[days.length - 1];
  assert.equal(today.state, 'warning');
  assert.equal(today.color, '#FFB52E');
});

test('uptime uses a fixed window through end of today', () => {
  const incidents = [
    {
      severity: 'low',
      status: 'investigating',
      createdAt: new Date(2026, 11, 13, 8, 0, 0, 0),
      resolvedAt: null,
    },
  ];

  const first = buildDailyMetrics(incidents, now).uptimePercent;
  const later = buildDailyMetrics(incidents, new Date(2026, 11, 13, 20, 0, 0, 0)).uptimePercent;
  assert.equal(first, later);
});