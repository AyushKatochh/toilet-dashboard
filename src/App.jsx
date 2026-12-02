import { useEffect, useMemo, useState } from "react";

/* ---------- DATA LAYER ----------
   Right now this is a simulator so the dashboard looks alive.
   To connect your real hardware, replace `useUnits` with a hook that
   fetches from your backend (Firebase / Supabase / REST API fed by the ESP32):
     const res = await fetch("https://your-api/units"); setUnits(await res.json());
   Each unit needs: id, name, ward, tank, status, flushes, autoFlushes, saved, updated
   status: "ok" | "flushing" | "clogged" | "low-water" | "offline"
*/
const T0 = Date.now(); // evaluated once when the module loads, not during render
const SEED = [
  ["T-101", "Dharamshala HRTC Bus Stand", "Dharamshala", 78, "ok", 142, 31, 410],
  ["T-102", "McLeodganj Main Square", "McLeodganj", 64, "flushing", 188, 52, 530],
  ["T-103", "Kangra Fort Entrance", "Kangra", 9, "low-water", 121, 27, 340],
  ["T-104", "Chamunda Devi Temple", "Chamunda", 55, "clogged", 97, 19, 260],
  ["T-105", "Palampur Tea Garden Road", "Palampur", 91, "ok", 76, 14, 215],
  ["T-106", "HPCA Cricket Stadium", "Dharamshala", 42, "ok", 64, 11, 180],
  ["T-107", "Baijnath Shiva Temple", "Baijnath", 70, "ok", 133, 29, 385],
  ["T-108", "Jwalamukhi Temple Road", "Jwalamukhi", 0, "offline", 0, 0, 0],
].map(([id, name, ward, tank, status, flushes, autoFlushes, saved]) => ({
  id, name, ward, tank, status, flushes, autoFlushes, saved, updated: T0,
}));

const STATUS = {
  ok: { label: "Working", color: "var(--ok)" },
  flushing: { label: "Flushing", color: "var(--water)" },
  clogged: { label: "Clogged", color: "var(--bad)" },
  "low-water": { label: "Water low", color: "var(--warn)" },
  offline: { label: "No signal", color: "var(--mute)" },
};

const WEEK = [
  ["Mon", 820, 1400], ["Tue", 790, 1350], ["Wed", 860, 1480], ["Thu", 910, 1560],
  ["Fri", 1020, 1700], ["Sat", 1180, 1950], ["Sun", 1100, 1880],
];

const time = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const INITIAL_ALERTS = [
  { id: 1, unit: "T-104", type: "clogged", text: "Drain blocked: flow sensor reads standing water for 6 min", at: T0 - 9 * 60e3, state: "open" },
  { id: 2, unit: "T-103", type: "low-water", text: "Tank at 9%. Refill needed within 2 hours", at: T0 - 25 * 60e3, state: "dispatched" },
  { id: 3, unit: "T-108", type: "offline", text: "No data from controller for 40 min", at: T0 - 41 * 60e3, state: "open" },
];

function useUnits() {
  const [units, setUnits] = useState(SEED);
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);

  useEffect(() => {
    const raise = (u, type, text) =>
      setAlerts((a) => [{ id: Date.now() + Math.random(), unit: u.id, type, text, at: Date.now(), state: "open" }, ...a]);
    const tick = setInterval(() => {
      setUnits((list) =>
        list.map((u) => {
          if (u.status === "offline" || u.status === "clogged") return u;
          let n = { ...u, updated: Date.now() };
          if (u.status === "flushing") { n.status = "ok"; n.saved += 4; return n; } // stops once water runs clear
          if (Math.random() < 0.25) {
            n.status = "flushing"; n.flushes += 1; n.autoFlushes += Math.random() < 0.35 ? 1 : 0;
            n.tank = Math.max(0, u.tank - 1.5);
          }
          if (n.tank < 12 && u.status !== "low-water") { n.status = "low-water"; raise(n, "low-water", `Tank at ${Math.round(n.tank)}%. Refill needed`); }
          if (Math.random() < 0.012 && n.status !== "low-water") { n.status = "clogged"; raise(n, "clogged", "Drain blocked: water not clearing after flush"); }
          return n;
        })
      );
    }, 3000);
    return () => clearInterval(tick);
  }, []);

  const resolve = (alertId) => {
    const al = alerts.find((x) => x.id === alertId);
    setAlerts((a) => a.map((x) => (x.id === alertId ? { ...x, state: "resolved" } : x)));
    setUnits((l) => l.map((u) => (u.id === al.unit ? { ...u, status: "ok", tank: al.type === "low-water" ? 100 : u.tank } : u)));
  };
  const dispatch = (alertId) => setAlerts((a) => a.map((x) => (x.id === alertId ? { ...x, state: "dispatched" } : x)));
  return { units, alerts, resolve, dispatch };
}

function Gauge({ v }) {
  const c = v < 15 ? "var(--warn)" : "var(--water)";
  return (
    <div className="gauge" role="img" aria-label={`Water tank ${Math.round(v)} percent`}>
      <div className="gauge-fill" style={{ height: `${v}%`, background: c }} />
    </div>
  );
}

function WeekChart() {
  const max = 2000, h = 150, bw = 16;
  return (
    <svg viewBox="0 0 420 190" className="chart" role="img" aria-label="Water used versus conventional toilets, last 7 days">
      {[0, 500, 1000, 1500, 2000].map((g) => (
        <g key={g}>
          <line x1="36" x2="415" y1={h - (g / max) * h + 10} y2={h - (g / max) * h + 10} stroke="var(--line)" />
          <text x="30" y={h - (g / max) * h + 14} textAnchor="end" fontSize="10" fill="var(--mute)">{g}</text>
        </g>
      ))}
      {WEEK.map(([d, used, base], i) => {
        const x = 52 + i * 52;
        return (
          <g key={d}>
            <rect x={x} y={h - (base / max) * h + 10} width={bw} height={(base / max) * h} fill="var(--line-strong)" rx="2" />
            <rect x={x + bw + 3} y={h - (used / max) * h + 10} width={bw} height={(used / max) * h} fill="var(--water)" rx="2" />
            <text x={x + bw} y="180" textAnchor="middle" fontSize="11" fill="var(--mute)">{d}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function App() {
  const { units, alerts, resolve, dispatch } = useUnits();
  const [filter, setFilter] = useState("all");
  const [selId, setSelId] = useState("T-104");

  const stats = useMemo(() => {
    const faults = units.filter((u) => ["clogged", "low-water", "offline"].includes(u.status)).length;
    return {
      faults,
      online: units.filter((u) => u.status !== "offline").length,
      flushes: units.reduce((s, u) => s + u.flushes, 0),
      auto: units.reduce((s, u) => s + u.autoFlushes, 0),
      saved: units.reduce((s, u) => s + u.saved, 0),
    };
  }, [units]);

  const shown = units.filter((u) => filter === "all" || (filter === "fault" ? ["clogged", "low-water", "offline"].includes(u.status) : u.status === filter));
  const sel = units.find((u) => u.id === selId) || units[0];
  const lastUpdate = Math.max(...units.map((u) => u.updated));
  const open = alerts.filter((a) => a.state !== "resolved");

  return (
    <div className="app">
      <style>{css}</style>
      <header className="top">
        <div>
          <h1>Public toilet monitoring</h1>
          <p>Kangra District, Himachal Pradesh · live from {units.length} smart units</p>
        </div>
        <div className="live"><i /> Live · updated {time(lastUpdate)}</div>
      </header>

      <section className="kpis">
        <div className={`kpi ${stats.faults ? "kpi-alert" : ""}`}><b>{stats.faults}</b><span>units need attention</span></div>
        <div className="kpi"><b>{stats.online}/{units.length}</b><span>units online</span></div>
        <div className="kpi"><b>{stats.flushes}</b><span>flushes today, {stats.auto} triggered automatically</span></div>
        <div className="kpi"><b>{stats.saved.toLocaleString()} L</b><span>water saved today by stopping flush once clear</span></div>
      </section>

      <main className="grid">
        <section className="panel units">
          <div className="panel-head">
            <h2>Toilet units</h2>
            <div className="chips">
              {[["all", "All"], ["fault", "Faults"], ["clogged", "Clogged"], ["low-water", "Water low"]].map(([k, l]) => (
                <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Unit</th><th>Location</th><th>Status</th><th>Tank</th><th>Flushes</th></tr></thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className={u.id === sel.id ? "sel" : ""} onClick={() => setSelId(u.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setSelId(u.id)}>
                    <td className="id">{u.id}</td>
                    <td>{u.name}<small>{u.ward}</small></td>
                    <td><span className="pill" style={{ "--c": STATUS[u.status].color }}>{STATUS[u.status].label}</span></td>
                    <td>{u.status === "offline" ? "–" : `${Math.round(u.tank)}%`}</td>
                    <td>{u.flushes}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan="5" className="empty">No units match this filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="panel alerts">
          <div className="panel-head"><h2>Alerts to act on</h2><span className="count">{open.length} open</span></div>
          <ul>
            {alerts.slice(0, 8).map((a) => (
              <li key={a.id} className={a.state === "resolved" ? "done" : ""}>
                <div className="a-top">
                  <span className="pill" style={{ "--c": STATUS[a.type].color }}>{STATUS[a.type].label}</span>
                  <strong>{a.unit}</strong><time>{time(a.at)}</time>
                </div>
                <p>{a.text}</p>
                {a.state === "open" && <div className="acts"><button className="btn" onClick={() => dispatch(a.id)}>Send crew</button></div>}
                {a.state === "dispatched" && <div className="acts"><em>Crew on the way</em><button className="btn ghost" onClick={() => resolve(a.id)}>Mark fixed</button></div>}
                {a.state === "resolved" && <em>Fixed</em>}
              </li>
            ))}
            {!alerts.length && <li className="empty">No alerts. All units are running normally.</li>}
          </ul>
        </aside>

        <section className="panel detail">
          <div className="panel-head"><h2>{sel.name}</h2><span className="pill" style={{ "--c": STATUS[sel.status].color }}>{STATUS[sel.status].label}</span></div>
          <div className="detail-body">
            <Gauge v={sel.tank} />
            <dl>
              <div><dt>Water tank</dt><dd>{Math.round(sel.tank)}%</dd></div>
              <div><dt>Flushes today</dt><dd>{sel.flushes}</dd></div>
              <div><dt>Auto-flushed (user forgot)</dt><dd>{sel.autoFlushes}</dd></div>
              <div><dt>Water saved</dt><dd>{sel.saved} L</dd></div>
              <div><dt>Last signal</dt><dd>{time(sel.updated)}</dd></div>
              <div><dt>Unit ID · Area</dt><dd>{sel.id} · {sel.ward}</dd></div>
            </dl>
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-head"><h2>Water used, last 7 days (litres)</h2>
            <span className="legend"><i style={{ background: "var(--line-strong)" }} />Ordinary flush <i style={{ background: "var(--water)" }} />Smart unit</span>
          </div>
          <WeekChart />
        </section>
      </main>
    </div>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap');
:root{--ink:#10282f;--bg:#edf2f3;--card:#fff;--line:#dbe4e6;--line-strong:#b9c8cc;--mute:#5d737a;--water:#1a7f9e;--ok:#2b8a57;--warn:#c98a00;--bad:#c4332c;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--ink:#e6f0f2;--bg:#0b1a1f;--card:#12262d;--line:#21404a;--line-strong:#35606d;--mute:#8fa8af;--water:#4fb6d4;--ok:#4cc083;--warn:#e8b23a;--bad:#ef6a62;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg)}
.app{font-family:'Public Sans',system-ui,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;padding:24px clamp(14px,3vw,36px) 40px}
h1{font-size:26px;margin:0;font-weight:700;letter-spacing:-.01em}h2{font-size:16px;margin:0;font-weight:600}
.top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:20px}
.top p{margin:4px 0 0;color:var(--mute);font-size:14px}
.live{font-size:13px;color:var(--mute);display:flex;align-items:center;gap:8px}
.live i{width:8px;height:8px;border-radius:50%;background:var(--ok);animation:pulse 2s infinite}
@keyframes pulse{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){.live i{animation:none}}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:16px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:16px 18px;display:flex;flex-direction:column;gap:4px}
.kpi b{font-size:30px;font-weight:700;letter-spacing:-.02em}.kpi span{font-size:13px;color:var(--mute)}
.kpi-alert{border-left:5px solid var(--bad)}.kpi-alert b{color:var(--bad)}
.grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(300px,1fr);gap:16px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:16px 18px;min-width:0}
.panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chips button{font:inherit;font-size:13px;border:1px solid var(--line-strong);background:transparent;color:var(--ink);padding:5px 11px;border-radius:99px;cursor:pointer}
.chips button.on{background:var(--ink);color:var(--card);border-color:var(--ink)}
button:focus-visible,tr:focus-visible{outline:2px solid var(--water);outline-offset:2px}
.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;font-weight:500;color:var(--mute);font-size:12.5px;padding:8px 10px;border-bottom:1px solid var(--line)}
td{padding:11px 10px;border-bottom:1px solid var(--line);vertical-align:middle}
td small{display:block;color:var(--mute);font-size:12px}td.id{font-weight:600;white-space:nowrap}
tbody tr{cursor:pointer}tbody tr:hover,tr.sel{background:color-mix(in srgb,var(--water) 9%,transparent)}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:var(--c);white-space:nowrap}
.pill:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
.alerts{grid-row:span 2}.alerts ul{list-style:none;margin:0;padding:0}
.alerts li{padding:12px 0;border-bottom:1px solid var(--line)}.alerts li:last-child{border:0}.alerts li.done{opacity:.55}
.a-top{display:flex;align-items:center;gap:8px;font-size:13px}.a-top time{margin-left:auto;color:var(--mute)}
.alerts p{margin:6px 0 8px;font-size:14px;line-height:1.45}.alerts em{font-size:13px;color:var(--mute)}
.acts{display:flex;gap:10px;align-items:center}
.btn{font:inherit;font-size:13px;font-weight:600;background:var(--water);color:#fff;border:0;border-radius:4px;padding:6px 12px;cursor:pointer}
.btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line-strong)}
.count{font-size:13px;color:var(--bad);font-weight:600}.empty{color:var(--mute);text-align:center;padding:18px}
.detail-body{display:flex;gap:22px;align-items:stretch}
.gauge{width:46px;min-height:150px;border:2px solid var(--line-strong);border-radius:6px 6px 12px 12px;display:flex;align-items:flex-end;overflow:hidden;flex:none}
.gauge-fill{width:100%;transition:height .6s}
dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px 20px;flex:1}
dt{font-size:12.5px;color:var(--mute)}dd{margin:2px 0 0;font-size:18px;font-weight:600}
.chart-panel{grid-column:1/-1}.chart{width:100%;max-width:640px;height:auto;display:block}
.legend{font-size:13px;color:var(--mute);display:flex;align-items:center;gap:6px}.legend i{width:10px;height:10px;border-radius:2px;margin-left:8px}
@media (max-width:860px){.grid{grid-template-columns:1fr}.alerts{grid-row:auto}}
`;