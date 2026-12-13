import React from 'react';
import { lighten } from '../metrics';

export default function DayStrip({ days, uptime, loading, error }) {
  return (
    <section>
      <div className="rule">
        <span className="line stub" />
        <h2>System metrics</h2>
        <span className="line" />
        <div className="decos" aria-hidden="true">
          <span className="deco">
            [ 1 day <span className="caret" /> ]
          </span>
          <span className="deco">
            Type: Load <span className="caret" />
          </span>
        </div>
      </div>

      {error ? <p className="chart-error">{error}</p> : null}

      {loading ? (
        <div className="plot-message">Loading the 30-day strip…</div>
      ) : (
        <div
          className="plot"
          role="img"
          aria-label={`Incidents for each of the last 30 days. Uptime ${uptime}.`}
        >
          {days.map((day) => (
            <div className="bar-col" key={day.key} title={day.label}>
              <div
                className="bar"
                style={{
                  height: `${day.ratio * 100}%`,
                  background: `linear-gradient(to bottom, ${lighten(day.color)}, ${day.color})`,
                }}
              />
            </div>
          ))}
        </div>
      )}

      <div className="axis-row">
        <div className="axis" aria-hidden={loading ? 'true' : 'false'}>
          {(loading ? Array.from({ length: 30 }, (_, index) => index) : days).map((day) => (
            <span key={loading ? day : day.key}>{loading ? '' : day.num}</span>
          ))}
        </div>
        <div className="uptime">[ {loading ? '…' : uptime} ]</div>
      </div>
    </section>
  );
}
