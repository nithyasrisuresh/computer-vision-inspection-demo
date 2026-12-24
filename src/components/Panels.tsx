import { useMemo } from 'react';
import { historyStats } from '../lib/history';
import { runLightingTest } from '../lib/lighting';
import type { InspectionRecord, SampleScene } from '../lib/types';

export function LightingPanel({ scene }: { scene: SampleScene }) {
  const results = useMemo(() => runLightingTest(scene), [scene]);
  const width = 640;
  const height = 180;
  const pad = 36;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (results.length - 1);
  const y = (purity: number) => height - pad - purity * (height - pad * 2);
  const points = results.map((r, i) => `${x(i)},${y(r.detectedPurity)}`).join(' ');
  const trueY = y(results[0]?.truePurity ?? 0);

  return (
    <section className="panel" aria-label="Lighting robustness test">
      <h2>Lighting robustness — {scene.name}</h2>
      <p className="muted">
        The same scene is re-analysed under simulated illuminant changes. Tray white-balance plus
        HSV+LAB fusion should keep detected purity close to the true purity (
        {((results[0]?.truePurity ?? 0) * 100).toFixed(1)}%).
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img"
        aria-label="Detected purity across lighting conditions">
        <line x1={pad} y1={trueY} x2={width - pad} y2={trueY} className="chart-truth" />
        <polyline points={points} className="chart-line" fill="none" />
        {results.map((r, i) => (
          <g key={r.condition.id}>
            <circle cx={x(i)} cy={y(r.detectedPurity)} r="4" className="chart-dot" />
            <text x={x(i)} y={height - 10} textAnchor="middle" className="chart-label">
              {r.condition.label.split('·')[1]?.trim() ?? r.condition.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Condition</th><th>Detected purity</th><th>True purity</th><th>Colour accuracy</th><th>Objects found</th></tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.condition.id}>
                <td>{r.condition.label}</td>
                <td>{(r.detectedPurity * 100).toFixed(1)}%</td>
                <td>{(r.truePurity * 100).toFixed(1)}%</td>
                <td>{(r.colourAccuracy * 100).toFixed(0)}%</td>
                <td>{r.objectsFound}/{r.groundTruthCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function HistoryPanel({
  records,
  onReset,
}: {
  records: InspectionRecord[];
  onReset: () => void;
}) {
  const stats = historyStats(records);
  return (
    <section className="panel" aria-label="Inspection history">
      <div className="panel-head">
        <h2>Inspection history</h2>
        <button type="button" className="btn secondary" onClick={onReset}>Reset demo data</button>
      </div>
      <div className="kpis">
        <div className="kpi"><span>Total inspections</span><strong>{stats.total}</strong></div>
        <div className="kpi"><span>Pass rate</span><strong>{(stats.passRate * 100).toFixed(0)}%</strong></div>
        <div className="kpi"><span>Average purity</span><strong>{(stats.averagePurity * 100).toFixed(1)}%</strong></div>
        <div className="kpi"><span>Avg processing</span><strong>{stats.averageProcessingMs.toFixed(0)} ms</strong></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Time</th><th>Source</th><th>Objects</th><th>Purity</th><th>Gate</th><th>Verdict</th><th>Processing</th></tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.timestamp).toLocaleString()}</td>
                <td>{r.source}{r.demoSeed ? ' · DEMO SEED' : ''}</td>
                <td>{r.objectCount}</td>
                <td>{(r.purity * 100).toFixed(1)}%</td>
                <td>{(r.passGate * 100).toFixed(0)}%</td>
                <td><span className={r.verdict === 'PASS' ? 'badge pass' : 'badge fail'}>{r.verdict}</span></td>
                <td>{r.processingMs.toFixed(0)} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
