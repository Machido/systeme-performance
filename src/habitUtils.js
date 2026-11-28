// Habit helpers: frequency (stored in habits.target_frequency) and streaks.
//
// target_frequency encoding (TEXT, no schema change needed):
//   "daily" (default / null / unknown) ........ every day
//   "weekly"                                     once a week, any day
//   "weekly:<1-7>" ............................. once a week, on a chosen weekday (1 = Monday ... 7 = Sunday)
//   "perweek:<1-7>" ............................ N distinct days per week
// Weeks run Monday → Sunday (local time).

export const WEEKDAYS_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export const parseFrequency = (value) => {
  const v = String(value || "daily").trim().toLowerCase();
  let m;
  if ((m = v.match(/^weekly:([1-7])$/))) return { kind: "weekly", weekday: parseInt(m[1], 10), perWeek: 1 };
  if (v === "weekly") return { kind: "weekly", weekday: null, perWeek: 1 };
  if ((m = v.match(/^perweek:([1-7])$/))) return { kind: "perweek", weekday: null, perWeek: parseInt(m[1], 10) };
  return { kind: "daily", weekday: null, perWeek: 7 };
};

export const encodeFrequency = (kind, n) => {
  if (kind === "weekly") return n ? `weekly:${n}` : "weekly";
  if (kind === "perweek") return `perweek:${Math.min(7, Math.max(1, parseInt(n, 10) || 3))}`;
  return "daily";
};

export const formatFrequency = (value) => {
  const f = parseFrequency(value);
  if (f.kind === "weekly") return f.weekday ? `Chaque ${WEEKDAYS_FR[f.weekday - 1]}` : "1 fois par semaine";
  if (f.kind === "perweek") return `${f.perWeek} jour${f.perWeek > 1 ? "s" : ""} par semaine`;
  return "Quotidien";
};

export const isWeeklyKind = (habit) => parseFrequency(habit?.target_frequency).kind !== "daily";

// ── date helpers (local time) ──
const pad = (n) => String(n).padStart(2, "0");
export const localDayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const startOfWeek = (d) => { // Monday
  const x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Distinct local days with a completed log
const completedDaySet = (habitId, logs) => {
  const set = new Set();
  for (const l of logs) {
    if (l.habit_id === habitId && l.completed) set.add(localDayKey(new Date(l.logged_at)));
  }
  return set;
};

// Number of completed days in the week starting at weekStart
export const completedDaysInWeek = (days, weekStart) => {
  let n = 0;
  for (let i = 0; i < 7; i++) if (days.has(localDayKey(addDays(weekStart, i)))) n++;
  return n;
};

// Streak: { streak, unit: "day" | "week" }
export const computeHabitStreak = (habit, logs, now = new Date()) => {
  const f = parseFrequency(habit?.target_frequency);
  const days = completedDaySet(habit.id, logs);
  const allowed = Math.max(0, parseInt(habit?.allowed_misses, 10) || 0);
  if (days.size === 0) return { streak: 0, unit: f.kind === "daily" ? "day" : "week" };
  const earliest = [...days].sort()[0];

  if (f.kind === "daily") {
    const today = startOfDay(now);
    let streak = 0;
    if (allowed === 0) {
      // Original behaviour: consecutive completed days ending today
      for (let d = today; days.has(localDayKey(d)); d = addDays(d, -1)) streak++;
      return { streak, unit: "day" };
    }
    // With allowed misses: today not yet logged is not a miss; days off consume the allowance
    let misses = 0;
    for (let d = days.has(localDayKey(today)) ? today : addDays(today, -1); localDayKey(d) >= earliest; d = addDays(d, -1)) {
      if (days.has(localDayKey(d))) streak++;
      else if (++misses > allowed) break;
    }
    return { streak, unit: "day" };
  }

  // weekly / N per week: consecutive successful weeks. Current week not yet successful doesn't break.
  const need = f.perWeek;
  const thisWeek = startOfWeek(now);
  const earliestWeek = localDayKey(startOfWeek(parseDay(earliest)));
  let streak = 0;
  if (completedDaysInWeek(days, thisWeek) >= need) streak++;
  let misses = 0;
  for (let w = addDays(thisWeek, -7); localDayKey(w) >= earliestWeek; w = addDays(w, -7)) {
    if (completedDaysInWeek(days, w) >= need) streak++;
    else if (++misses > allowed) break;
  }
  return { streak, unit: "week" };
};

const parseDay = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };

// Progress (0-100+) against target_days; weekly habits count in weeks (target_days / 7, rounded up)
export const habitGoal = (habit) => {
  const f = parseFrequency(habit?.target_frequency);
  const days = habit?.target_days || 60;
  return f.kind === "daily" ? { n: days, unit: "day" } : { n: Math.max(1, Math.ceil(days / 7)), unit: "week" };
};

export const unitLabel = (unit, n) => unit === "week" ? (n > 1 ? "semaines" : "semaine") : (n > 1 ? "jours" : "jour");
// Legacy label for 0/1 day kept as "jours" (original UI always said "jours")
export const streakLabel = (unit, n) => unit === "week" ? unitLabel("week", n) : "jours";

// Weekly status line for non-daily habits, e.g. "Cette semaine : 2/5"
export const weekProgress = (habit, logs, now = new Date()) => {
  const f = parseFrequency(habit?.target_frequency);
  if (f.kind === "daily") return null;
  const done = completedDaysInWeek(completedDaySet(habit.id, logs), startOfWeek(now));
  return { done, need: f.perWeek, ok: done >= f.perWeek };
};
