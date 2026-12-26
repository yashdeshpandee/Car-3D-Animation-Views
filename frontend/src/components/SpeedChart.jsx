import { useEffect, useRef, useState } from 'react';
import { num, speedAt } from '../lib/format.js';

const T_MAX = 20;
const V_MAX = 400;
const M = { l: 44, r: 92, t: 14, b: 30 };

/** Speed over time. The chosen car is blue, the others stay grey for reference. */
export function SpeedChart({ series, activeId, clock }) {
  const box = useRef();
  const marker = useRef();
  const [w, setW] = useState(640);
  const [hover, setHover] = useState(null);
  const h = w < 520 ? 240 : 290;
  const x = (t) => M.l + (t / T_MAX) * (w - M.l - M.r);
  const y = (v) => h - M.b - (v / V_MAX) * (h - M.t - M.b);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const active = series.find((s) => s.id === activeId);
  // Moved directly each frame during a launch, without re-rendering the chart
  useEffect(() => {
    clock.current = (t) => {
      if (!marker.current || !active) return;
      marker.current.style.display = t == null ? 'none' : '';
      if (t != null) marker.current.setAttribute('transform', `translate(${x(Math.min(t, T_MAX))} ${y(speedAt(active.curve, t))})`);
    };
  });

  // Keep end labels at least 15px apart
  const ends = series.map((s) => ({ id: s.id, name: s.name, y: y(s.curve.at(-1)[1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 16);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left - M.l) / (w - M.l - M.r)) * T_MAX;
    setHover(Math.min(T_MAX, Math.max(0, Math.round(t * 4) / 4)));
  };
  return (
    <div className="chart" ref={box}>
      <svg width={w} height={h} role="img" aria-label="Line chart of speed in km/h over the first 20 seconds from a standing start. The table below holds the same data." onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
        {[0, 100, 200, 300, 400].map((v) => (
          <g key={v}>
            <line x1={M.l} x2={w - M.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={M.l - 8} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {[0, 5, 10, 15, 20].map((t) => <text key={t} x={x(t)} y={h - 8} textAnchor="middle">{t}{t === 20 ? ' s' : ''}</text>)}
        {[...series].sort((a) => (a.id === activeId ? 1 : -1)).map((s) => (
          <path key={s.id} d={s.curve.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('')} className={s.id === activeId ? 'line active' : 'line'} />
        ))}
        {ends.map((e) => <text key={e.id} x={w - M.r + 10} y={e.y + 4} className={e.id === activeId ? 'label active' : 'label'}>{e.name}</text>)}
        {hover != null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={h - M.b} className="cross" />
            {series.map((s) => <circle key={s.id} cx={x(hover)} cy={y(speedAt(s.curve, hover))} r="4" className={s.id === activeId ? 'dot active' : 'dot'} />)}
          </g>
        )}
        <g ref={marker} style={{ display: 'none' }} pointerEvents="none"><circle r="6" className="dot active" /></g>
      </svg>
      {hover != null && (
        <div className="tip" style={{ left: Math.min(x(hover) + 12, w - 176) }}>
          <b>{num(hover, 2)} s</b>
          {series.map((s) => <span key={s.id} className={s.id === activeId ? 'active' : ''}>{s.name}<em>{num(speedAt(s.curve, hover))} km/h</em></span>)}
        </div>
      )}
      <details>
        <summary>Show as table</summary>
        <table>
          <thead><tr><th scope="col">Time</th>{series.map((s) => <th scope="col" key={s.id}>{s.name}</th>)}</tr></thead>
          <tbody>
            {[1, 2, 3, 4, 5, 7.5, 10, 15, 20].map((t) => (
              <tr key={t}><th scope="row">{t} s</th>{series.map((s) => <td key={s.id}>{num(speedAt(s.curve, t))} km/h</td>)}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
