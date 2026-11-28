import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, BarChart, Bar } from "recharts";
import { localDayKey, startOfWeek } from "./habitUtils.js";

const fmtNum = (n) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const shortDate = (key) => { const [, m, d] = key.split("-"); return `${d}/${m}`; };

// Numeric habit-log values over time, with an optional target line.
// points: [{ date: "YYYY-MM-DD", value: number }] (any order). Reused by project metric charts.
export function ValueChart({ points, target, unit, color = "#5b4ef8", height = 180, startValue }) {
  const data = [...points].sort((a, b) => (a.date < b.date ? -1 : 1)).map(p => ({ ...p, label: shortDate(p.date) }));
  if (!data.length) return null;
  const nums = data.map(d => d.value).concat(target != null && target !== "" ? [Number(target)] : []).concat(startValue != null ? [Number(startValue)] : []);
  const min = Math.min(...nums), max = Math.max(...nums);
  const pad = (max - min) * 0.1 || 1;
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} />
          <YAxis domain={[Math.floor((min - pad) * 10) / 10, Math.ceil((max + pad) * 10) / 10]} tick={{ fontSize: 10 }} width={44} />
          <Tooltip formatter={(v) => [`${fmtNum(v)}${unit ? " " + unit : ""}`, "Valeur"]} labelFormatter={(l, p) => p?.[0]?.payload?.date || l} />
          {target != null && target !== "" && !isNaN(Number(target)) && (
            <ReferenceLine y={Number(target)} stroke="#2E9E4F" strokeDasharray="5 4" label={{ value: `Objectif ${fmtNum(Number(target))}${unit ? " " + unit : ""}`, position: "insideTopRight", fontSize: 10, fill: "#2E9E4F" }} />
          )}
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

// Latest log values of a habit as chart points (one point per day: last log of that day)
export const habitValuePoints = (habitId, logs) => {
  const byDay = new Map();
  [...logs]
    .filter(l => l.habit_id === habitId && l.value !== null && l.value !== undefined && l.value !== "" && !isNaN(Number(l.value)))
    .sort((a, b) => new Date(a.logged_at) - new Date(b.logged_at))
    .forEach(l => byDay.set(localDayKey(new Date(l.logged_at)), Number(l.value)));
  return [...byDay.entries()].map(([date, value]) => ({ date, value }));
};

// Minutes per week for the last `weeks` weeks (Mon-Sun), oldest first
export const weeklyMinutes = (habitId, logs, weeks = 8, now = new Date()) => {
  const thisWeek = startOfWeek(now);
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek); start.setDate(start.getDate() - 7 * i);
    buckets.push({ start, key: localDayKey(start), minutes: 0 });
  }
  for (const l of logs) {
    if (l.habit_id !== habitId || !l.time_spent_minutes) continue;
    const ws = localDayKey(startOfWeek(new Date(l.logged_at)));
    const b = buckets.find(x => x.key === ws);
    if (b) b.minutes += Number(l.time_spent_minutes) || 0;
  }
  return buckets;
};

// Panel shown on a habit card: value chart vs target + weekly minutes
export function HabitInsights({ habit, logs, color = "#5b4ef8" }) {
  const points = habitValuePoints(habit.id, logs);
  const weeks = weeklyMinutes(habit.id, logs);
  const hasMinutes = weeks.some(w => w.minutes > 0);
  if (!points.length && !hasMinutes) return null;
  const unit = habit.unit || "";
  const last = points[points.length - 1];
  const target = habit.target_value;
  const cur = weeks[weeks.length - 1].minutes, prev = weeks.length > 1 ? weeks[weeks.length - 2].minutes : 0;
  return (
    <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #f0f0f0" }}>
      {points.length > 0 && (
        <div style={{ marginBottom: hasMinutes ? 12 : 0 }}>
          <div style={{ fontSize: 12, color: "#666", marginBottom: 4 }}>
            📈 Valeur : <b>{fmtNum(last.value)}{unit && " " + unit}</b> (le {shortDate(last.date)})
            {target != null && target !== "" && <span> · objectif {fmtNum(Number(target))}{unit && " " + unit}</span>}
          </div>
          <ValueChart points={points} target={target} unit={unit} color={color} />
        </div>
      )}
      {hasMinutes && (
        <div>
          <div style={{ fontSize: 12, color: "#666", marginBottom: 4 }}>
            ⏱ Minutes cette semaine : <b>{cur} min</b> · semaine précédente : {prev} min
          </div>
          <div style={{ width: "100%", height: 90 }}>
            <ResponsiveContainer>
              <BarChart data={weeks.map(w => ({ label: shortDate(w.key), minutes: w.minutes }))} margin={{ top: 4, right: 12, bottom: 0, left: -8 }}>
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={44} allowDecimals={false} />
                <Tooltip formatter={(v) => [`${v} min`, "Semaine"]} />
                <Bar dataKey="minutes" fill={color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
