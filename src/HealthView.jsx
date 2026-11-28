// Read-only "Santé" view (/sante or ?view=health): weight, health habits, yoga/meditation progress,
// fitness tests and Santé satisfaction. Pure display: never writes to the database.
import { useRef, useLayoutEffect } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, BarChart, Bar } from "recharts";
import { computeHabitStreak, parseFrequency, formatFrequency, localDayKey, startOfDay, startOfWeek, streakLabel, completedDaysInWeek } from "./habitUtils.js";
import { habitValuePoints, weeklyMinutes, ValueChart } from "./HabitCharts.jsx";

export const HEALTH_WEIGHT_HABIT = "H1780388825411";
export const HEALTH_DEFAULT_TARGET = 78.8;
export const HEALTH_HABITS = [
  { id: "H1795858533937", minutes: false },
  { id: "H1795858533938", minutes: false },
  { id: "H1775682055186", minutes: false },
  { id: "H1779355612034", minutes: false },
  { id: "H1795858533939", minutes: true, kind: "yoga" },
  { id: "H1795858533940", minutes: false, kind: "meditation" },
  { id: "H1795858533941", minutes: true, kind: "walk" },
];
export const HEALTH_PROJECTS = ["P1776687296429", "P1794433342221", "P1795858535971"];
const YOGA_HABIT = "H1795858533939", MEDITATION_HABIT = "H1795858533940";
const FITNESS_PROJECT = "P1795858535971";

const GREEN = "#2EB398", RED = "#E85555", AMBER = "#E8A838", PURPLE = "#5b4ef8";
const card = { background: "#fafafa", border: "1px solid #eee", borderRadius: 12, padding: "16px 16px 12px", marginBottom: 16 };
const title = { fontSize: 14, fontWeight: 700, color: "#333", marginBottom: 4 };
const sub = { fontSize: 12, color: "#888", marginBottom: 12 };
const fmtNum = (n) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const shortDate = (key) => { const [, m, d] = key.split("-"); return `${d}/${m}`; };
const parseDay = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const isNum = (v) => v !== null && v !== undefined && v !== "" && !isNaN(Number(v));

// Robust kg parser for habit-log notes: "87.0 kg", "86,4", "86.4kg", "Poids: 86,4 kg ce matin", "86 kg 400"...
// Prefers a number followed by a kg unit; otherwise the first plausible body weight (30-300).
export const parseWeightFromNote = (note) => {
  if (note === null || note === undefined) return null;
  const text = String(note).replace(/\u00a0/g, " ");
  const toNum = (s) => parseFloat(s.replace(",", "."));
  const plausible = (n) => !isNaN(n) && n >= 30 && n <= 300;
  let m = text.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kgs?|kilos?|kilogrammes?)\b/i);
  if (m && plausible(toNum(m[1]))) return toNum(m[1]);
  const re = /(^|[^\d.,])(\d{2,3}(?:[.,]\d{1,2})?)(?!\d)/g;
  while ((m = re.exec(text))) { if (plausible(toNum(m[2]))) return toNum(m[2]); }
  return null;
};

// Weight points for a habit: logs.value if present, else kg parsed from the note. One point per day (latest log).
export const weightPoints = (habitId, logs) => {
  const byDay = new Map();
  [...logs].filter(l => l.habit_id === habitId).sort((a, b) => new Date(a.logged_at) - new Date(b.logged_at)).forEach(l => {
    const v = isNum(l.value) ? Number(l.value) : parseWeightFromNote(l.note);
    if (v !== null) byDay.set(localDayKey(new Date(l.logged_at)), v);
  });
  return [...byDay.entries()].map(([date, value]) => ({ date, value }));
};

const dayStatus = (habitId, logs) => {
  const done = new Set(), missed = new Set();
  for (const l of logs) {
    if (l.habit_id !== habitId) continue;
    const k = localDayKey(new Date(l.logged_at));
    if (l.completed) done.add(k); else missed.add(k);
  }
  missed.forEach(k => { if (done.has(k)) missed.delete(k); });
  return { done, missed };
};

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Completion rate since the habit started (within the last 8 weeks window)
const completionRate = (habit, logs, now) => {
  const { done } = dayStatus(habit.id, logs);
  const windowStart = addDays(startOfWeek(now), -7 * 7);
  const first = [...done].sort()[0];
  const created = habit.created_at ? startOfDay(new Date(habit.created_at)) : windowStart;
  let from = created > windowStart ? created : windowStart;
  if (first && parseDay(first) < from) from = parseDay(first) < windowStart ? windowStart : parseDay(first);
  const today = startOfDay(now);
  if (from > today) from = today;
  const f = parseFrequency(habit.target_frequency);
  if (f.kind === "daily") {
    let total = 0, ok = 0;
    for (let d = from; d <= today; d = addDays(d, 1)) { total++; if (done.has(localDayKey(d))) ok++; }
    return { pct: total ? Math.round((ok / total) * 100) : 0, label: `${ok}/${total} jours` };
  }
  let total = 0, ok = 0;
  const thisWeek = startOfWeek(now);
  for (let w = startOfWeek(from); w <= thisWeek; w = addDays(w, 7)) {
    const n = completedDaysInWeek(done, w);
    const isCurrent = localDayKey(w) === localDayKey(thisWeek);
    if (isCurrent && n < f.perWeek) continue; // current week still in progress
    total++; if (n >= f.perWeek) ok++;
  }
  return { pct: total ? Math.round((ok / total) * 100) : 0, label: `${ok}/${total} semaines` };
};

const weekRangeLabel = (ws) => {
  const start = localDayKey(ws);
  const end = localDayKey(addDays(ws, 6));
  const [, sm, sd] = start.split("-");
  const [, em, ed] = end.split("-");
  return sm === em ? `${sd}–${ed}/${sm}` : `${sd}/${sm}–${ed}/${em}`;
};

function GridLegend({ color }) {
  const swatch = (style) => (
    <span style={{ width: 12, height: 12, borderRadius: 3, display: "inline-block", boxSizing: "border-box", flexShrink: 0, ...style }} />
  );
  const item = (mark, label) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>{mark}{label}</span>
  );
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", margin: "0 0 12px", fontSize: 10, color: "#888" }}>
      {item(swatch({ background: "#ececec" }), "Vide (passé)")}
      {item(swatch({ background: color || GREEN }), "Fait")}
      {item(swatch({ background: "#F6C9C9" }), "Manqué")}
      {item(swatch({ background: "transparent", border: "1px dashed #ccc" }), "À venir")}
      {item(swatch({ background: "#ececec", boxShadow: `0 0 0 2px ${PURPLE}` }), "Aujourd'hui")}
    </div>
  );
}

function CompletionGrid({ habit, logs, now, color }) {
  const scrollerRef = useRef(null);
  const userScrolledRef = useRef(false);
  const applyingRef = useRef(false);

  // If the grid overflows its card, show the current (rightmost) week.
  // Re-apply after data refetches only if the user hasn't scrolled the row.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || userScrolledRef.current) return;
    applyingRef.current = true;
    el.scrollLeft = el.scrollWidth;
    requestAnimationFrame(() => { applyingRef.current = false; });
  }, [habit.id, logs]);

  const onScroll = () => {
    if (applyingRef.current) return;
    userScrolledRef.current = true;
  };

  const { done, missed } = dayStatus(habit.id, logs);
  const thisWeek = startOfWeek(now);
  const today = localDayKey(now);
  const weeks = [];
  for (let i = 7; i >= 0; i--) weeks.push(addDays(thisWeek, -7 * i));
  const dayNames = ["L", "M", "M", "J", "V", "S", "D"];
  return (
    <div ref={scrollerRef} onScroll={onScroll} style={{ overflowX: "auto" }}>
    <div style={{ display: "flex", gap: 4, alignItems: "flex-start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginRight: 2 }}>
        <div style={{ height: 16 }} />
        {dayNames.map((n, i) => <div key={i} style={{ height: 14, lineHeight: "14px", fontSize: 9, color: "#bbb" }}>{n}</div>)}
      </div>
      {weeks.map(ws => (
        <div key={localDayKey(ws)} style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "center", minWidth: 48 }}>
          <div style={{ height: 16, fontSize: 8, color: "#888", textAlign: "center", lineHeight: "16px", whiteSpace: "nowrap" }}>{weekRangeLabel(ws)}</div>
          {[0, 1, 2, 3, 4, 5, 6].map(i => {
            const key = localDayKey(addDays(ws, i));
            const future = key > today;
            const isToday = key === today;
            const bg = done.has(key) ? color : missed.has(key) ? "#F6C9C9" : future ? "transparent" : "#ececec";
            const titleBits = [key, isToday ? "aujourd'hui" : "", done.has(key) ? "✓" : missed.has(key) ? "✗" : ""].filter(Boolean);
            return <div key={i} title={titleBits.join(" · ")} style={{
              width: 14, height: 14, borderRadius: 3, background: bg,
              border: future && !isToday ? "1px dashed #e5e5e5" : "none",
              boxShadow: isToday ? `0 0 0 2px ${PURPLE}` : "none",
              boxSizing: "border-box",
            }} />;
          })}
        </div>
      ))}
    </div>
    </div>
  );
}

function Empty({ children }) {
  return <div style={{ fontSize: 13, color: "#999", background: "#fff", border: "1px dashed #ddd", borderRadius: 8, padding: "14px 16px" }}>{children}</div>;
}

function ProgressBar({ pct, color = GREEN }) {
  const p = Math.max(0, Math.min(100, pct));
  return <div style={{ height: 6, background: "#eee", borderRadius: 3, overflow: "hidden" }}><div style={{ width: `${p}%`, height: "100%", background: color }} /></div>;
}

const SectionTitle = ({ n, children }) => (
  <div style={{ fontSize: 13, color: "#aaa", margin: "24px 0 10px", fontWeight: 600, letterSpacing: 0.3 }}>{n}. {children}</div>
);

export default function HealthView({ habits, habitLogs, projects, milestones, journal, dbCols, loaded, helpers, getProjectMetric, getTempEmoji }) {
  const { isMetricReached, metricProgress, isDecreasing } = helpers;
  const now = new Date();
  const today = localDayKey(now);

  if (!loaded) return <div style={{ padding: 24, color: "#999" }}>Chargement…</div>;

  // ── 1. Weight ──
  const weightHabit = habits.find(h => h.id === HEALTH_WEIGHT_HABIT);
  const weightProject = projects.find(p => p.id === "P1776687296429");
  const wPoints = weightPoints(HEALTH_WEIGHT_HABIT, habitLogs);
  const target = isNum(weightHabit?.target_value) ? Number(weightHabit.target_value) : HEALTH_DEFAULT_TARGET;
  const unit = weightHabit?.unit || "kg";
  const healthMilestones = HEALTH_PROJECTS.flatMap(pid => milestones.filter(m => m.project_id === pid));
  const weightMilestones = healthMilestones
    .filter(m => (m.unit || "").toLowerCase() === "kg" || /weight|poids/i.test(m.label || ""))
    .sort((a, b) => (a.target_date || "").localeCompare(b.target_date || ""));
  const mDir = (m) => m.direction || (Number(m.start_value) > Number(m.target_value) ? "decrease" : "increase");
  const startW = isNum(weightProject?.metric_start) ? Number(weightProject.metric_start) : (weightMilestones[0] && isNum(weightMilestones[0].start_value) ? Number(weightMilestones[0].start_value) : null);
  const last = wPoints[wPoints.length - 1];
  const minW = wPoints.length ? Math.min(...wPoints.map(p => p.value)) : null;
  const wDirection = weightProject?.metric_direction || "decrease";
  const wProgress = last && startW !== null ? metricProgress(startW, last.value, target, wDirection) : null;
  const chartVals = wPoints.map(p => p.value).concat([target], weightMilestones.map(m => Number(m.target_value)), startW !== null ? [startW] : []);
  const yMin = Math.floor(Math.min(...chartVals) - 1), yMax = Math.ceil(Math.max(...chartVals) + 1);
  const t0 = wPoints.length ? parseDay(wPoints[0].date).getTime() : startOfDay(now).getTime();
  const t1 = Math.max(wPoints.length ? parseDay(last.date).getTime() : 0, startOfDay(now).getTime());
  const DAY = 86400000;
  const wData = wPoints.map(p => ({ t: parseDay(p.date).getTime(), value: p.value, date: p.date }));

  // ── 2. Habits ──
  const healthHabits = HEALTH_HABITS.map(cfg => ({ cfg, habit: habits.find(h => h.id === cfg.id) })).filter(x => x.habit);

  // ── 3. Yoga / meditation vs milestones ──
  const countDays = (hid) => dayStatus(hid, habitLogs).done.size;
  const yogaCount = countDays(YOGA_HABIT), medCount = countDays(MEDITATION_HABIT);
  const liveCount = (m) => /yoga/i.test(m.label || "") ? yogaCount : /m[ée]ditation/i.test(m.label || "") ? medCount : null;
  const daysLeft = (d) => d ? Math.ceil((parseDay(d).getTime() - startOfDay(now).getTime()) / DAY) : null;
  const milestoneRow = (m) => {
    const live = liveCount(m);
    const isWeight = (m.unit || "").toLowerCase() === "kg";
    const cur = live !== null ? live : isWeight ? (last ? last.value : null) : (isNum(m.current_value) ? Number(m.current_value) : null);
    const dir = mDir(m);
    const reached = cur !== null && isMetricReached(cur, m.target_value, dir);
    const pct = cur === null ? 0 : metricProgress(m.start_value ?? 0, cur, m.target_value, dir);
    return { m, cur, reached: m.completed_date ? true : reached, pct, left: daysLeft(m.target_date), dir };
  };

  const healthProjects = HEALTH_PROJECTS.map(pid => projects.find(p => p.id === pid)).filter(Boolean);

  // ── 4. Fitness tests ──
  const fitnessProject = projects.find(p => p.id === FITNESS_PROJECT);
  const fitnessMilestones = milestones.filter(m => m.project_id === FITNESS_PROJECT).sort((a, b) => (a.target_date || "").localeCompare(b.target_date || ""));
  const fitnessMetric = fitnessProject ? getProjectMetric(fitnessProject) : null;
  const hasFitnessValues = fitnessMetric && (fitnessMetric.points.length > 0 || isNum(fitnessProject?.metric_final));

  // ── 5. Satisfaction ──
  const satByDay = new Map();
  journal.filter(j => j.dept === "sante" && j.type === "📝 Note" && isNum(j.temp) && j.date).forEach(j => {
    const a = satByDay.get(j.date) || []; a.push(Number(j.temp)); satByDay.set(j.date, a);
  });
  const satData = [...satByDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, label: shortDate(date), score: Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10 }));
  const allScores = [...satByDay.values()].flat();
  const satAvg = allScores.length ? allScores.reduce((x, y) => x + y, 0) / allScores.length : null;
  const since30 = localDayKey(addDays(startOfDay(now), -30));
  const recent = satData.filter(d => d.date >= since30);
  const recentAvg = recent.length ? recent.reduce((x, y) => x + y.score, 0) / recent.length : null;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontSize: 13, color: "#aaa", fontWeight: 600 }}>🩺 SANTÉ — SUIVI EN LECTURE SEULE</div>
        <button style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", cursor: "pointer", fontSize: 12 }}
          onClick={() => { const url = `${window.location.origin}/sante`; navigator.clipboard?.writeText(url); }}
          title="Copier le lien de cette vue">🔗 Copier le lien</button>
      </div>

      {/* 1. Weight */}
      <SectionTitle n={1}>POIDS</SectionTitle>
      <div style={card}>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 10 }}>
          <div><div style={{ fontSize: 28, fontWeight: 700, color: PURPLE, lineHeight: 1 }}>{last ? `${fmtNum(last.value)} ${unit}` : "—"}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>{last ? `dernière pesée (${shortDate(last.date)})` : "aucune pesée"}</div></div>
          <div><div style={{ fontSize: 28, fontWeight: 700, color: GREEN, lineHeight: 1 }}>{fmtNum(target)} {unit}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>objectif</div></div>
          {last && <div><div style={{ fontSize: 28, fontWeight: 700, color: "#444", lineHeight: 1 }}>{fmtNum(Math.abs(last.value - target))} {unit}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>{last.value > target ? "restants" : "sous l'objectif"}</div></div>}
          {wProgress !== null && <div><div style={{ fontSize: 28, fontWeight: 700, color: "#444", lineHeight: 1 }}>{Math.max(0, wProgress)}%</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>progression{startW !== null ? ` (départ ${fmtNum(startW)})` : ""}</div></div>}
        </div>
        {wData.length === 0 ? (
          <Empty>Aucune pesée enregistrée. Les poids sont lus dans le champ « valeur » de l'habitude « {weightHabit?.name?.trim() || "Weight"} », ou à défaut dans la note (ex. « 86,4 kg »).</Empty>
        ) : (
          <div style={{ width: "100%", height: 240 }}>
            <ResponsiveContainer>
              <LineChart data={wData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="t" type="number" scale="time" domain={[t0 - DAY, t1 + DAY]} tickFormatter={(t) => shortDate(localDayKey(new Date(t)))} tick={{ fontSize: 10 }} tickCount={6} />
                <YAxis domain={[yMin, yMax]} tick={{ fontSize: 10 }} width={40} allowDecimals />
                <Tooltip formatter={(v) => [`${fmtNum(v)} ${unit}`, "Poids"]} labelFormatter={(t) => localDayKey(new Date(t))} />
                {weightMilestones.map(m => (
                  <ReferenceLine key={m.id} y={Number(m.target_value)} stroke={AMBER} strokeDasharray="2 4" label={{ value: `${fmtNum(Number(m.target_value))}${m.target_date ? " · " + shortDate(m.target_date.slice(0, 10)) : ""}`, position: "insideBottomRight", fontSize: 9, fill: "#B0801F" }} />
                ))}
                <ReferenceLine y={target} stroke={GREEN} strokeWidth={2} strokeDasharray="6 4" label={{ value: `Objectif ${fmtNum(target)} ${unit}`, position: "insideTopRight", fontSize: 10, fill: GREEN }} />
                <Line type="monotone" dataKey="value" stroke={PURPLE} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {weightMilestones.length > 0 && (
          <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
            {weightMilestones.map(m => {
              const ok = m.completed_date || (minW !== null && isMetricReached(minW, m.target_value, mDir(m)));
              return <span key={m.id} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, background: ok ? "#e6f6f2" : "#fff", border: `1px solid ${ok ? GREEN : "#e5e5e5"}`, color: ok ? "#1c7d6a" : "#666" }}>
                {ok ? "✅" : "🎯"} {fmtNum(Number(m.target_value))} {m.unit || unit}{m.target_date ? ` · ${m.target_date.split("-").reverse().join("/")}` : ""}
              </span>;
            })}
          </div>
        )}
        {dbCols?.habitValues === false && <div style={{ fontSize: 11, color: "#aaa", marginTop: 8 }}>ℹ️ Le champ « valeur » n'est pas encore actif en base : le poids est lu dans les notes.</div>}
      </div>

      {/* 2. Habits */}
      <SectionTitle n={2}>HABITUDES (8 DERNIÈRES SEMAINES)</SectionTitle>
      <GridLegend color={GREEN} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
        {healthHabits.map(({ cfg, habit }) => {
          const st = computeHabitStreak(habit, habitLogs, now);
          const rate = completionRate(habit, habitLogs, now);
          const wm = cfg.minutes ? weeklyMinutes(habit.id, habitLogs, 8, now) : null;
          const hasMin = wm && wm.some(w => w.minutes > 0);
          return (
            <div key={habit.id} style={{ ...card, marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                <div style={{ ...title, marginBottom: 0 }}>{habit.name.trim()}</div>
                <div style={{ fontSize: 11, color: "#aaa", whiteSpace: "nowrap" }}>{formatFrequency(habit.target_frequency)}</div>
              </div>
              <div style={{ display: "flex", gap: 16, margin: "8px 0 10px", fontSize: 12, color: "#666", flexWrap: "wrap" }}>
                <span>🔥 Série : <b>{st.streak} {streakLabel(st.unit, st.streak)}</b></span>
                <span>✅ Réalisé : <b>{rate.pct}%</b> <span style={{ color: "#aaa" }}>({rate.label})</span></span>
              </div>
              <CompletionGrid habit={habit} logs={habitLogs} now={now} color={GREEN} />
              {cfg.minutes && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid #eee" }}>
                  {hasMin ? (
                    <>
                      <div style={{ fontSize: 12, color: "#666", marginBottom: 4 }}>⏱ Minutes par semaine — cette semaine : <b>{wm[wm.length - 1].minutes} min</b></div>
                      <div style={{ width: "100%", height: 90 }}>
                        <ResponsiveContainer>
                          <BarChart data={wm.map(w => ({ label: shortDate(w.key), minutes: w.minutes }))} margin={{ top: 4, right: 8, bottom: 0, left: -8 }}>
                            <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                            <YAxis tick={{ fontSize: 10 }} width={40} allowDecimals={false} />
                            <Tooltip formatter={(v) => [`${v} min`, "Semaine"]} />
                            <Bar dataKey="minutes" fill={GREEN} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </>
                  ) : <div style={{ fontSize: 12, color: "#aaa" }}>⏱ Pas encore de minutes enregistrées.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {healthHabits.length < HEALTH_HABITS.length && <div style={{ fontSize: 11, color: "#aaa", marginTop: 6 }}>{HEALTH_HABITS.length - healthHabits.length} habitude(s) introuvable(s).</div>}

      {/* 3. Yoga / meditation + projects */}
      <SectionTitle n={3}>YOGA, MÉDITATION ET PROJETS SANTÉ</SectionTitle>
      {healthProjects.map(p => {
        const pms = milestones.filter(m => m.project_id === p.id).sort((a, b) => (a.target_date || "").localeCompare(b.target_date || ""));
        const rows = pms.map(milestoneRow);
        const metric = getProjectMetric(p);
        const hasMetric = p.metric_label && isNum(p.metric_start) && isNum(p.metric_target);
        const mp = hasMetric && metric.value !== null && metric.value !== undefined ? metricProgress(p.metric_start, metric.value, p.metric_target, p.metric_direction) : null;
        const doneN = rows.filter(r => r.reached).length;
        return (
          <div key={p.id} style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
              <div style={title}>{p.name}</div>
              <a href={`?project=${p.id}`} style={{ fontSize: 12, color: PURPLE, textDecoration: "none" }}>Ouvrir le projet →</a>
            </div>
            <div style={sub}>{p.status}{rows.length ? ` · ${doneN}/${rows.length} jalons atteints` : ""}</div>
            {p.id === "P1794433342221" && (
              <div style={{ display: "flex", gap: 24, marginBottom: 12 }}>
                <div><div style={{ fontSize: 26, fontWeight: 700, color: GREEN, lineHeight: 1 }}>{yogaCount}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>séances de yoga</div></div>
                <div><div style={{ fontSize: 26, fontWeight: 700, color: PURPLE, lineHeight: 1 }}>{medCount}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>jours de méditation</div></div>
              </div>
            )}
            {hasMetric && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: "#555", marginBottom: 4 }}>
                  📊 {p.metric_label}{isDecreasing(p.metric_direction) ? " ↓" : ""} : <b>{metric.value !== null && metric.value !== undefined ? `${fmtNum(Number(metric.value))} ${p.metric_unit || ""}` : "—"}</b>
                  <span style={{ color: "#aaa" }}> (départ {fmtNum(Number(p.metric_start))} → objectif {fmtNum(Number(p.metric_target))} {p.metric_unit || ""})</span>
                  {mp !== null && <b> · {mp}%</b>}
                </div>
                {mp !== null && <ProgressBar pct={mp} />}
              </div>
            )}
            {!hasMetric && p.metric_label && <div style={{ fontSize: 12, color: "#888", marginBottom: 8 }}>📊 {p.metric_label}{p.metric_unit ? ` (${p.metric_unit})` : ""} : pas encore de valeur de départ / objectif.</div>}
            {p.id === FITNESS_PROJECT ? (
              <div style={{ fontSize: 12, color: "#666" }}>Résultats et calendrier des tests : voir « Tests de forme » ci-dessous.</div>
            ) : rows.length === 0 ? <Empty>Aucun jalon pour ce projet.</Empty> : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {rows.map(({ m, cur, reached, pct, left, dir }) => (
                  <div key={m.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, marginBottom: 3 }}>
                      <span style={{ color: reached ? "#1c7d6a" : "#444" }}>{reached ? "✅" : "🎯"} {m.label}{dir === "decrease" ? " ↓" : ""}</span>
                      <span style={{ color: "#888", whiteSpace: "nowrap" }}>
                        {cur !== null ? fmtNum(cur) : "—"}/{fmtNum(Number(m.target_value))}{m.unit && m.unit !== "#" ? ` ${m.unit}` : ""}
                        {m.target_date ? ` · ${m.target_date.split("-").reverse().join("/")}${left !== null && !reached ? (left >= 0 ? ` (J-${left})` : ` (+${-left} j)`) : ""}` : ""}
                      </span>
                    </div>
                    <ProgressBar pct={reached ? 100 : pct} color={reached ? GREEN : PURPLE} />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* 4. Fitness tests */}
      <SectionTitle n={4}>TESTS DE FORME</SectionTitle>
      <div style={card}>
        <div style={title}>Baseline fitness and activity</div>
        <div style={sub}>Pouls au repos, step test, sit-and-reach, équilibre sur une jambe.</div>
        {hasFitnessValues && fitnessMetric.points.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: "#555", marginBottom: 4 }}>{fitnessProject.metric_label} ({fitnessProject.metric_unit})</div>
            <ValueChart points={fitnessMetric.points} target={fitnessProject.metric_target} unit={fitnessProject.metric_unit} color={PURPLE} />
          </div>
        )}
        {!hasFitnessValues && <Empty>Aucun résultat de test enregistré pour l'instant : l'appli n'a pas encore de champ pour stocker les mesures (pouls, step test, souplesse, équilibre). Les passages de test prévus sont listés ci-dessous.</Empty>}
        {fitnessMilestones.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
            {fitnessMilestones.map(m => {
              const ok = !!m.completed_date || (isNum(m.current_value) && Number(m.current_value) >= Number(m.target_value));
              const left = daysLeft(m.target_date);
              return <div key={m.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: ok ? "#1c7d6a" : "#444" }}>
                <span>{ok ? "✅" : "🎯"} {m.label}</span>
                <span style={{ color: "#888", whiteSpace: "nowrap" }}>{m.target_date ? m.target_date.split("-").reverse().join("/") : ""}{!ok && left !== null ? (left >= 0 ? ` (J-${left})` : ` (+${-left} j)`) : ""}</span>
              </div>;
            })}
          </div>
        )}
      </div>

      {/* 5. Satisfaction */}
      <SectionTitle n={5}>SATISFACTION SANTÉ (JOURNAL)</SectionTitle>
      <div style={card}>
        {satData.length === 0 ? <Empty>Aucune note de journal avec score pour le département Santé.</Empty> : (
          <>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 10 }}>
              <div><div style={{ fontSize: 28, fontWeight: 700, color: PURPLE, lineHeight: 1 }}>{getTempEmoji(Math.round(satAvg))} {fmtNum(satAvg)}/10</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>moyenne ({allScores.length} notes)</div></div>
              <div><div style={{ fontSize: 28, fontWeight: 700, color: "#444", lineHeight: 1 }}>{recentAvg !== null ? `${fmtNum(recentAvg)}/10` : "—"}</div><div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>30 derniers jours</div></div>
            </div>
            <div style={{ width: "100%", height: 200 }}>
              <ResponsiveContainer>
                <LineChart data={satData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} tick={{ fontSize: 10 }} width={36} />
                  <Tooltip formatter={(v) => [`${getTempEmoji(Math.round(v))} ${v}/10`, "Satisfaction"]} labelFormatter={(l, p) => p?.[0]?.payload?.date || l} />
                  {satAvg !== null && <ReferenceLine y={satAvg} stroke="#bbb" strokeDasharray="4 4" />}
                  <Line type="monotone" dataKey="score" stroke={GREEN} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
