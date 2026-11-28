import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabase.js";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, RadialBarChart, RadialBar, LineChart, Line, CartesianGrid, Legend, PieChart, Pie, Cell } from "recharts";
import JSZip from "jszip";
import { parseFrequency, encodeFrequency, formatFrequency, WEEKDAYS_FR, computeHabitStreak, habitGoal, streakLabel, unitLabel, weekProgress } from "./habitUtils.js";
import { HabitInsights, ValueChart, habitValuePoints } from "./HabitCharts.jsx";
import HealthView from "./HealthView.jsx";

const DEPTS = [
  { id: "ops", label: "Opérations", icon: "⚙️", color: "#4A90D9" },
  { id: "sante", label: "Santé & Bien-être", icon: "🌿", color: "#2EB398" },
  { id: "famille", label: "Famille & Amis", icon: "👥", color: "#E8719A" },
  { id: "creation", label: "Création & Réparation", icon: "🔧", color: "#E8793A" },
  { id: "prod", label: "Production", icon: "🏭", color: "#6BBF6B" },
  { id: "res", label: "Résilience", icon: "🌱", color: "#B07FE8" },
];

const STATUSES = ["À faire", "En cours", "Terminé", "Abandonné"];
const STATUS_ICONS = { "À faire": "📋", "En cours": "⚡", "Terminé": "✅", "Abandonné": "🗃" };
const PRIORITIES = ["Haute", "Moyenne", "Basse"];
const ABANDON_REASONS = [
  { id: "too-ambitious", label: "🎯 Trop ambitieux" },
  { id: "no-time", label: "⏰ Manque de temps" },
  { id: "duplicate", label: "🔄 Doublon" },
  { id: "lost-interest", label: "📉 Perte d'intérêt" },
  { id: "blocked", label: "🚫 Bloqué" },
  { id: "bad-idea", label: "💡 Mauvaise idée" },
  { id: "no-longer-needed", label: "✅ Plus nécessaire" },
  { id: "other", label: "🔧 Autre" },
];
const PRIO_COLOR = { Haute: "#E85555", Moyenne: "#E8A838", Basse: "#888" };
const PROJECT_STATUSES = ["Brouillon", "Potentiel", "En cours", "Terminé", "Abandonné"];
const PROJECT_STATUS_COLOR = { Brouillon: "#FF9800", Potentiel: "#aaa", "En cours": "#4A90D9", "Terminé": "#6BBF6B", "Abandonné": "#ccc" };
const TEMPS = [
  { score: 0, emoji: "💀", label: "Catastrophe" },
  { score: 1, emoji: "😫", label: "Très dur" },
  { score: 2, emoji: "😓", label: "Difficile" },
  { score: 3, emoji: "😟", label: "Compliqué" },
  { score: 4, emoji: "😐", label: "Plat" },
  { score: 5, emoji: "🙂", label: "OK" },
  { score: 6, emoji: "😊", label: "Bien" },
  { score: 7, emoji: "😄", label: "Très bien" },
  { score: 8, emoji: "😁", label: "Super" },
  { score: 9, emoji: "🤩", label: "Excellent" },
  { score: 10, emoji: "🚀", label: "Parfait" },
];

const initialProjects = [
  { id: "P001", name: "Refonte pitch coaching", dept: "sales", status: "En cours", description: "Clarifier l'offre et le message clé", startDate: "2026-01-15", endDate: "2026-03-31", estHours: 20, revenue: 0, notes: "Focus sur la différenciation" },
  { id: "P002", name: "Pipeline Q1 2026", dept: "sales", status: "En cours", description: "Développer 5 nouvelles opportunités", startDate: "2026-01-01", endDate: "2026-03-31", estHours: 30, revenue: 15000, notes: "" },
  { id: "P003", name: "Portefeuille investissement", dept: "ops", status: "En cours", description: "Rebalancer et suivre les positions", startDate: "2026-02-01", endDate: "2026-04-30", estHours: 10, revenue: 0, notes: "Saxo Bank + Stockopedia" },
  { id: "P004", name: "Livraison client Arnaud", dept: "prod", status: "En cours", description: "Facturation architecte + livrables", startDate: "2026-01-20", endDate: "2026-02-20", estHours: 15, revenue: 3500, notes: "Facture impayée - relancer" },
  { id: "P005", name: "Santé & sport", dept: "res", status: "En cours", description: "Maintenir routine sportive 3x/semaine", startDate: "2026-01-01", endDate: "2026-12-31", estHours: 0, revenue: 0, notes: "" },
  { id: "P006", name: "Nouveau service conseil", dept: "sales", status: "Potentiel", description: "Explorer une offre conseil entreprises PME", startDate: "", endDate: "", estHours: 0, revenue: 8000, notes: "À qualifier en mars" },
];

const initialTasks = [
  { id: "T001", name: "Préparer slides pitch v3", project: "P001", dept: "sales", status: "En cours", priority: "Haute", due: "2026-03-05", estH: 4, passedH: 2, temp: 3, notes: "" },
  { id: "T002", name: "Contacter 3 prospects LinkedIn", project: "P002", dept: "sales", status: "À faire", priority: "Haute", due: "2026-03-01", estH: 2, passedH: 0, temp: 2, notes: "" },
  { id: "T003", name: "Analyser positions Saxo", project: "P003", dept: "ops", status: "Terminé", priority: "Moyenne", due: "2026-02-20", estH: 3, passedH: 2.5, temp: 3, notes: "" },
  { id: "T004", name: "Relancer Arnaud facture", project: "P004", dept: "prod", status: "À faire", priority: "Haute", due: "2026-02-25", estH: 0.5, passedH: 0, temp: 1, notes: "3ème relance" },
  { id: "T005", name: "Session sport lundi", project: "P005", dept: "res", status: "Terminé", priority: "Moyenne", due: "2026-02-24", estH: 1, passedH: 1, temp: 4, notes: "" },
  { id: "T006", name: "Rédiger proposition client B", project: "P002", dept: "sales", status: "En cours", priority: "Haute", due: "2026-03-03", estH: 3, passedH: 1, temp: 2, notes: "" },
  { id: "T007", name: "Mettre à jour KPIs dashboard", project: "P003", dept: "ops", status: "À faire", priority: "Moyenne", due: "2026-03-07", estH: 1.5, passedH: 0, temp: 2, notes: "" },
  { id: "T008", name: "Lire 2 articles R&D", project: "P005", dept: "res", status: "À faire", priority: "Basse", due: "2026-03-10", estH: 1, passedH: 0, temp: 3, notes: "" },
  { id: "T009", name: "Facturer client A", project: "P004", dept: "prod", status: "Terminé", priority: "Haute", due: "2026-02-15", estH: 0.5, passedH: 0.5, temp: 2, notes: "" },
  { id: "T010", name: "Réviser budget Q1", project: "P003", dept: "ops", status: "Abandonné", priority: "Basse", due: "2026-02-28", estH: 2, passedH: 0, temp: 1, notes: "Reporté Q2" },
];

const initialJournal = [
  { id: "J001", date: "2026-02-26", type: "💡 Idée", temp: 3, title: "Nouveau format atelier coaching", description: "Format 2h intensif plutôt que sessions hebdo", project: "P001", dept: "sales", priority: "Haute", nextAction: "Tester avec un client existant" },
  { id: "J002", date: "2026-02-25", type: "🚧 Obstacle", temp: 1, title: "Arnaud ne répond plus", description: "3ème relance sans réponse - envisager courrier recommandé", project: "P004", dept: "prod", priority: "Haute", nextAction: "Appel direct vendredi" },
  { id: "J003", date: "2026-02-24", type: "📝 Note", temp: 4, title: "Bonne session sport", description: "Dans le flow - 45 min sans regarder l'heure", project: "P005", dept: "res", priority: "Basse", nextAction: "" },
];

const today = new Date(); today.setHours(0, 0, 0, 0);
const todayStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
const tomorrowDate = new Date(today); tomorrowDate.setDate(tomorrowDate.getDate() + 1);
const tomorrowStr = tomorrowDate.toISOString().split("T")[0];
const endOfWeek = new Date(today);
endOfWeek.setDate(endOfWeek.getDate() + (endOfWeek.getDay() === 0 ? 0 : 7 - endOfWeek.getDay()));
const endOfWeekStr = endOfWeek.toISOString().split("T")[0];

const isOverdue = (due) => due && new Date(due) < today;

// ── TIMEZONE HELPERS ──
// Get local date string (YYYY-MM-DD) in user's timezone
const getLocalDateStr = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Get local datetime string (ISO format but in local timezone)
const getLocalDateTimeStr = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
};

// Extract date from timestamp in LOCAL timezone (not UTC)
const getLocalDateFromTimestamp = (timestamp) => {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Parse date string and treat as local (not UTC)
const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  // If it's just YYYY-MM-DD, treat as local midnight
  if (dateStr.length === 10) {
    return new Date(dateStr + "T00:00:00");
  }
  // If it has time, parse as-is (browser will treat as local)
  return new Date(dateStr);
};

// Priority columns for Kanban
const PRIORITY_COLS = [
  { id: "Basse", label: "Basse", icon: "📦", color: "#FF9800" }, // Orange
  { id: "Moyenne", label: "Moyenne", icon: "📋", color: "#4CAF50" }, // Vert
  { id: "Haute", label: "Haute", icon: "🔥", color: "#F44336" }, // Rouge
];

const getDueDateFilter = (due) => {
  if (!due) return "later";
  if (due < todayStr) return "overdue";
  if (due === todayStr) return "today";
  if (due === tomorrowStr) return "tomorrow";
  if (due <= endOfWeekStr) return "week";
  return "later";
};

// Period aggregation helpers
const getWeekKey = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDay() || 7; // Mon=1..Sun=7
  d.setDate(d.getDate() + 4 - day); // Thursday of the week
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNum = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  // Return the Monday of that week as label
  const mon = new Date(dateStr + "T00:00:00");
  mon.setDate(mon.getDate() - (mon.getDay() || 7) + 1);
  return mon.getFullYear() + "-" + String(mon.getMonth() + 1).padStart(2, "0") + "-" + String(mon.getDate()).padStart(2, "0");
};
const getMonthKey = (dateStr) => dateStr.slice(0, 7); // YYYY-MM

const aggregateByPeriod = (data, period, valueKeys, mode = "sum") => {
  if (period === "daily") return data;
  const keyFn = period === "weekly" ? getWeekKey : getMonthKey;
  const groups = {};
  data.forEach(d => {
    const key = keyFn(d.date);
    if (!groups[key]) { groups[key] = { date: key, _count: 0 }; valueKeys.forEach(k => groups[key][k] = 0); }
    valueKeys.forEach(k => { groups[key][k] += (d[k] || 0); });
    groups[key]._count++;
  });
  if (mode === "avg") {
    Object.values(groups).forEach(g => { valueKeys.forEach(k => { g[k] = Math.round(g[k] / g._count * 10) / 10; }); });
  }
  return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date));
};

const formatTodayLabel = () => {
  return today.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).toUpperCase();
};

const getDeptColor = (deptId) => DEPTS.find(d => d.id === deptId)?.color || "#888";

// Direction of a metric: 'increase' (default, higher is better) or 'decrease' (lower is better, e.g. weight)
const isDecreasing = (direction) => direction === 'decrease';

// Is the target reached? increase: current >= target, decrease: current <= target
const isMetricReached = (current, target, direction) => {
  if (current === null || current === undefined || current === "" || target === null || target === undefined) return false;
  return isDecreasing(direction) ? Number(current) <= Number(target) : Number(current) >= Number(target);
};

// Progress in % (not clamped). increase: (current-start)/(target-start); decrease: (start-current)/(start-target)
const metricProgress = (start, current, target, direction) => {
  if (current === null || current === undefined || current === "") return 0;
  const st = Number(start) || 0, cur = Number(current), tg = Number(target);
  if (isDecreasing(direction)) {
    const den = st - tg;
    if (den <= 0) return cur <= tg ? 100 : 0; // misconfigured (start not above target)
    return Math.round(((st - cur) / den) * 100);
  }
  const den = tg - st;
  if (!den) return cur >= tg ? 100 : 0;
  return Math.round(((cur - st) / den) * 100);
};

// Calculate milestone completion
const isMilestoneComplete = (milestone) => {
  if (milestone.current_value === null || milestone.current_value === undefined) return false;
  
  // For currency: complete if current <= target (budget respected)
  if (milestone.type === 'currency') {
    return milestone.current_value <= milestone.target_value;
  }
  
  // For count/metric: complete if current >= target (or <= target when direction = 'decrease')
  return isMetricReached(milestone.current_value, milestone.target_value, milestone.direction);
};

const getProjectMilestones = (projectId, milestones) => {
  return milestones.filter(m => m.project_id === projectId).sort((a, b) => {
    // Sort by target_date first (if both have it), then by order_index
    if (a.target_date && b.target_date) return a.target_date.localeCompare(b.target_date);
    if (a.target_date && !b.target_date) return -1;
    if (!a.target_date && b.target_date) return 1;
    return a.order_index - b.order_index;
  });
};

const getProjectProgress = (projectId, milestones) => {
  const pms = getProjectMilestones(projectId, milestones);
  if (pms.length === 0) return null;
  const completed = pms.filter(isMilestoneComplete).length;
  return Math.round((completed / pms.length) * 100);
};
const getDeptIcon = (deptId) => DEPTS.find(d => d.id === deptId)?.icon || "";
const getTempEmoji = (score) => TEMPS.find(t => t.score === score)?.emoji || "🙂";

// Calculate actual hours for a project from completed tasks
const calculateProjectActualHours = (projectId, tasks) => {
  return tasks
    .filter(t => t.project === projectId && t.status === "Terminé")
    .reduce((sum, t) => sum + (t.passedH || 0), 0);
};

// Get tasks for a specific milestone
const getMilestoneTasks = (milestoneId, tasks) => {
  return tasks.filter(t => t.milestone_id === milestoneId);
};

// Get tasks for a project that have no milestone assigned
const getUnassignedTasks = (projectId, tasks) => {
  return tasks.filter(t => t.project === projectId && !t.milestone_id);
};

// Calculate milestone progress based on completed tasks
const getMilestoneTaskProgress = (milestoneId, tasks) => {
  const milestoneTasks = getMilestoneTasks(milestoneId, tasks);
  if (milestoneTasks.length === 0) return { completed: 0, total: 0, percentage: 0 };
  const completed = milestoneTasks.filter(t => t.status === "Terminé").length;
  return {
    completed,
    total: milestoneTasks.length,
    percentage: Math.round((completed / milestoneTasks.length) * 100)
  };
};

const isSantePath = (pathname = window.location.pathname) => {
  const p = pathname.replace(/\/+$/, "") || "/";
  return p === "/sante" || p === "/sante.html";
};

const isHealthDeepLink = (loc = window.location) =>
  isSantePath(loc.pathname) || new URLSearchParams(loc.search).get("view") === "health";

export default function App() {
  // Bookmarkable Santé view: /sante or ?view=health opens it directly.
  // /sante has its own HTML + manifest so a home-screen shortcut is not
  // sent back to "/" by the main app's start_url.
  const [tab, setTabState] = useState(() => isHealthDeepLink() ? "health" : "kanban");
  const setTab = (id) => {
    setTabState(id);
    const url = new URL(window.location.href);
    if (id === "health") {
      if (!isSantePath(url.pathname)) url.searchParams.set("view", "health");
    } else {
      url.searchParams.delete("view");
    }
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  };
  const [projects, setProjects] = useState(initialProjects);
  const [projectMilestones, setProjectMilestones] = useState([]);
  const [tasks, setTasks] = useState(initialTasks);
  const [journal, setJournal] = useState(initialJournal);
  const [deptFilter, setDeptFilter] = useState("all");
  const [showModal, setShowModal] = useState(null);
  const [printOptions, setPrintOptions] = useState({ includeTasks: false, includeCompletedTasks: false });
  const [form, setForm] = useState({});
  const [dragging, setDragging] = useState(null);
  const [storageReady, setStorageReady] = useState(false);
  const [dataTab, setDataTab] = useState("projects");
  const [veloDept, setVeloDept] = useState("all");
  const [dayChangeCounter, setDayChangeCounter] = useState(0);
  const [taskProjectSearch, setTaskProjectSearch] = useState("");
  const [taskProjectDropdownOpen, setTaskProjectDropdownOpen] = useState(false);
  
  // Force re-render when day changes (check every 5 minutes)
  useEffect(() => {
    let lastDate = new Date().toDateString();
    
    const interval = setInterval(() => {
      const currentDate = new Date().toDateString();
      if (currentDate !== lastDate) {
        lastDate = currentDate;
        setDayChangeCounter(c => c + 1); // Force re-render
      }
    }, 5 * 60 * 1000); // Check every 5 minutes
    
    return () => clearInterval(interval);
  }, []);
  
  // Close task project dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (taskProjectDropdownOpen && !e.target.closest('.project-dropdown-container')) {
        setTaskProjectDropdownOpen(false);
        setTaskProjectSearch("");
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [taskProjectDropdownOpen]);
  const [veloProject, setVeloProject] = useState("all");
  const [veloPeriod, setVeloPeriod] = useState("daily");
  const [veloDateRange, setVeloDateRange] = useState("30"); // "7", "14", "30", "all"
  const [veloShowCreated, setVeloShowCreated] = useState(true);
  const [veloShowCompleted, setVeloShowCompleted] = useState(true);
  const [veloShowAbandoned, setVeloShowAbandoned] = useState(false);
  // Chart 2.1: Fréquence des saisies
  const [freqPeriod, setFreqPeriod] = useState("daily");
  const [freqDateRange, setFreqDateRange] = useState("30"); // "7", "14", "30", "all"
  const [satPeriod, setSatPeriod] = useState("daily");
  const [satDateRange, setSatDateRange] = useState("30"); // "7", "14", "30", "all"
  const [satDeptFilter, setSatDeptFilter] = useState("all");
  const [habitPeriod, setHabitPeriod] = useState("daily");
  const [habitDateRange, setHabitDateRange] = useState("30");
  const [projectCreatedPeriod, setProjectCreatedPeriod] = useState("monthly");
  const [projectShowCreated, setProjectShowCreated] = useState(true);
  const [projectShowCompleted, setProjectShowCompleted] = useState(false);
  const [projectShowAbandoned, setProjectShowAbandoned] = useState(false);
  const [projectCreatedDept, setProjectCreatedDept] = useState("all");
  const [projectCreatedStatus, setProjectCreatedStatus] = useState("all");
  const [projectPieDept, setProjectPieDept] = useState("all");
  const [projectPieStatus, setProjectPieStatus] = useState("all");
  const [projectProgressStatusFilter, setProjectProgressStatusFilter] = useState("all"); // Filter for milestone progress chart
  const [timePeriod, setTimePeriod] = useState("daily");
  const [deptTaskPeriod, setDeptTaskPeriod] = useState("daily");
  const [editingCell, setEditingCell] = useState(null); // {table, id, field}
  const [selectedRows, setSelectedRows] = useState(new Set());
  const [cellValue, setCellValue] = useState("");
  const [kanbanShowDone, setKanbanShowDone] = useState(false);
  const [kanbanShowBotOnly, setKanbanShowBotOnly] = useState(false);
  const [kanbanFocusOnly, setKanbanFocusOnly] = useState(false);
  const [projectFilter, setProjectFilter] = useState("all");
  const [projectSearchFilter, setProjectSearchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showIncompleteOnly, setShowIncompleteOnly] = useState(false);
  const [showMissingAbandonDate, setShowMissingAbandonDate] = useState(false);
  const [projectStatusFilter, setProjectStatusFilter] = useState("all");
  const [projectShowBrouillon, setProjectShowBrouillon] = useState(false);
  const [projectShowEnCours, setProjectShowEnCours] = useState(false);
  const [projectShowPotentiel, setProjectShowPotentiel] = useState(false);
  const [projectShowTermine, setProjectShowTermine] = useState(false);
  const [projectShowAbandonne, setProjectShowAbandonne] = useState(false);
  const [projectGroupBy, setProjectGroupBy] = useState("status"); // "status", "department", "none"
  const [projectDeptFilter, setProjectDeptFilter] = useState("all");
  const [projectFocusOnly, setProjectFocusOnly] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [expandedProjects, setExpandedProjects] = useState(new Set());
  const [quickTaskForm, setQuickTaskForm] = useState({});
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [kanbanOrder, setKanbanOrder] = useState([]);
  const [dragOverId, setDragOverId] = useState(null);
  const [kanbanSearch, setKanbanSearch] = useState("");
  const [completionJournal, setCompletionJournal] = useState(null); // {task, project, dept} when completing a task
  const [journalSaveSuccess, setJournalSaveSuccess] = useState(false); // Show follow-up options after journal save
  const [journalProjectFilter, setJournalProjectFilter] = useState("all");
  const [journalDeptFilter, setJournalDeptFilter] = useState("all");
  const [journalTypeFilter, setJournalTypeFilter] = useState("all");
  const [journalScoreFilter, setJournalScoreFilter] = useState("all");
  const [kanbanDateFilter, setKanbanDateFilter] = useState("all");

  // ── HABIT TRACKER STATE ──
  const [habits, setHabits] = useState([]);
  const [habitLogs, setHabitLogs] = useState([]);
  const [habitDeptFilter, setHabitDeptFilter] = useState("all");
  const [selectedHabit, setSelectedHabit] = useState(null);
  const [quickLogHabit, setQuickLogHabit] = useState(null);
  const [visibleHabits, setVisibleHabits] = useState({});
  const [habitFocusFilter, setHabitFocusFilter] = useState(true); // true = focus only, false = all
  const [loadError, setLoadError] = useState(null);
  const [habitsLive, setHabitsLive] = useState(null); // "realtime" | "poll" | null

  const refreshBusy = useRef(false);
  const refreshQueued = useRef(false);

  // Reload habits + habit_logs. Used on Santé open, tab focus, realtime events, and polling fallback.
  const refreshHabits = useCallback(async () => {
    if (refreshBusy.current) { refreshQueued.current = true; return; }
    refreshBusy.current = true;
    try {
      do {
        refreshQueued.current = false;
        try {
          const [hRes, hlRes] = await Promise.all([
            supabase.from("habits").select("*"),
            supabase.from("habit_logs").select("*"),
          ]);
          const errors = [hRes.error && `habits: ${hRes.error.message}`, hlRes.error && `habit_logs: ${hlRes.error.message}`].filter(Boolean);
          if (errors.length) {
            console.error("🔴 Failed to load habits:", errors.join(" · "));
            setLoadError(errors.join(" · "));
          } else {
            if (hRes.data) setHabits(hRes.data);
            if (hlRes.data) setHabitLogs(hlRes.data);
            setLoadError(null);
          }
        } catch (e) {
          console.error("🔴 Failed to load habits:", e);
          setLoadError(e?.message || String(e));
        }
      } while (refreshQueued.current);
    } finally {
      refreshBusy.current = false;
    }
  }, []);

  // ── LOAD from Supabase on mount ──
  useEffect(() => {
    const load = async () => {
      try {
        const results = await Promise.all([
          supabase.from("projects").select("*"),
          supabase.from("tasks").select("*"),
          supabase.from("journal").select("*"),
          supabase.from("habits").select("*"),
          supabase.from("habit_logs").select("*"),
          supabase.from("project_milestones").select("*").order("order_index", { ascending: true }),
        ]);
        const names = ["projects", "tasks", "journal", "habits", "habit_logs", "project_milestones"];
        const errors = results.map((r, i) => r.error && `${names[i]}: ${r.error.message}`).filter(Boolean);
        if (errors.length) {
          console.error("🔴 Failed to load data:", errors.join(" · "));
          setLoadError(errors.join(" · "));
        }
        const [p, t, j, h, hl, pm] = results;
        if (p.data?.length) setProjects(p.data);
        if (t.data?.length) setTasks(t.data);
        if (j.data?.length) setJournal(j.data);
        if (h.data) setHabits(h.data);
        if (hl.data) setHabitLogs(hl.data);
        if (pm.data?.length) setProjectMilestones(pm.data);
      } catch (e) {
        console.error("🔴 Failed to load data:", e);
        setLoadError(e?.message || String(e));
      }
      setStorageReady(true);
    };
    load();
  }, []);

  // Refetch habits when the Santé view opens (including /sante on first load).
  useEffect(() => {
    if (tab === "health" && storageReady) refreshHabits();
  }, [tab, storageReady, refreshHabits]);

  // Refetch when the page becomes visible or the window is focused (PWA coming back from the background).
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "visible") refreshHabits(); };
    const onFocus = () => refreshHabits();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshHabits]);

  // Live updates: try a realtime subscription on habit_logs, and always poll every
  // 60s while the page is visible as a fallback. The channel can report SUBSCRIBED
  // after the socket join even when postgres_changes is then rejected because the
  // table is not in the supabase_realtime publication. Adding it is a DB config
  // change and is not done here. If Martin later enables it, inserts still appear
  // immediately via the subscription; the poll stays as a safety net.
  useEffect(() => {
    let pollId = null;
    const startPoll = (reason) => {
      if (pollId) return;
      console.warn("habit_logs live updates: polling every 60s while visible —", reason);
      setHabitsLive("poll");
      pollId = setInterval(() => {
        if (document.visibilityState === "visible") refreshHabits();
      }, 60 * 1000);
    };
    const channel = supabase
      .channel("habit-logs-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "habit_logs" }, () => {
        setHabitsLive("realtime");
        refreshHabits();
      })
      .on("system", {}, (payload) => {
        if (payload?.status === "error") startPoll(payload.message || "realtime system error");
      })
      .subscribe((status, err) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          startPoll(err?.message || status);
        }
      });
    // Don't treat SUBSCRIBED as proof that postgres_changes works.
    const fallback = setTimeout(() => {
      startPoll("realtime bind unconfirmed (habit_logs may not be in the supabase_realtime publication)");
    }, 2500);
    return () => {
      clearTimeout(fallback);
      if (pollId) clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [refreshHabits]);

  // ── Optional DB columns (added by migrations/*.sql). Until the SQL has been run, the app
  // doesn't send them (so existing saves keep working) and shows a notice in the forms. ──
  const [dbCols, setDbCols] = useState({}); // { habitValues: true|false, ... } (undefined = unknown)
  useEffect(() => {
    const probe = async (key, table, cols) => {
      try {
        const { error } = await supabase.from(table).select(cols).limit(1);
        if (!error) setDbCols(c => ({ ...c, [key]: true }));
        else if (error.code === "42703" || error.code === "PGRST204" || /column/i.test(error.message || "")) setDbCols(c => ({ ...c, [key]: false }));
      } catch (e) {}
    };
    probe("habitValues", "habit_logs", "value");
    probe("habitTargets", "habits", "unit,target_value");
    probe("milestoneDirection", "project_milestones", "direction");
    probe("projectDirection", "projects", "metric_direction");
    probe("projectHabit", "projects", "metric_habit_id");
  }, []);
  const OPTIONAL_COLS = [
    { table: "habit_logs", key: "habitValues", cols: ["value"] },
    { table: "habits", key: "habitTargets", cols: ["unit", "target_value"] },
    { table: "projects", key: "projectDirection", cols: ["metric_direction"] },
    { table: "projects", key: "projectHabit", cols: ["metric_habit_id"] },
  ];

  // ── DEEP LINKS ──
  // Open a task / project edit modal from the URL:
  //   ?task=T123...     (alias: ?openTask=T123...)
  //   ?project=P123...  (alias: ?openProject=P123...)
  // Works regardless of the current view/filters (incl. completed/abandoned items).
  // The param is stripped from the URL when the modal is closed.
  const DEEP_LINK_PARAMS = ["task", "openTask", "project", "openProject"];
  const deepLinkHandledRef = useRef(false);
  const deepLinkOpenRef = useRef(false);
  const [deepLinkError, setDeepLinkError] = useState(null);

  const stripDeepLinkParams = () => {
    const url = new URL(window.location.href);
    DEEP_LINK_PARAMS.forEach(k => url.searchParams.delete(k));
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  };

  useEffect(() => {
    if (!storageReady || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;

    const urlParams = new URLSearchParams(window.location.search);
    const taskId = (urlParams.get("task") || urlParams.get("openTask") || "").trim();
    const projectId = (urlParams.get("project") || urlParams.get("openProject") || "").trim();
    if (!taskId && !projectId) return;

    const kind = taskId ? "task" : "project";
    const id = taskId || projectId;
    const table = taskId ? "tasks" : "projects";
    const list = taskId ? tasks : projects;

    const openRecord = (record) => {
      deepLinkOpenRef.current = true;
      setForm({ ...record });
      setShowModal(kind);
    };

    const local = list.find(x => x.id === id);
    if (local) { openRecord(local); return; }

    // Not in the loaded list (e.g. beyond row limit): fetch it directly
    (async () => {
      try {
        const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        if (data) {
          if (taskId) setTasks(prev => prev.some(x => x.id === data.id) ? prev : [...prev, data]);
          else setProjects(prev => prev.some(x => x.id === data.id) ? prev : [...prev, data]);
          openRecord(data);
          return;
        }
      } catch (e) {
        console.warn(`Deep link lookup failed (${table} ${id}):`, e);
      }
      console.warn(`${kind === "task" ? "Task" : "Project"} ${id} not found`);
      setDeepLinkError(`${kind === "task" ? "Tâche" : "Projet"} introuvable : ${id}`);
      stripDeepLinkParams();
    })();
  }, [storageReady, tasks, projects]);

  // Strip the deep-link param once the deep-linked modal is closed
  useEffect(() => {
    if (!showModal && deepLinkOpenRef.current) {
      deepLinkOpenRef.current = false;
      stripDeepLinkParams();
    }
  }, [showModal]);

  // Auto-hide the "not found" message
  useEffect(() => {
    if (!deepLinkError) return;
    const t = setTimeout(() => setDeepLinkError(null), 6000);
    return () => clearTimeout(t);
  }, [deepLinkError]);

  // ── SYNC helpers ──
  const syncRecord = async (table, record) => {
    try {
      console.log(`🟢 syncRecord START - ${table}:`, { id: record.id, status: record.status });
      
      // WORKAROUND: Remove abandonedReason/abandonReason to avoid schema cache bug
      const cleanRecord = { ...record };
      // Don't send columns the database doesn't have yet (migration not run)
      OPTIONAL_COLS.forEach(o => { if (o.table === table && dbCols[o.key] === false) o.cols.forEach(c => delete cleanRecord[c]); });
      if (table === 'tasks') {
        delete cleanRecord.abandonedReason; // with 'ed'
        delete cleanRecord.abandonReason;   // without 'ed' (used in UI)
      }
      if (table === 'projects') {
        // Keep abandonedDate for Dashboard graph, but remove abandonReason (cache bug)
        delete cleanRecord.abandonReason; // projects use abandonReason (no 'ed')
      }
      
      const { error } = await supabase.from(table).upsert(cleanRecord);
      if (error) {
        console.error(`🔴 Sync error (${table}):`, error.message);
      } else {
        console.log(`✅ syncRecord SUCCESS - ${table}:`, { id: record.id, status: record.status });
      }
    } catch (e) { 
      console.error(`🔴 Sync exception (${table}):`, e); 
    }
  };
  const deleteRecord = async (table, id) => {
    try {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) console.error(`Delete error (${table}):`, error.message);
    } catch (e) { console.error(`Delete exception (${table}):`, e); }
  };

  const updateProjects = (val) => setProjects(val);
  const updateTasks = (val) => setTasks(val);
  const updateJournal = (val) => setJournal(val);

  // ── HABIT TRACKER FUNCTIONS ──
  const updateHabits = (val) => setHabits(val);
  const updateHabitLogs = (val) => setHabitLogs(val);

  const quickLogHabitNow = async (habitId, completed = true) => {
    const todayStr = new Date().toISOString().split("T")[0];
    
    // Check if log already exists for today
    const existingLog = habitLogs.find(l => {
      const logDate = getLocalDateFromTimestamp(l.logged_at);
      return l.habit_id === habitId && logDate === todayStr;
    });

    if (existingLog) {
      // Update existing log
      const record = { ...existingLog, completed, logged_at: getLocalDateTimeStr() };
      const updated = habitLogs.map(l => l.id === existingLog.id ? record : l);
      updateHabitLogs(updated);
      await syncRecord("habit_logs", record);
    } else {
      // Create new log
      const logId = "HL" + Date.now();
      const record = {
        id: logId,
        habit_id: habitId,
        user_id: "default",
        logged_at: getLocalDateTimeStr(),
        completed,
        created_at: getLocalDateTimeStr(),
      };
      const updated = [...habitLogs, record];
      updateHabitLogs(updated);
      await syncRecord("habit_logs", record);
    }
  };

  const saveHabit = async () => {
    if (!form.name) return;
    let updated, record;
    const hasTargets = dbCols.habitTargets !== false;
    const targetFields = hasTargets ? { unit: (form.unit || "").trim() || null, target_value: parseDecimal(form.target_value) } : {};
    if (form.id) {
      record = { ...habits.find(h => h.id === form.id), ...form, ...targetFields, updated_at: getLocalDateTimeStr() };
      updated = habits.map(h => h.id === form.id ? record : h);
    } else {
      const id = "H" + Date.now();
      record = {
        ...form,
        id,
        user_id: "default",
        habit_type: form.habit_type || "acquire",
        icon: form.icon || (form.habit_type === "acquire" ? "✅" : "❌"),
        target_days: form.target_days || 60,
        allowed_misses: form.allowed_misses || 0,
        target_frequency: form.target_frequency || "daily",
        ...targetFields,
        archived: false,
        created_at: getLocalDateTimeStr(),
        updated_at: getLocalDateTimeStr(),
      };
      updated = [...habits, record];
    }
    updateHabits(updated);
    await syncRecord("habits", record);
    setShowModal(null);
  };

  const parseDecimal = (v) => {
    if (v === null || v === undefined || String(v).trim() === "") return null;
    const n = parseFloat(String(v).replace(",", "."));
    return isNaN(n) ? null : n;
  };

  const saveHabitLog = async () => {
    if (!form._habit) return;
    const logId = "HL" + Date.now();
    const record = {
      id: logId,
      habit_id: form._habit.id,
      user_id: "default",
      logged_at: form.logged_at || new Date().toISOString(),
      completed: form.completed !== undefined ? form.completed : true,
      note: form.note || null,
      time_spent_minutes: form.time_spent_minutes ? parseInt(form.time_spent_minutes, 10) || null : null,
      ...(dbCols.habitValues !== false ? { value: parseDecimal(form.value) } : {}),
      temp: form.temp || null,
      created_at: getLocalDateTimeStr(),
    };
    const updated = [...habitLogs, record];
    updateHabitLogs(updated);
    await syncRecord("habit_logs", record);
    setShowModal(null);
    setForm({});
  };

  const getHabitStreakInfo = (habit) => computeHabitStreak(habit, habitLogs);
  const getHabitStreak = (habitId) => {
    const habit = habits.find(h => h.id === habitId);
    return habit ? getHabitStreakInfo(habit).streak : 0;
  };

  const getHabitCompletionLast7Days = (habitId) => {
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const dateStr = d.toISOString().split("T")[0];
      const dayLogs = habitLogs.filter(l => {
        const logDate = new Date(l.logged_at);
        logDate.setHours(0, 0, 0, 0);
        return l.habit_id === habitId && logDate.toISOString().split("T")[0] === dateStr;
      });
      const completedCount = dayLogs.filter(l => l.completed).length;
      const failedCount = dayLogs.filter(l => !l.completed).length;
      last7.push({ date: dateStr, completed: completedCount, failed: failedCount });
    }
    return last7;
  };

  // Quick log for a specific date
  const quickLogHabitForDate = async (habitId, dateStr, completed) => {
    // Check if log already exists for this date
    const existingLog = habitLogs.find(l => {
      const logDate = getLocalDateFromTimestamp(l.logged_at);
      return l.habit_id === habitId && logDate === dateStr && l.completed === completed;
    });

    if (existingLog) {
      // Toggle: remove the log
      const updated = habitLogs.filter(l => l.id !== existingLog.id);
      updateHabitLogs(updated);
      await supabase.from("habit_logs").delete().eq("id", existingLog.id);
    } else {
      // Add new log
      const newLog = {
        id: `HL${Date.now()}`,
        habit_id: habitId,
        logged_at: dateStr + "T12:00:00", // Noon of that day (local time)
        completed,
        notes: "",
      };
      const updated = [...habitLogs, newLog];
      updateHabitLogs(updated);
      await supabase.from("habit_logs").insert([newLog]);
    }
  };

  // ── Export CSV ──
  const exportCSV = (data, filename) => {
    if (!data.length) return;
    const keys = Object.keys(data[0]);
    const rows = [keys.join(","), ...data.map(r => keys.map(k => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))];
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  };

  // ── Export All Data (Backup as ZIP) ──
  const exportAllData = async () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    const folderName = `ShiftKey_data_backup_${dd}-${mm}-${yy}`;
    
    const tables = [
      { name: "projects", data: projects },
      { name: "tasks", data: tasks },
      { name: "journal", data: journal },
      { name: "habits", data: habits },
      { name: "habit_logs", data: habitLogs },
    ];

    const zip = new JSZip();
    let fileCount = 0;

    tables.forEach(({ name, data }) => {
      if (data.length > 0) {
        const keys = Object.keys(data[0]);
        const rows = [keys.join(","), ...data.map(r => keys.map(k => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))];
        const csvContent = rows.join("\n");
        zip.file(`${name}.csv`, csvContent);
        fileCount++;
      }
    });

    if (fileCount === 0) {
      alert("⚠️ Aucune donnée à exporter.");
      return;
    }

    try {
      const blob = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${folderName}.zip`;
      a.click();
      alert(`✅ Backup créé!\n\nFichier: ${folderName}.zip\nContient: ${fileCount} fichiers CSV`);
    } catch (error) {
      alert("❌ Erreur lors de la création du backup: " + error.message);
    }
  };

  const filteredTasks = useMemo(() =>
    deptFilter === "all" ? tasks : tasks.filter(t => t.dept === deptFilter),
    [tasks, deptFilter]
  );

  const filteredJournal = useMemo(() =>
    deptFilter === "all" ? journal : journal.filter(j => j.dept === deptFilter),
    [journal, deptFilter]
  );

  // KPIs
  const kpis = useMemo(() => {
    const ft = filteredTasks.filter(t => t.status !== "Abandonné");
    const done = ft.filter(t => t.status === "Terminé");
    const active = ft.filter(t => t.status !== "Terminé");
    const overdue = active.filter(t => isOverdue(t.due));
    const estH = ft.reduce((s, t) => s + (t.estH || 0), 0);
    const passedH = ft.reduce((s, t) => s + (t.passedH || 0), 0);
    const avgTemp = filteredJournal.length
      ? (filteredJournal.reduce((s, j) => s + j.temp, 0) / filteredJournal.length).toFixed(1)
      : "-";
    const fp = deptFilter === "all" ? projects : projects.filter(p => p.dept === deptFilter);
    const activeProj = fp.filter(p => p.status === "Actif" || p.status === "En bonne voie" || p.status === "En retard").length;
    const completion = ft.length ? Math.round((done.length / ft.length) * 100) : 0;
    return { done: done.length, total: ft.length, completion, overdue: overdue.length, estH, passedH, avgTemp, activeProj };
  }, [filteredTasks, filteredJournal, projects, deptFilter]);

  const openModal = (type, prefill = {}) => {
    setForm(prefill);
    setShowModal(type);
  };

  const saveTask = () => {
    if (!form.name) return;

    // Auto-correct: if project is a name instead of ID, find the matching project
    if (form.project && form.project !== "" && !form.project.startsWith('P')) {
      const matchedProject = projects.find(p => p.name === form.project);
      if (matchedProject) {
        form.project = matchedProject.id; // Auto-convert name to ID
      } else {
        // If no match found, clear the invalid project instead of blocking
        console.warn(`Projet invalide "${form.project}" supprimé. Sélectionnez un nouveau projet.`);
        form.project = null; // Clear invalid project
      }
    }

    let updated, record;
    const prevStatus = form.id ? tasks.find(t => t.id === form.id)?.status : null;
    const wasCompleted = form.id && prevStatus !== "Terminé" && form.status === "Terminé";
    const wasAbandoned = form.id && prevStatus !== "Abandonné" && form.status === "Abandonné";
    if (form.id) {
      record = { ...tasks.find(t => t.id === form.id), ...form };
      // Only auto-set completedDate if status changes to Terminé AND no date was manually entered
      if (wasCompleted && !form.completedDate) record.completedDate = todayStr;
      // Only clear if status changes away from Terminé
      if (prevStatus === "Terminé" && form.status !== "Terminé") record.completedDate = null;
      // Only auto-set abandonedDate if status changes to Abandonné AND no date was manually entered
      if (wasAbandoned && !form.abandonedDate) record.abandonedDate = todayStr;
      // Only clear if status changes away from Abandonné
      if (prevStatus === "Abandonné" && form.status !== "Abandonné") record.abandonedDate = null;
      updated = tasks.map(t => t.id === form.id ? record : t);
    } else {
      const id = "T" + Date.now();
      record = { ...form, id, passedH: 0, temp: form.temp ?? 5, status: form.status || "À faire", createdDate: todayStr };
      // Only auto-set if creating new task as Terminé AND no date provided
      if (form.status === "Terminé" && !form.completedDate) record.completedDate = todayStr;
      // Only auto-set if creating new task as Abandonné AND no date provided
      if (form.status === "Abandonné" && !form.abandonedDate) record.abandonedDate = todayStr;
      updated = [...tasks, record];
    }
    updateTasks(updated);
    syncRecord("tasks", record);
    setShowModal(null);
    if (wasCompleted) {
      setCompletionJournal({ taskId: record.id, taskName: record.name, project: record.project, dept: record.dept });
      setForm({ type: "📝 Note", dept: record.dept, project: record.project, priority: "Moyenne", title: "", description: "" });
    }
  };

  const saveJournal = () => {
    console.log('saveJournal called, form:', form);
    if (!form.title) {
      console.log('No title, returning early');
      return;
    }
    let updated, record;
    if (completionJournal) {
      const id = "J" + Date.now();
      record = { ...form, id, date: new Date().toISOString().split("T")[0], project: completionJournal.project, dept: completionJournal.dept, linkedTask: completionJournal.taskId };
      updated = [record, ...journal];
    } else if (form.id) {
      record = { ...journal.find(j => j.id === form.id), ...form };
      updated = journal.map(j => j.id === form.id ? record : j);
    } else {
      const id = "J" + Date.now();
      record = { ...form, id, date: todayStr, createdDate: todayStr };
      updated = [record, ...journal];
    }
    updateJournal(updated);
    syncRecord("journal", record);

    // If this was a task completion journal, show follow-up options
    if (completionJournal) {
      setJournalSaveSuccess(true);
    } else {
      setShowModal(null);
      setCompletionJournal(null);
    }
  };

  // Current metric value of a project: latest value logged on the linked habit, else metric_final
  const getProjectMetric = (p) => {
    if (p?.metric_habit_id) {
      const pts = habitValuePoints(p.metric_habit_id, habitLogs);
      if (pts.length) return { value: pts[pts.length - 1].value, date: pts[pts.length - 1].date, fromHabit: true, points: pts };
      return { value: p.metric_final ?? null, date: null, fromHabit: true, points: [] };
    }
    return { value: p?.metric_final ?? null, date: null, fromHabit: false, points: [] };
  };

  const saveProject = () => {
    if (!form.name) return;
    if (!form.dept) {
      alert("⚠️ Le département est obligatoire. Veuillez choisir un département avant de sauvegarder.");
      return;
    }
    
    // Auto-fill abandonedDate if status changed to Abandonné and date is empty
    let formData = { ...form };
    if (formData.status === "Abandonné" && !formData.abandonedDate) {
      formData.abandonedDate = todayStr;
    }
    
    // Auto-fill actual_completion_date when marking Terminé
    if (formData.status === "Terminé" && !formData.actual_completion_date) {
      formData.actual_completion_date = todayStr;
    }
    
    // Warning if marking Terminé without endDate (planned deadline)
    if (formData.status === "Terminé" && !formData.endDate) {
      const confirmSave = window.confirm(
        "⚠️ Attention: Vous marquez ce projet comme 'Terminé' mais aucune date de fin prévue (deadline) n'est renseignée.\n\n" +
        "La date de complétion réelle sera enregistrée automatiquement (" + todayStr + ").\n\n" +
        "Voulez-vous continuer sans deadline prévue ?\n\n" +
        "(Astuce: Le champ 'Date de fin' sert à comparer deadline prévue vs complétion réelle)"
      );
      if (!confirmSave) return; // User clicked Cancel - don't save
    }
    
    // Clean up old completedDate field (Supabase cache bug workaround)
    delete formData.completedDate;
    
    let updated, record;
    if (formData.id) {
      record = { ...projects.find(p => p.id === formData.id), ...formData };
      updated = projects.map(p => p.id === formData.id ? record : p);
    } else {
      const id = "P" + Date.now();
      record = { ...formData, id, createdDate: todayStr };
      updated = [...projects, record];
    }
    
    // DEBUG: Log what's being saved
    console.log('🔴 saveProject - record being synced:', {
      id: record.id,
      name: record.name,
      status: record.status,
      completedDate: record.completedDate
    });
    
    updateProjects(updated);
    syncRecord("projects", record);
    setShowModal(null);
  };

  const onDragStart = (taskId) => setDragging(taskId);
  const onDrop = (status) => {
    if (!dragging) return;
    const task = tasks.find(t => t.id === dragging);
    const record = { ...task, status };
    // Auto-set completedDate on drag to Terminé only if not already set, clear if dragged away
    if (status === "Terminé" && task.status !== "Terminé" && !task.completedDate) record.completedDate = todayStr;
    if (status !== "Terminé" && task.status === "Terminé") record.completedDate = null;
    const updated = tasks.map(t => t.id === dragging ? record : t);
    updateTasks(updated);
    syncRecord("tasks", record);
    setDragging(null);
  };

  // Kanban order sync - keep order in sync with tasks list
  useEffect(() => {
    setKanbanOrder(prev => {
      const taskIds = new Set(tasks.map(t => t.id));
      const kept = prev.filter(id => taskIds.has(id));
      const newIds = tasks.filter(t => !prev.includes(t.id)).map(t => t.id);
      return [...kept, ...newIds];
    });
  }, [tasks]);

  const onKanbanDragOver = (e, targetId) => {
    e.preventDefault();
    if (targetId !== dragging) setDragOverId(targetId);
  };

  const onKanbanDrop = (targetPriority) => {
    if (!dragging) { setDragOverId(null); return; }
    const task = tasks.find(t => t.id === dragging);
    if (!task) { setDragging(null); setDragOverId(null); return; }

    // Update priority when dropping in a different column
    if (task.priority !== targetPriority) {
      const record = { ...task, priority: targetPriority };
      const updated = tasks.map(t => t.id === dragging ? record : t);
      updateTasks(updated);
      syncRecord("tasks", record);
    }

    // Within-column reorder
    if (dragOverId && dragging !== dragOverId) {
      setKanbanOrder(prev => {
        const newOrder = prev.filter(id => id !== dragging);
        const targetIdx = newOrder.indexOf(dragOverId);
        newOrder.splice(targetIdx, 0, dragging);
        return newOrder;
      });
    }

    setDragging(null);
    setDragOverId(null);
  };

  // Inline cell editing
  const startEdit = (table, id, field, value) => {
    setEditingCell({ table, id, field });
    setCellValue(String(value ?? ""));
  };
  const commitEdit = async () => {
    if (!editingCell) return;
    const { table, id, field } = editingCell;
    if (table === "projects") {
      const record = { ...projects.find(p => p.id === id), [field]: cellValue };
      updateProjects(projects.map(p => p.id === id ? record : p));
      await syncRecord("projects", record);
    } else if (table === "tasks") {
      const prev = tasks.find(t => t.id === id);
      const record = { ...prev, [field]: cellValue };
      // Auto-set completedDate when status changes to Terminé, only if no date set; always clear if changing away
      if (field === "status" && cellValue === "Terminé" && prev.status !== "Terminé" && !prev.completedDate) record.completedDate = todayStr;
      if (field === "status" && cellValue !== "Terminé" && prev.status === "Terminé") record.completedDate = null;
      updateTasks(tasks.map(t => t.id === id ? record : t));
      await syncRecord("tasks", record);
    } else if (table === "journal") {
      const record = { ...journal.find(j => j.id === id), [field]: cellValue };
      updateJournal(journal.map(j => j.id === id ? record : j));
      await syncRecord("journal", record);
    } else if (table === "habits") {
      const record = { ...habits.find(h => h.id === id), [field]: field === "target_value" ? parseDecimal(cellValue) : cellValue, updated_at: getLocalDateTimeStr() };
      updateHabits(habits.map(h => h.id === id ? record : h));
      await syncRecord("habits", record);
    } else if (table === "habit_logs") {
      const record = { ...habitLogs.find(hl => hl.id === id), [field]: field === "value" ? parseDecimal(cellValue) : cellValue };
      updateHabitLogs(habitLogs.map(hl => hl.id === id ? record : hl));
      await syncRecord("habit_logs", record);
    }
    setEditingCell(null);
  };
  const deleteRow = async (table, id) => {
    if (table === "projects") updateProjects(projects.filter(p => p.id !== id));
    else if (table === "tasks") updateTasks(tasks.filter(t => t.id !== id));
    else if (table === "journal") updateJournal(journal.filter(j => j.id !== id));
    else if (table === "habits") updateHabits(habits.filter(h => h.id !== id));
    else if (table === "habit_logs") updateHabitLogs(habitLogs.filter(hl => hl.id !== id));
    await deleteRecord(table, id);
  };

  const todayTasks = tasks.filter(t => t.due === todayStr && t.status !== "Terminé" && t.status !== "Abandonné");
  const recentTemp = journal.slice(0, 3).map(j => getTempEmoji(j.temp)).join(" ");

  // Helper to sort projects for dropdowns: Focus → En cours → Potentiel → Terminé → Abandonné
  const getSortedProjects = () => {
    const statusOrder = { "En cours": 1, "Potentiel": 2, "Terminé": 3, "Abandonné": 4 };
    const deptOrder = { "ops": 1, "sante": 2, "famille": 3, "creation": 4, "prod": 5, "res": 6 };
    return projects
      .filter(p => p.status !== "Abandonné" && p.status !== "Terminé") // Exclude completed/abandoned
      .sort((a, b) => {
        // First: Sort by department
        const deptDiff = (deptOrder[a.dept] || 99) - (deptOrder[b.dept] || 99);
        if (deptDiff !== 0) return deptDiff;
        
        // Within same department: Focus projects first
        if (a.focus && !b.focus) return -1;
        if (!a.focus && b.focus) return 1;
        
        // Then by status
        return (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
      });
  };

  // Generate project options with department separators
  const getProjectOptionsWithSeparators = () => {
    const sorted = getSortedProjects();
    const options = [];
    let lastDept = null;
    
    sorted.forEach(p => {
      // Add separator when department changes
      if (p.dept !== lastDept) {
        const deptInfo = DEPTS.find(d => d.id === p.dept);
        if (deptInfo) {
          options.push(
            <option key={`sep-${p.dept}`} disabled style={{ fontWeight: 'bold', background: '#f5f5f5' }}>
              ─ {deptInfo.icon} {deptInfo.label} ─
            </option>
          );
        }
        lastDept = p.dept;
      }
      
      // Add project option
      options.push(
        <option key={p.id} value={p.id}>
          {p.focus ? '🔥 ' : ''}{p.name}
        </option>
      );
    });
    
    return options;
  };

  const printVisibleProjects = () => {
    setShowModal("printOptions");
  };

  const doPrintVisibleProjects = (includeTasks, includeCompletedTasks) => {
    // Apply same filters as the Projects view
    let filtered = projectDeptFilter === "all" ? projects : projects.filter(p => p.dept === projectDeptFilter);
    if (projectFocusOnly) filtered = filtered.filter(p => p.focus);
    
    // Filter by status checkboxes (if ANY is checked, show only checked statuses; if NONE checked, show ALL)
    const anyStatusChecked = projectShowPotentiel || projectShowEnCours || projectShowTermine || projectShowAbandonne;
    if (anyStatusChecked) {
      filtered = filtered.filter(p => {
        if (p.status === "Potentiel" && projectShowPotentiel) return true;
        if (p.status === "En cours" && projectShowEnCours) return true;
        if (p.status === "Terminé" && projectShowTermine) return true;
        if (p.status === "Abandonné" && projectShowAbandonne) return true;
        return false;
      });
    }
    
    // Apply search filter
    if (projectSearch.trim()) {
      const q = projectSearch.toLowerCase();
      filtered = filtered.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        (p.notes || "").toLowerCase().includes(q)
      );
    }
    
    const visibleProjects = filtered
    if (visibleProjects.length === 0) {
      alert("Aucun projet visible \ud83d\udd25 à imprimer.");
      return;
    }

    // Build filter description for footer
    const filterParts = [];
    
    // Department filter
    if (projectDeptFilter !== "all") {
      const dept = DEPTS.find(d => d.id === projectDeptFilter);
      filterParts.push(`D\u00e9partement: ${dept ? dept.icon + ' ' + dept.label : projectDeptFilter}`);
    }
    
    // Focus filter
    if (projectFocusOnly) {
      filterParts.push("Focus uniquement \ud83d\udd25");
    }
    
    // Status filter
    const statusLabels = [];
    if (projectShowPotentiel) statusLabels.push("Potentiel");
    if (projectShowEnCours) statusLabels.push("En cours");
    if (projectShowTermine) statusLabels.push("Termin\u00e9");
    if (projectShowAbandonne) statusLabels.push("Abandonn\u00e9");
    if (statusLabels.length > 0 && statusLabels.length < 4) {
      filterParts.push(`Statut: ${statusLabels.join(", ")}`);
    }
    
    // Search filter
    if (projectSearch.trim()) {
      filterParts.push(`Recherche: "${projectSearch.trim()}"`);
    }
    
    const filterStr = filterParts.length > 0 ? filterParts.join(" \u2022 ") : "Tous les projets";

    const printWindow = window.open('', '_blank');
    const now = new Date();
    const dateStr = now.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    let html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Projets - Impression Vue</title>
  <style>
    @media print {
      @page { margin: 1.5cm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 11pt;
      line-height: 1.4;
      color: #222;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
    }
    h1 {
      font-size: 18pt;
      font-weight: 700;
      margin: 0 0 8px 0;
      border-bottom: 2px solid #333;
      padding-bottom: 8px;
    }
    .date {
      font-size: 9pt;
      color: #666;
      margin-bottom: 24px;
    }
    .project {
      page-break-inside: avoid;
      margin-bottom: 32px;
      border: 1px solid #ddd;
      border-radius: 6px;
      padding: 16px;
      background: #fafafa;
    }
    .project-header {
      font-size: 14pt;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .project-meta {
      font-size: 9pt;
      color: #555;
      line-height: 1.6;
      margin-bottom: 12px;
    }
    .section-title {
      font-size: 10pt;
      font-weight: 600;
      margin: 12px 0 6px 0;
      text-transform: uppercase;
      color: #333;
    }
    .task {
      font-size: 10pt;
      margin: 3px 0;
      padding-left: 16px;
    }
    .task.done {
      color: #888;
      text-decoration: line-through;
    }
    .footer {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 12px 1.5cm;
      border-top: 1px solid #ddd;
      font-size: 8pt;
      color: #888;
      text-align: center;
      background: white;
    }
    @media print {
      .footer {
      .print-btn {
        display: none;
      }
        position: fixed;
        bottom: 0;
      }
    }
    .print-btn {
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 24px;
      background: #5b4ef8;
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
      z-index: 1000;
    }
    .print-btn:hover {
      background: #4a3de0;
    }
  </style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">🖨️ Imprimer</button>
  <h1>PROJETS - VUE IMPRIMÉE \ud83d\udd25</h1>
  <div class="date">Imprimé le ${dateStr} à ${timeStr}</div>
`;

    visibleProjects.forEach(p => {
      const projectTasks = tasks.filter(t => t.project === p.id);
      const activeTasks = projectTasks
        .filter(t => t.status !== "Terminé" && t.status !== "Abandonné")
        .sort((a, b) => {
          // Sort by due date (earliest first, null dates last)
          if (!a.due && !b.due) return 0;
          if (!a.due) return 1;
          if (!b.due) return -1;
          return a.due.localeCompare(b.due);
        });
      const completedTasks = projectTasks
        .filter(t => t.status === "Terminé" || t.status === "Abandonné")
        .sort((a, b) => {
          // Sort by due date (earliest first, null dates last)
          if (!a.due && !b.due) return 0;
          if (!a.due) return 1;
          if (!b.due) return -1;
          return a.due.localeCompare(b.due);
        });

      const totalEst = projectTasks.reduce((sum, t) => sum + (t.estH || 0), 0);
      const totalPassed = projectTasks.reduce((sum, t) => sum + (t.passedH || 0), 0);
      const remaining = Math.max(0, totalEst - totalPassed);
      const completedCount = completedTasks.length;
      const totalCount = projectTasks.length;
      const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

      // Vélocité (tâches/semaine)
      const createdDate = p.created_at ? new Date(p.created_at) : new Date(p.startDate || Date.now());
      const weeksSinceStart = Math.max(1, Math.floor((Date.now() - createdDate) / (7 * 24 * 60 * 60 * 1000)));
      const velocity = weeksSinceStart > 0 ? (completedCount / weeksSinceStart).toFixed(1) : "-";

      // Satisfaction moyenne des notes liées
      const linkedJournals = journal.filter(j => j.project === p.id && j.type === "\ud83d\udcdd Note" && j.temp != null);
      const avgSat = linkedJournals.length > 0
        ? (linkedJournals.reduce((sum, j) => sum + j.temp, 0) / linkedJournals.length).toFixed(1)
        : "-";

      const deptInfo = DEPTS.find(d => d.id === p.dept);
      const deptIcon = deptInfo ? deptInfo.icon : "";

      html += `
  <div class="project">
    <div class="project-header">\ud83d\udd25 ${deptIcon} ${p.name}</div>
    <div class="project-meta">
      <strong>Département:</strong> ${deptInfo?.label || p.dept} | <strong>Statut:</strong> ${p.status}<br>
      <strong>Est:</strong> ${totalEst}h | <strong>Passé:</strong> ${totalPassed}h | <strong>Reste:</strong> ${remaining}h<br>
      <strong>Deadline:</strong> ${p.endDate || "-"}<br>
      <strong>Tâches:</strong> ${completedCount}/${totalCount} terminées (${progressPct}%)<br>
      <strong>Vélocité:</strong> ${velocity} tâches/semaine<br>
      <strong>Satisfaction moy:</strong> ${avgSat === "-" ? "-" : avgSat + "/10"}
    </div>
`;

      if (includeTasks && activeTasks.length > 0) {
        html += `    <div class="section-title">À faire / En cours</div>\n`;
        activeTasks.forEach(t => {
          const prioIcon = t.priority === "Haute" ? "\ud83d\udd25" : t.priority === "Basse" ? "\ud83d\udce6" : "\ud83d\udccb";
          const hours = t.estH > 0 ? `${t.estH}h` : "";
          const deadline = t.due ? t.due : "";
          const meta = [hours, deadline].filter(Boolean).join(", ");
          html += `    <div class="task">☐ ${prioIcon} ${t.name}${meta ? ` (${meta})` : ""}</div>\n`;
        });
      }

      if (includeTasks && includeCompletedTasks && completedTasks.length > 0) {
        html += `    <div class="section-title">Terminées</div>\n`;
        completedTasks.forEach(t => {
          const hours = t.estH > 0 ? `${t.estH}h` : "";
          const deadline = t.due ? t.due : "";
          const meta = [hours, deadline].filter(Boolean).join(", ");
          html += `    <div class="task done">☑ ${t.name}${meta ? ` (${meta})` : ""}</div>\n`;
        });
      }

      html += `  </div>\n`;
    });

    html += `
  <div class="footer">
    <div style="font-weight: 600; margin-bottom: 4px;">Shift Key</div>
    <div>Imprimé le ${dateStr} à ${timeStr}</div>
    <div style="margin-top: 4px; font-style: italic;">Filtre: ${filterStr}</div>
  </div>
</body>
</html>
`;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
  };

  const printDashboard = () => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    // Get current filters
    const deptLabel = deptFilter === "all" ? "TOUS DÉPARTEMENTS" : DEPTS.find(d => d.id === deptFilter)?.label.toUpperCase();
    
    // Calculate all the stats (same as dashboard)
    const fp = deptFilter === "all" ? projects : projects.filter(p => p.dept === deptFilter);
    const ft = filteredTasks.filter(t => t.status !== "Abandonné");
    const ftAll = filteredTasks;
    const done = ft.filter(t => t.status === "Terminé").length;
    const inProgress = ft.filter(t => t.status === "En cours").length;
    const todo = ft.filter(t => t.status === "À faire").length;
    const abandoned = ftAll.filter(t => t.status === "Abandonné").length;
    const overdue = ft.filter(t => isOverdue(t.due) && t.status !== "Terminé").length;
    const completion = ft.length ? Math.round((done / ft.length) * 100) : 0;
    
    // Satisfaction score
    const tempNotes = journal.filter(j => j.type === "📝 Note" && typeof j.temp === 'number');
    const avgScore = tempNotes.length ? (tempNotes.reduce((s, j) => s + j.temp, 0) / tempNotes.length) : null;
    const avgScoreRounded = avgScore !== null ? Math.round(avgScore * 10) / 10 : null;
    const avgScoreEmoji = avgScore !== null ? (TEMPS.find(t => t.score === Math.round(avgScore))?.emoji || "😐") : "❓";
    
    const printWindow = window.open('', '_blank');
    
    let html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Dashboard - Shift Key</title>
  <style>
    @media print {
      @page { margin: 1.5cm; size: A4 landscape; }
      body { margin: 0; }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 11pt;
      line-height: 1.4;
      color: #222;
      background: #fff;
      padding: 20px;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
      border-bottom: 3px solid #5b4ef8;
      padding-bottom: 15px;
    }
    .header h1 {
      margin: 0 0 8px 0;
      font-size: 24pt;
      color: #5b4ef8;
    }
    .header .subtitle {
      font-size: 14pt;
      color: #666;
      margin-bottom: 4px;
    }
    .header .meta {
      font-size: 10pt;
      color: #aaa;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 15px;
      margin-bottom: 30px;
    }
    .kpi-card {
      background: #f9f9f9;
      border: 1px solid #e0e0e0;
      border-radius: 8px;
      padding: 15px;
      text-align: center;
    }
    .kpi-value {
      font-size: 32pt;
      font-weight: 800;
      color: #5b4ef8;
      margin: 5px 0;
    }
    .kpi-label {
      font-size: 10pt;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .section {
      margin-bottom: 25px;
      page-break-inside: avoid;
    }
    .section-title {
      font-size: 14pt;
      font-weight: 700;
      margin-bottom: 12px;
      color: #333;
      border-left: 4px solid #5b4ef8;
      padding-left: 10px;
    }
    .chart-placeholder {
      background: #f5f5f5;
      border: 1px dashed #ccc;
      border-radius: 8px;
      padding: 40px;
      text-align: center;
      color: #999;
      font-style: italic;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
    }
    th, td {
      padding: 8px;
      text-align: left;
      border-bottom: 1px solid #eee;
    }
    th {
      background: #f5f5f5;
      font-weight: 600;
      font-size: 10pt;
      color: #666;
    }
    .footer {
      margin-top: 40px;
      padding-top: 15px;
      border-top: 1px solid #eee;
      text-align: center;
      font-size: 9pt;
      color: #aaa;
    }
    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    @media print {
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>⚡ Shift Key - Dashboard</h1>
    <div class="subtitle">${deptLabel}</div>
    <div class="meta">Généré le ${dateStr} à ${timeStr}</div>
  </div>
  
  <!-- KPIs -->
  <div class="kpis">
    <div class="kpi-card">
      <div class="kpi-value">${avgScoreEmoji}</div>
      <div class="kpi-value">${avgScoreRounded !== null ? avgScoreRounded + '/10' : '-'}</div>
      <div class="kpi-label">Satisfaction</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${completion}%</div>
      <div class="kpi-label">Complétion</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${done}</div>
      <div class="kpi-label">Tâches terminées</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${inProgress}</div>
      <div class="kpi-label">En cours</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${todo}</div>
      <div class="kpi-label">À faire</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${overdue}</div>
      <div class="kpi-label">En retard</div>
    </div>
  </div>
  
  <!-- Projects Summary -->
  <div class="section">
    <div class="section-title">📁 Projets (${fp.length})</div>
    <table>
      <thead>
        <tr>
          <th>Nom</th>
          <th>Département</th>
          <th>Statut</th>
          <th>Tâches</th>
          <th>Heures</th>
        </tr>
      </thead>
      <tbody>
`;
    
    fp.forEach(p => {
      const pTasks = tasks.filter(t => t.project === p.id);
      const deptInfo = DEPTS.find(d => d.id === p.dept);
      html += `
        <tr>
          <td>${p.focus ? '🔥 ' : ''}${p.name}</td>
          <td>${deptInfo ? deptInfo.icon + ' ' + deptInfo.label : p.dept || '-'}</td>
          <td>${p.status || '-'}</td>
          <td>${pTasks.length}</td>
          <td>${p.estHours || 0}h</td>
        </tr>
      `;
    });
    
    html += `
      </tbody>
    </table>
  </div>
  
  <!-- Tasks by Department -->
  <div class="section">
    <div class="section-title">📋 Tâches par département</div>
    <table>
      <thead>
        <tr>
          <th>Département</th>
          <th>Terminé</th>
          <th>En cours</th>
          <th>À faire</th>
          <th>Abandonné</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
`;
    
    DEPTS.forEach(d => {
      const dt = filteredTasks.filter(t => t.dept === d.id);
      const dDone = dt.filter(t => t.status === "Terminé").length;
      const dInProgress = dt.filter(t => t.status === "En cours").length;
      const dTodo = dt.filter(t => t.status === "À faire").length;
      const dAbandoned = dt.filter(t => t.status === "Abandonné").length;
      const dTotal = dt.length;
      
      html += `
        <tr>
          <td>${d.icon} ${d.label}</td>
          <td>${dDone}</td>
          <td>${dInProgress}</td>
          <td>${dTodo}</td>
          <td>${dAbandoned}</td>
          <td><strong>${dTotal}</strong></td>
        </tr>
      `;
    });
    
    html += `
      </tbody>
    </table>
  </div>
  
  <!-- Charts Note -->
  <div class="section">
    <div class="section-title">📈 Graphiques</div>
    <div class="chart-placeholder">
      Les graphiques interactifs ne peuvent pas être exportés en PDF.<br>
      Consultez le dashboard en ligne pour visualiser les tendances et statistiques.<br>
      <br>
      <em>Astuce: Utilisez l'outil de capture d'écran de votre navigateur pour capturer les graphiques visuellement.</em>
    </div>
  </div>
  
  <!-- Footer -->
  <div class="footer">
    <div style="font-weight: 600; margin-bottom: 4px;">⚡ Shift Key</div>
    <div>Imprimé le ${dateStr} à ${timeStr}</div>
    <div style="margin-top: 4px;">Filtre: ${deptLabel}</div>
  </div>
  
  <div class="no-print" style="margin-top: 30px; text-align: center;">
    <button onclick="window.print()" style="padding: 12px 24px; background: #5b4ef8; color: white; border: none; border-radius: 8px; font-size: 14px; cursor: pointer; font-weight: 600;">🖨️ Imprimer / Sauvegarder en PDF</button>
  </div>
</body>
</html>
`;
    
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
  };

  const s = {
    app: { minHeight: "100vh", background: "#f5f5f5", color: "#222", fontFamily: "sans-serif", fontSize: 14 },
    header: { borderBottom: "1px solid #eee", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#fff", position: "sticky", top: 0, zIndex: 100 },
    logo: { fontSize: 18, fontWeight: 700, color: "#222" },
    deptBar: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" },
    deptBtn: (active) => ({ padding: "6px 12px", borderRadius: 8, border: "1px solid #eee", background: active ? "#5b4ef8" : "#fafafa", color: active ? "#fff" : "#666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif", transition: "all 0.15s", fontWeight: active ? 600 : 400 }),
    tabs: { display: "flex", borderBottom: "1px solid #eee", padding: "0 24px", gap: 0, background: "#fff", overflowX: "auto", whiteSpace: "nowrap" },
    tabBtn: (active) => ({ padding: "12px 20px", background: "none", border: "none", borderBottom: active ? "2px solid #5b4ef8" : "2px solid transparent", color: active ? "#5b4ef8" : "#aaa", cursor: "pointer", fontSize: 14, fontFamily: "sans-serif", fontWeight: active ? 600 : 400, transition: "all 0.15s", marginBottom: -1 }),
    body: { padding: "24px" },
    section: { marginBottom: 24 },
    sectionTitle: { fontSize: 13, color: "#aaa", marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "space-between" },
    card: { background: "#fafafa", border: "1px solid #eee", borderRadius: 8, padding: "12px 14px", marginBottom: 8 },
    kpiGrid: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 },
    kpiCard: (color) => ({ background: "#fafafa", border: "1px solid #eee", borderRadius: 8, padding: "16px" }),
    kpiValue: (color) => ({ fontSize: 30, fontWeight: 700, color, lineHeight: 1, marginBottom: 4 }),
    kpiLabel: { fontSize: 12, color: "#aaa" },
    kanbanGrid: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, alignItems: "start" },
    kanbanCol: { background: "#f0f0f0", border: "1px solid #eee", borderRadius: 8, padding: "10px", minHeight: 200 },
    kanbanColHeader: { fontSize: 13, color: "#aaa", marginBottom: 10, padding: "0 2px", fontWeight: 600 },
    taskCard: (deptId) => ({ background: "#fafafa", border: "1px solid #eee", borderLeft: `3px solid ${getDeptColor(deptId)}`, borderRadius: 8, padding: "10px 12px", marginBottom: 8, cursor: "grab", transition: "all 0.15s" }),
    tag: (color) => ({ display: "inline-block", padding: "2px 8px", borderRadius: 6, background: color + "18", color, fontSize: 11, marginRight: 4 }),
    btn: (variant = "primary") => ({
      padding: "8px 16px",
      borderRadius: 8,
      border: variant === "ghost" ? "1px solid #ddd" : variant === "secondary" ? "1px solid #ddd" : variant === "danger" ? "1px solid #ffd0d0" : "none",
      background: variant === "primary" ? "#5b4ef8" : variant === "ghost" ? "#fff" : variant === "secondary" ? "#f0f0f0" : variant === "danger" ? "#fff5f5" : "#f0f0f0",
      color: variant === "primary" ? "#fff" : variant === "danger" ? "#E85555" : "#222",
      cursor: "pointer",
      fontSize: 14,
      fontFamily: "sans-serif",
      fontWeight: variant === "primary" ? 600 : 400,
    }),
    input: { width: "100%", padding: "8px 12px", background: "#fff", border: "1px solid #ddd", borderRadius: 8, color: "#222", fontFamily: "sans-serif", fontSize: 14, boxSizing: "border-box", outline: "none", marginBottom: 10 },
    select: { width: "100%", padding: "8px 12px", background: "#fff", border: "1px solid #ddd", borderRadius: 8, color: "#222", fontFamily: "sans-serif", fontSize: 14, boxSizing: "border-box", outline: "none", marginBottom: 10 },
    label: { fontSize: 12, color: "#aaa", display: "block", marginBottom: 4 },
    modal: { position: "fixed", inset: 0, background: "#00000044", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 },
    modalBox: { background: "#fff", border: "1px solid #eee", borderRadius: 12, padding: 24, width: "min(440px, 95vw)", maxHeight: "90vh", overflowY: "auto" },
    row: { display: "flex", gap: 10 },
    tempBtn: (active) => ({ flex: 1, padding: "8px 4px", background: active ? "#f0eeff" : "#fafafa", border: active ? "1px solid #5b4ef8" : "1px solid #eee", borderRadius: 8, cursor: "pointer", fontSize: 18, transition: "all 0.1s" }),
    btnDanger: { padding: "8px 16px", borderRadius: 8, border: "1px solid #ffd0d0", background: "#fff5f5", color: "#E85555", cursor: "pointer", fontSize: 14, fontFamily: "sans-serif" },
  };

  return (
    <div style={s.app}>
      {/* Header */}
      <div style={s.header}>
        <div style={s.logo}>⚡ Shift Key</div>
        <div style={s.deptBar}>
          <button style={s.deptBtn(deptFilter === "all")} onClick={() => setDeptFilter("all")}>TOUS</button>
          {DEPTS.map(d => (
            <button key={d.id} style={{ ...s.deptBtn(deptFilter === d.id), background: deptFilter === d.id ? d.color : "#fafafa", borderColor: deptFilter === d.id ? d.color : "#eee", color: deptFilter === d.id ? "#fff" : "#666" }}
              onClick={() => setDeptFilter(deptFilter === d.id ? "all" : d.id)}>
              {d.icon} {d.label}
            </button>
          ))}
          <button
            style={{ ...s.btn("secondary"), marginLeft: "auto", padding: "6px 12px", fontSize: 13 }}
            onClick={exportAllData}
            title="Télécharger une sauvegarde complète (CSV)">
            💾 Backup
          </button>
        </div>
      </div>

      {/* Hello Martin */}
      <div style={{ textAlign: "center", padding: "32px 24px 16px", background: "#fff" }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: "#222", margin: 0 }}>Hello Martin 👋</h1>
      </div>

      {/* Tabs */}
      <div style={s.tabs}>
        {[["kanban", "🗂 Kanban"], ["home", "🏠 Accueil"], ["habits", "🎯 Habitudes"], ["projects", "📁 Projets"], ["dashboard", "📊 Dashboard"], ["health", "🩺 Santé"], ["journal", "📝 Journal"], ["data", "🗄 Données"]].map(([id, label]) => (
          <button key={id} style={s.tabBtn(tab === id)} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      <div style={s.body}>

        {loadError && (
          <div role="status" style={{
            margin: "0 0 16px", padding: "10px 12px", borderRadius: 8,
            background: "#FFF6E8", border: "1px solid #F0D2A0", color: "#7A5A14", fontSize: 13,
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 2 }}>Impossible de charger les données.</div>
                <div style={{ fontSize: 11, color: "#9A7428" }}>{loadError}</div>
              </div>
              <button type="button" onClick={() => refreshHabits()} style={{
                padding: "6px 10px", borderRadius: 6, border: "1px solid #E0C080",
                background: "#fff", color: "#7A5A14", cursor: "pointer", fontSize: 12, fontWeight: 600,
              }}>Réessayer</button>
            </div>
          </div>
        )}

        {/* ── SANTÉ (read-only, /sante or ?view=health) ── */}
        {tab === "health" && (
          <HealthView
            habits={habits} habitLogs={habitLogs} projects={projects} milestones={projectMilestones} journal={journal}
            dbCols={dbCols} loaded={storageReady}
            helpers={{ isMetricReached, metricProgress, isDecreasing }}
            getProjectMetric={getProjectMetric} getTempEmoji={getTempEmoji}
          />
        )}

        {/* ── KANBAN ── */}
        {tab === "kanban" && (() => {
          let kanbanTasks = tasks;
          if (deptFilter !== "all") kanbanTasks = kanbanTasks.filter(t => t.dept === deptFilter);
          if (projectFilter === "none") kanbanTasks = kanbanTasks.filter(t => !t.project);
          else if (projectFilter !== "all") kanbanTasks = kanbanTasks.filter(t => t.project === projectFilter);
          
          // Filter by project search (text search)
          if (projectSearchFilter.trim()) {
            const searchLower = projectSearchFilter.toLowerCase();
            const matchingProjectIds = projects
              .filter(p => p.name.toLowerCase().includes(searchLower))
              .map(p => p.id);
            kanbanTasks = kanbanTasks.filter(t => matchingProjectIds.includes(t.project));
          }
          
          if (kanbanFocusOnly) {
            const focusProjectIds = projects.filter(p => p.focus).map(p => p.id);
            kanbanTasks = kanbanTasks.filter(t => focusProjectIds.includes(t.project));
          }
          if (statusFilter !== "all") kanbanTasks = kanbanTasks.filter(t => t.status === statusFilter);
          if (!kanbanShowDone) kanbanTasks = kanbanTasks.filter(t => t.status !== "Terminé" && t.status !== "Abandonné");
          if (showIncompleteOnly) kanbanTasks = kanbanTasks.filter(t => !t.estH || !t.due);
          if (showMissingAbandonDate) kanbanTasks = kanbanTasks.filter(t => t.status === "Abandonné" && !t.abandonedDate);
          if (kanbanShowBotOnly) kanbanTasks = kanbanTasks.filter(t => t.createdBy === 'bot');
          if (kanbanSearch.trim()) {
            const q = kanbanSearch.toLowerCase();
            kanbanTasks = kanbanTasks.filter(t => t.name.toLowerCase().includes(q) || (t.notes || "").toLowerCase().includes(q));
          }
          // Date filter
          if (kanbanDateFilter !== "all") {
            kanbanTasks = kanbanTasks.filter(t => getDueDateFilter(t.due) === kanbanDateFilter);
          }

          // Sort: overdue first, then by custom order within each priority column
          kanbanTasks = [...kanbanTasks].sort((a, b) => {
            // Primary sort: overdue first
            const aOverdue = isOverdue(a.due) && a.status !== "Terminé" && a.status !== "Abandonné";
            const bOverdue = isOverdue(b.due) && b.status !== "Terminé" && b.status !== "Abandonné";
            if (aOverdue && !bOverdue) return -1;
            if (!aOverdue && bOverdue) return 1;

            // Secondary sort: custom kanban order
            const aIdx = kanbanOrder.indexOf(a.id);
            const bIdx = kanbanOrder.indexOf(b.id);
            return (aIdx === -1 ? 999 : aIdx) - (bIdx === -1 ? 999 : bIdx);
          });

          return (
            <div>
              {/* Filters */}
              <div style={{ display: "flex", gap: 16, alignItems: "flex-end", marginBottom: 20, flexWrap: "wrap" }}>
                <div>
                  <label style={s.label}>Recherche</label>
                  <input style={{ ...s.input, marginBottom: 0, minWidth: 180 }} placeholder="🔍 Rechercher une tâche..." value={kanbanSearch} onChange={e => setKanbanSearch(e.target.value)} />
                </div>
                <div>
                  <label style={s.label}>Échéance</label>
                  <select style={{ ...s.select, marginBottom: 0, minWidth: 150 }} value={kanbanDateFilter} onChange={e => setKanbanDateFilter(e.target.value)}>
                    <option value="all">Toutes dates</option>
                    <option value="overdue">⚠ En retard</option>
                    <option value="today">📌 Aujourd'hui</option>
                    <option value="tomorrow">📅 Demain</option>
                    <option value="week">🗓 Cette semaine</option>
                    <option value="later">📦 Plus tard</option>
                  </select>
                </div>
                <div>
                  <label style={s.label}>Projet</label>
                  {/* Search input for projects */}
                  <input 
                    type="text" 
                    placeholder="Rechercher un projet..."
                    value={projectSearchFilter}
                    onChange={e => setProjectSearchFilter(e.target.value)}
                    style={{ ...s.input, marginBottom: 4, minWidth: 170, fontSize: 11 }}
                  />
                  {/* Dropdown grouped by department */}
                  <select style={{ ...s.select, marginBottom: 0, minWidth: 170 }} value={projectFilter} onChange={e => setProjectFilter(e.target.value)}>
                    <option value="all">Tous les projets</option>
                    <option value="none">Aucun projet</option>
                    
                    {/* Filter projects by search */}
                    {(() => {
                      const searchLower = projectSearchFilter.toLowerCase();
                      const filteredProjects = projectSearchFilter 
                        ? projects.filter(p => p.name.toLowerCase().includes(searchLower))
                        : projects;
                      
                      // Group by department
                      const projectsByDept = DEPTS.map(dept => ({
                        ...dept,
                        projects: filteredProjects.filter(p => p.dept === dept.id)
                      })).filter(d => d.projects.length > 0);
                      
                      // Projects without department
                      const noDeptProjects = filteredProjects.filter(p => !p.dept || !DEPTS.find(d => d.id === p.dept));
                      
                      return (
                        <>
                          {projectsByDept.map(dept => (
                            <optgroup key={dept.id} label={`${dept.icon} ${dept.label}`}>
                              {dept.projects.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </optgroup>
                          ))}
                          
                          {noDeptProjects.length > 0 && (
                            <optgroup label="📎 Autres">
                              {noDeptProjects.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      );
                    })()}
                  </select>
                </div>
                <div>
                  <label style={s.label}>Statut</label>
                  <select style={{ ...s.select, marginBottom: 0, minWidth: 140 }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                    <option value="all">Tous les statuts</option>
                    {STATUSES.map(st => <option key={st} value={st}>{STATUS_ICONS[st]} {st}</option>)}
                  </select>
                </div>
                <div>
                  <label style={s.label}>Département</label>
                  <select style={{ ...s.select, marginBottom: 0, minWidth: 160 }} value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
                    <option value="all">Tous les départements</option>
                    {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                  </select>
                </div>
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                    <input type="checkbox" checked={kanbanShowDone} onChange={e => setKanbanShowDone(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                    Tâches terminées
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                    <input type="checkbox" checked={kanbanShowBotOnly} onChange={e => setKanbanShowBotOnly(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                    🤖 Créées par bot
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                    <input type="checkbox" checked={showIncompleteOnly} onChange={e => setShowIncompleteOnly(e.target.checked)} style={{ accentColor: "#E85555", width: 16, height: 16, cursor: "pointer" }} />
                    ⚠️ Incomplètes (sans heures/échéance)
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                    <input type="checkbox" checked={showMissingAbandonDate} onChange={e => setShowMissingAbandonDate(e.target.checked)} style={{ accentColor: "#E85555", width: 16, height: 16, cursor: "pointer" }} />
                    🗑️ Sans date d'abandon
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                    <input type="checkbox" checked={kanbanFocusOnly} onChange={e => setKanbanFocusOnly(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                    🔥 Focus uniquement
                  </label>
                  <button style={s.btn("primary")} onClick={() => openModal("task", { status: "À faire", priority: "Moyenne", dept: deptFilter === "all" ? "ops" : deptFilter })}>+ Nouvelle tâche</button>
                </div>
              </div>

              {/* Priority columns */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, alignItems: "start" }}>
                {PRIORITY_COLS.map(col => {
                  const colTasks = kanbanTasks.filter(t => t.priority === col.id);
                  return (
                    <div key={col.id} style={{ ...s.kanbanCol, background: col.color + "20" }} // 20 = 12% opacity
                      onDragOver={e => e.preventDefault()}
                      onDrop={() => onKanbanDrop(col.id)}>
                      <div style={s.kanbanColHeader}>
                        {col.icon} {col.label} <span style={{ color: "#333", marginLeft: 4 }}>({colTasks.length})</span>
                      </div>
                      {colTasks.map(task => {
                        const taskOverdue = isOverdue(task.due) && task.status !== "Terminé" && task.status !== "Abandonné";
                        return (
                          <div key={task.id}
                            style={{
                              ...s.taskCard(task.dept),
                              opacity: dragging === task.id ? 0.4 : 1,
                              borderTop: dragOverId === task.id ? "2px solid #5b4ef8" : "none",
                              transition: "opacity 0.15s",
                              background: taskOverdue ? "#fff5f5" : "#fafafa",
                            }}
                            draggable
                            onDragStart={() => onDragStart(task.id)}
                            onDragOver={e => onKanbanDragOver(e, task.id)}
                            onDragEnd={() => { setDragging(null); setDragOverId(null); }}
                            onClick={() => openModal("task", { ...task })}>
                            <div style={{ fontSize: 14, color: "#222", marginBottom: 6, lineHeight: 1.4 }}>
                              {taskOverdue && <span style={{ color: "#E85555", marginRight: 4 }}>⚠</span>}
                              {task.name}
                            </div>
                            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
                              <span style={s.tag(getDeptColor(task.dept))}>{getDeptIcon(task.dept)}</span>
                              <span style={s.tag("#555")}>{STATUS_ICONS[task.status]} {task.status}</span>
                            </div>
                            <div style={{ fontSize: 11, color: taskOverdue ? "#E85555" : "#aaa", marginTop: 6 }}>
                              {taskOverdue ? `⚠ Retard: ${task.due}` : `Échéance ${task.due || "-"}`}
                            </div>
                          </div>
                        );
                      })}
                      {colTasks.length === 0 && <div style={{ color: "#ddd", fontSize: 13, textAlign: "center", padding: "20px 0" }}>-</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* ── ACCUEIL ── */}
        {tab === "home" && (
          <div style={{ maxWidth: 700 }}>
            {/* Today */}
            <div style={s.section}>
              <div style={s.sectionTitle}><span>AUJOURD'HUI - {formatTodayLabel()}</span></div>
              {todayTasks.length === 0
                ? <div style={{ ...s.card, color: "#aaa" }}>Aucune tâche aujourd'hui.</div>
                : todayTasks.map(t => (
                  <div key={t.id} style={s.card} onClick={() => openModal("task", { ...t })}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <div style={{ fontSize: 13, color: "#E8E4DC", marginBottom: 4 }}>{t.name}</div>
                        <span style={s.tag(getDeptColor(t.dept))}>{getDeptIcon(t.dept)} {DEPTS.find(d => d.id === t.dept)?.label}</span>
                        <span style={s.tag(PRIO_COLOR[t.priority])}>{t.priority}</span>
                      </div>
                      <span style={{ fontSize: 13, color: "#aaa" }}>{t.estH}h est.</span>
                    </div>
                  </div>
                ))}
            </div>

            {/* Quick stats */}
            <div style={s.section}>
              <div style={s.sectionTitle}><span>RÉSUMÉ RAPIDE</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
                {[
                  ["Tâches actives", tasks.filter(t => t.status === "En cours").length, "#4A90D9"],
                  ["En retard", tasks.filter(t => isOverdue(t.due) && t.status !== "Terminé" && t.status !== "Abandonné").length, "#E85555"],
                  ["Cette semaine", tasks.filter(t => t.passedH > 0).reduce((s, t) => s + t.passedH, 0).toFixed(1) + "h", "#6BBF6B"],
                  ["Température", recentTemp || "-", "#B07FE8"],
                ].map(([label, val, color]) => (
                  <div key={label} style={s.kpiCard(color)}>
                    <div style={s.kpiValue(color)}>{val}</div>
                    <div style={s.kpiLabel}>{label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active projects */}
            <div style={s.section}>
              <div style={s.sectionTitle}><span>PROJETS ACTIFS</span></div>
              {projects.filter(p => ["Actif", "En bonne voie", "En retard"].includes(p.status)).map(p => (
                <div key={p.id} style={{ ...s.card, borderLeft: `3px solid ${getDeptColor(p.dept)}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <span style={{ color: "#E8E4DC", fontSize: 13 }}>{p.name}</span>
                      <span style={{ ...s.tag(getDeptColor(p.dept)), marginLeft: 8 }}>{getDeptIcon(p.dept)}</span>
                    </div>
                    <span style={{ ...s.tag(p.status === "En retard" ? "#E85555" : p.status === "En bonne voie" ? "#6BBF6B" : "#4A90D9") }}>{p.status}</span>
                  </div>
                  {p.revenue > 0 && <div style={{ fontSize: 12, color: "#aaa", marginTop: 4 }}>€{p.revenue.toLocaleString()} prévu</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── PROJETS ── */}
        {tab === "projects" && (
          <div>
            <div style={{ ...s.sectionTitle, marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span>PROJETS</span>
                <input
                  type="text"
                  style={{ ...s.input, marginBottom: 0, minWidth: 250, fontSize: 13 }}
                  placeholder="🔍 Rechercher un projet..."
                  value={projectSearch}
                  onChange={e => setProjectSearch(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={s.btn("ghost")} onClick={() => printVisibleProjects()}>🖨️ Imprimer vue</button>
                <button style={s.btn("primary")} onClick={() => openModal("project", { status: "Potentiel", dept: deptFilter === "all" ? "ops" : deptFilter, estHours: 0, revenue: 0 })}>+ Nouveau projet</button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, marginBottom: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div>
                <label style={s.label}>Statut</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 150 }} value={projectStatusFilter} onChange={e => setProjectStatusFilter(e.target.value)}>
                  <option value="all">Tous les statuts</option>
                  {PROJECT_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Département</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 150 }} value={projectDeptFilter} onChange={e => setProjectDeptFilter(e.target.value)}>
                  <option value="all">Tous les départements</option>
                  {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Grouper par</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 150 }} value={projectGroupBy} onChange={e => setProjectGroupBy(e.target.value)}>
                  <option value="status">Par statut</option>
                  <option value="department">Par département</option>
                  <option value="none">Sans groupement</option>
                </select>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectFocusOnly} onChange={e => setProjectFocusOnly(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                🔥 Focus uniquement
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectShowBrouillon} onChange={e => setProjectShowBrouillon(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                📝 Brouillon
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectShowPotentiel} onChange={e => setProjectShowPotentiel(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                Potentiel
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectShowEnCours} onChange={e => setProjectShowEnCours(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                En cours
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectShowTermine} onChange={e => setProjectShowTermine(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                Terminé
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#666", cursor: "pointer", userSelect: "none" }}>
                <input type="checkbox" checked={projectShowAbandonne} onChange={e => setProjectShowAbandonne(e.target.checked)} style={{ accentColor: "#5b4ef8", width: 16, height: 16, cursor: "pointer" }} />
                Abandonné
              </label>
            </div>
            {PROJECT_STATUSES.map(ps => {
              // Apply status filter
              if (projectStatusFilter !== "all" && ps !== projectStatusFilter) return null;

              // Apply department, focus, status checkboxes, and search filters
              let filtered = projectDeptFilter === "all" ? projects : projects.filter(p => p.dept === projectDeptFilter);
              if (projectFocusOnly) filtered = filtered.filter(p => p.focus);
              
              // Filter by status checkboxes (if ANY is checked, show only checked statuses; if NONE checked, show ALL)
              const anyStatusChecked = projectShowBrouillon || projectShowPotentiel || projectShowEnCours || projectShowTermine || projectShowAbandonne;
              if (anyStatusChecked) {
                filtered = filtered.filter(p => {
                  if (p.status === "Potentiel" && projectShowPotentiel) return true;
                  if (p.status === "Brouillon" && projectShowBrouillon) return true;
                  if (p.status === "En cours" && projectShowEnCours) return true;
                  if (p.status === "Termin\u00e9" && projectShowTermine) return true;
                  if (p.status === "Abandonn\u00e9" && projectShowAbandonne) return true;
                  return false;
                });
              }
              if (projectSearch.trim()) {
                const q = projectSearch.toLowerCase();
                filtered = filtered.filter(p =>
                  p.name.toLowerCase().includes(q) ||
                  (p.description || "").toLowerCase().includes(q) ||
                  (p.notes || "").toLowerCase().includes(q)
                );
              }
              const grouped = filtered.filter(p => p.status === ps);
              if (grouped.length === 0) return null;
              return (
                <div key={ps} style={s.section}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <span style={{ ...s.tag(PROJECT_STATUS_COLOR[ps]), fontSize: 12 }}>{ps}</span>
                    <span style={{ fontSize: 12, color: "#aaa" }}>{grouped.length} projet{grouped.length > 1 ? "s" : ""}</span>
                  </div>
                  {grouped.map(p => {
                    const projTasks = tasks.filter(t => t.project === p.id);
                    // Show ALL tasks when expanded (including Terminé and Abandonné)
                    const incompleteTasks = projTasks; // Changed: was .filter(t => t.status !== "Terminé" && t.status !== "Abandonné")
                    const doneTasks = projTasks.filter(t => t.status === "Terminé").length;
                    const pct = projTasks.length ? Math.round((doneTasks / projTasks.length) * 100) : 0;
                    const deptColor = getDeptColor(p.dept);
                    const isExpanded = expandedProjects.has(p.id);

                    const toggleExpand = (e) => {
                      e.stopPropagation();
                      setExpandedProjects(prev => {
                        const next = new Set(prev);
                        if (next.has(p.id)) next.delete(p.id);
                        else next.add(p.id);
                        return next;
                      });
                    };

                    return (
                      <div key={p.id} style={{ ...s.card, borderLeft: `3px solid ${deptColor}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                const updated = { ...p, focus: !p.focus };
                                const newProjects = projects.map(pr => pr.id === p.id ? updated : pr);
                                updateProjects(newProjects);
                                await syncRecord("projects", updated);
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                fontSize: 18,
                                padding: 0,
                                opacity: p.focus ? 1 : 0.3,
                                transition: "opacity 0.2s"
                              }}
                              title={p.focus ? "Retirer du focus" : "Mettre en focus"}
                            >
                              🔥
                            </button>
                            <div>
                              <span style={{ fontSize: 15, fontWeight: 600, color: "#222" }}>{p.name}</span>
                              {p.status === "Brouillon" && (
                                <span style={{ 
                                  ...s.tag("#FF9800"), 
                                  marginLeft: 8, 
                                  background: "#FFF3E0", 
                                  color: "#E65100", 
                                  border: "1px solid #FFB74D",
                                  fontWeight: 600
                                }}>
                                  📝 BROUILLON
                                </span>
                              )}
                              <span style={{ ...s.tag(deptColor), marginLeft: 8 }}>{getDeptIcon(p.dept)} {DEPTS.find(d => d.id === p.dept)?.label}</span>
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            {p.revenue > 0 && <span style={{ fontSize: 12, color: "#6BBF6B", fontWeight: 600 }}>€{p.revenue.toLocaleString()}</span>}
                            <button
                              onClick={toggleExpand}
                              style={{
                                background: "none",
                                border: "1px solid #e0e0e0",
                                borderRadius: 4,
                                cursor: "pointer",
                                fontSize: 12,
                                padding: "4px 8px",
                                color: "#666"
                              }}
                              title={isExpanded ? "Masquer les tâches" : "Afficher les tâches"}
                            >
                              {isExpanded ? "▲" : "▼"}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); openModal("project", { ...p }); }}
                              style={{
                                background: "none",
                                border: "1px solid #e0e0e0",
                                borderRadius: 4,
                                cursor: "pointer",
                                fontSize: 12,
                                padding: "4px 8px",
                                color: "#666"
                              }}
                              title="Éditer le projet"
                            >
                              ✏️
                            </button>
                          </div>
                        </div>
                        {p.description && <div style={{ fontSize: 13, color: "#666", marginBottom: 8 }}>{p.description}</div>}
                        {projTasks.length > 0 && (
                          <div style={{ marginBottom: 6 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                              <span style={{ fontSize: 11, color: "#aaa" }}>{doneTasks}/{projTasks.length} tâches</span>
                              <span style={{ fontSize: 11, color: "#aaa" }}>{pct}%</span>
                            </div>
                            <div style={{ background: "#f0f0f0", borderRadius: 4, height: 5 }}>
                              <div style={{ width: `${pct}%`, height: "100%", background: deptColor, borderRadius: 4, transition: "width 0.3s" }} />
                            </div>
                          </div>
                        )}
                        {/* Metric display */}
                        {(p.metric_label || p.metric_habit_id) && (() => {
                          const mc = getProjectMetric(p);
                          const hasCur = mc.value !== null && mc.value !== undefined;
                          const linkedHabit = p.metric_habit_id ? habits.find(h => h.id === p.metric_habit_id) : null;
                          const unit = p.metric_unit || linkedHabit?.unit || "";
                          return (
                            <div style={{ marginBottom: 6, padding: "8px 12px", background: "#f0f7ff", borderRadius: 6, border: "1px solid #d0e7ff" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                <span style={{ fontSize: 12, fontWeight: 600, color: "#444" }}>📊 {p.metric_label || linkedHabit?.name}{isDecreasing(p.metric_direction) && " ↓"}{p.metric_habit_id && <span style={{ fontWeight: 400, color: "#888" }}> · 🔗 {linkedHabit?.name || "habitude"}</span>}</span>
                                {hasCur && (
                                  <span style={{ fontSize: 11, fontWeight: 600, color: "#5b4ef8" }}>
                                    {metricProgress(p.metric_start, mc.value, p.metric_target, p.metric_direction)}% atteint
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>
                                {hasCur ? (
                                  <span>{p.metric_start || 0} → <strong>{mc.value}</strong> / {p.metric_target} {unit}{mc.date && <span style={{ color: "#aaa" }}> (le {mc.date})</span>}</span>
                                ) : (
                                  <span>{p.metric_start || 0} → {p.metric_target} {unit}</span>
                                )}
                              </div>
                              {mc.fromHabit && mc.points.length > 1 && (
                                <div style={{ marginTop: 6 }}>
                                  <ValueChart points={mc.points} target={p.metric_target} startValue={p.metric_start} unit={unit} height={130} />
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div style={{ display: "flex", gap: 8, fontSize: 11, color: "#aaa" }}>
                          {p.endDate && <span>📅 {p.endDate}</span>}
                          {p.estHours > 0 && <span>⏱ {p.estHours}h est.</span>}
                          {p.notes && <span style={{ color: "#bbb" }}>- {p.notes}</span>}
                        </div>

                        {/* Expandable task section */}
                        {isExpanded && (
                          <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #f0f0f0" }}>
                            {/* Quick Add Task Form */}
                            <div style={{ background: "#f9f9f9", borderRadius: 6, padding: 12, marginBottom: 12 }}>
                              <div style={{ fontSize: 12, fontWeight: 600, color: "#666", marginBottom: 8 }}>Ajouter une tâche</div>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                <input
                                  type="text"
                                  placeholder="Nom de la tâche..."
                                  value={quickTaskForm[p.id]?.name || ""}
                                  onChange={e => setQuickTaskForm(prev => ({ ...prev, [p.id]: { ...prev[p.id], name: e.target.value } }))}
                                  style={{ ...s.input, marginBottom: 0, flex: "1 1 200px", fontSize: 13 }}
                                  onClick={e => e.stopPropagation()}
                                />
                                <input
                                  type="number"
                                  placeholder="Heures"
                                  step="0.5"
                                  value={quickTaskForm[p.id]?.estH || ""}
                                  onChange={e => setQuickTaskForm(prev => ({ ...prev, [p.id]: { ...prev[p.id], estH: parseFloat(e.target.value) || "" } }))}
                                  style={{ ...s.input, marginBottom: 0, width: 80, fontSize: 13 }}
                                  onClick={e => e.stopPropagation()}
                                />
                                <input
                                  type="date"
                                  value={quickTaskForm[p.id]?.due || ""}
                                  onChange={e => setQuickTaskForm(prev => ({ ...prev, [p.id]: { ...prev[p.id], due: e.target.value } }))}
                                  style={{ ...s.input, marginBottom: 0, width: 130, fontSize: 13 }}
                                  onClick={e => e.stopPropagation()}
                                />
                                <select
                                  value={quickTaskForm[p.id]?.priority || "Moyenne"}
                                  onChange={e => setQuickTaskForm(prev => ({ ...prev, [p.id]: { ...prev[p.id], priority: e.target.value } }))}
                                  style={{ ...s.select, marginBottom: 0, width: 100, fontSize: 13 }}
                                  onClick={e => e.stopPropagation()}
                                >
                                  <option value="Basse">📦 Basse</option>
                                  <option value="Moyenne">📋 Moyenne</option>
                                  <option value="Haute">🔥 Haute</option>
                                </select>
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    const formData = quickTaskForm[p.id];
                                    if (!formData?.name) return;

                                    const newTask = {
                                      id: "T" + Date.now(),
                                      name: formData.name,
                                      project: p.id,
                                      dept: p.dept,
                                      status: "À faire",
                                      priority: formData.priority || "Moyenne",
                                      estH: formData.estH || 0,
                                      due: formData.due || "",
                                      createdDate: todayStr,
                                      passedH: 0
                                    };

                                    const updated = [...tasks, newTask];
                                    updateTasks(updated);
                                    await syncRecord("tasks", newTask);

                                    // Clear form
                                    setQuickTaskForm(prev => ({ ...prev, [p.id]: {} }));
                                  }}
                                  style={{ ...s.btn("primary"), marginBottom: 0, padding: "6px 12px", fontSize: 13 }}
                                >
                                  + Ajouter
                                </button>
                              </div>
                            </div>

                            {/* Task List */}
                            {incompleteTasks.length > 0 ? (
                              <div>
                                {incompleteTasks.map(task => {
                                  const priorityIcon = task.priority === "Haute" ? "🔥" : task.priority === "Basse" ? "📦" : "📋";
                                  
                                  // Visual indicators for completed/abandoned tasks
                                  const isTermine = task.status === "Terminé";
                                  const isAbandonne = task.status === "Abandonné";
                                  const statusIcon = isTermine ? "✅" : isAbandonne ? "🗑️" : priorityIcon;
                                  const strikethrough = isTermine || isAbandonne;
                                  const textColor = isAbandonne ? "#999" : "#222";
                                  const borderColor = isAbandonne ? "#ffcdd2" : isTermine ? "#c8e6c9" : "#e8e8e8";
                                  
                                  return (
                                    <div
                                      key={task.id}
                                      onClick={(e) => { e.stopPropagation(); openModal("task", { ...task }); }}
                                      style={{
                                        padding: "8px 12px",
                                        marginBottom: 6,
                                        background: "#fff",
                                        border: `1px solid ${borderColor}`,
                                        borderRadius: 4,
                                        cursor: "pointer",
                                        transition: "all 0.15s",
                                        fontSize: 13,
                                        opacity: strikethrough ? 0.7 : 1
                                      }}
                                      onMouseEnter={e => e.currentTarget.style.background = "#f5f5f5"}
                                      onMouseLeave={e => e.currentTarget.style.background = "#fff"}
                                    >
                                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <span style={{ 
                                          textDecoration: strikethrough ? "line-through" : "none",
                                          color: textColor
                                        }}>
                                          {statusIcon} {task.name}
                                        </span>
                                        <span style={{ fontSize: 11, color: "#aaa" }}>
                                          {task.estH > 0 && `${task.estH}h`}
                                          {task.estH > 0 && task.due && " • "}
                                          {task.due && task.due}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div style={{ textAlign: "center", color: "#aaa", fontSize: 12, padding: "12px 0" }}>
                                Aucune tâche en cours
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* ── HABITUDES ── */}
        {tab === "habits" && (() => {
          const activeHabits = habits.filter(h => !h.archived);
          let filteredHabits = habitDeptFilter === "all" ? activeHabits : activeHabits.filter(h => h.department_id === habitDeptFilter);
          
          // Filter by focus
          if (habitFocusFilter) {
            filteredHabits = filteredHabits.filter(h => h.focus !== false);
          }

          // Group by department
          const habitsByDept = DEPTS.map(dept => ({
            ...dept,
            habits: filteredHabits.filter(h => h.department_id === dept.id),
          })).filter(d => d.habits.length > 0);

          const ungrouped = filteredHabits.filter(h => !h.department_id);

          // Today's habits for quick dashboard
          const todayStr = new Date().toISOString().split("T")[0];
          const todayLogs = habitLogs.filter(l => {
            const logDate = getLocalDateFromTimestamp(l.logged_at);
            return logDate === todayStr;
          });
          const todayComplete = todayLogs.filter(l => l.completed).length;

          return (
            <div>
              <div style={{ ...s.sectionTitle, marginBottom: 16 }}>
                <span>HABITUDES - SUIVI</span>
                <button style={s.btn("primary")} onClick={() => {
                  setForm({ habit_type: "acquire", target_days: 60, allowed_misses: 0, icon: "✅" });
                  setShowModal("habit");
                }}>+ Nouvelle habitude</button>
              </div>

              {/* Filters (top) */}
              <div style={{ marginBottom: 16 }}>
                {/* Department filter */}
                <div style={{ marginBottom: 12, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12, color: "#aaa" }}>Département:</span>
                  <button style={s.deptBtn(habitDeptFilter === "all")} onClick={() => setHabitDeptFilter("all")}>Tous</button>
                  {DEPTS.map(d => (
                    <button key={d.id} style={s.deptBtn(habitDeptFilter === d.id)} onClick={() => setHabitDeptFilter(d.id)}>
                      {d.icon} {d.label}
                    </button>
                  ))}
                </div>
                
                {/* Focus filter */}
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 12, color: "#aaa" }}>Affichage:</span>
                  <button 
                    style={{
                      ...s.btn(habitFocusFilter ? "primary" : "ghost"),
                      fontSize: 12,
                      padding: "6px 12px"
                    }} 
                    onClick={() => setHabitFocusFilter(true)}
                  >
                    🔥 Focus uniquement
                  </button>
                  <button 
                    style={{
                      ...s.btn(!habitFocusFilter ? "primary" : "ghost"),
                      fontSize: 12,
                      padding: "6px 12px"
                    }} 
                    onClick={() => setHabitFocusFilter(false)}
                  >
                    Tout
                  </button>
                </div>
              </div>

              {/* Today's Quick Dashboard */}
              <div style={{ ...s.card, marginBottom: 24, background: "#f9f9ff", border: "1px solid #e0e0ff" }}>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: "#5b4ef8" }}>
                  📅 Aujourd'hui - {todayStr}
                </div>
                <div style={{ fontSize: 12, color: "#666", marginBottom: 12 }}>
                  {todayComplete}/{activeHabits.length} habitudes complétées {activeHabits.length > 0 && `(${Math.round((todayComplete / activeHabits.length) * 100)}%)`}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {activeHabits.map(habit => {
                    const todaySuccessCount = todayLogs.filter(l => l.habit_id === habit.id && l.completed).length;
                    const todayFailCount = todayLogs.filter(l => l.habit_id === habit.id && !l.completed).length;
                    const logged = todaySuccessCount > 0;
                    const failed = todayFailCount > 0;
                    return (
                      <div
                        key={habit.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 8,
                          border: logged ? "2px solid #6BBF6B" : failed ? "2px solid #E85555" : "1px solid #ddd",
                          background: logged ? "#e8f5e9" : failed ? "#ffe8e8" : "#fff",
                          fontSize: 13,
                        }}>
                        <span style={{ color: logged ? "#6BBF6B" : failed ? "#E85555" : "#222", fontWeight: logged || failed ? 600 : 400 }}>
                          {habit.icon} {habit.name} {habit.focus !== false && "🔥"} {logged && `×${todaySuccessCount}`} {failed && `❌×${todayFailCount}`}
                        </span>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => quickLogHabitNow(habit.id)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #6BBF6B",
                              background: "#6BBF6B",
                              color: "#fff",
                              cursor: "pointer",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                            title="Marquer comme fait">
                            ✓
                          </button>
                          <button
                            onClick={async () => {
                              const newLog = {
                                id: `HL${Date.now()}`,
                                habit_id: habit.id,
                                logged_at: getLocalDateTimeStr(),
                                completed: false,
                              };
                              const updated = [...habitLogs, newLog];
                              setHabitLogs(updated);
                              await supabase.from("habit_logs").insert([newLog]);
                            }}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #E85555",
                              background: "#E85555",
                              color: "#fff",
                              cursor: "pointer",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                            title="Marquer comme raté">
                            ✗
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Department filter */}
              <div style={{ marginBottom: 16, display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontSize: 12, color: "#aaa" }}>Département:</span>
                <button style={s.deptBtn(habitDeptFilter === "all")} onClick={() => setHabitDeptFilter("all")}>Tous</button>
                {DEPTS.map(d => (
                  <button key={d.id} style={s.deptBtn(habitDeptFilter === d.id)} onClick={() => setHabitDeptFilter(d.id)}>
                    {d.icon} {d.label}
                  </button>
                ))}
              </div>

              {/* Habits by department */}
              {habitsByDept.map(dept => (
                <div key={dept.id} style={s.section}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: dept.color, marginBottom: 10 }}>
                    {dept.icon} {dept.label.toUpperCase()}
                  </div>
                  {dept.habits.map(habit => {
                    const { streak, unit: streakUnit } = getHabitStreakInfo(habit);
                    const goal = habitGoal(habit);
                    const wp = weekProgress(habit, habitLogs);
                    const last7 = getHabitCompletionLast7Days(habit.id);
                    const progress = Math.round((streak / goal.n) * 100);
                    const typeIcon = habit.habit_type === "acquire" ? "🟢" : "🔴";
                    return (
                      <div key={habit.id} style={{ ...s.card, marginBottom: 12, borderLeft: `3px solid ${dept.color}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                          <div style={{ flex: 1, cursor: "pointer" }} onClick={() => setSelectedHabit(habit)}>
                            <div style={{ fontSize: 15, fontWeight: 600, color: "#222" }}>
                              {habit.icon} {habit.name} {typeIcon} {habit.focus !== false && "🔥"}
                              <span style={{ marginLeft: 8, opacity: 0.4, fontSize: 13 }}>{getDeptIcon(habit.department_id)}</span>
                              {habit.project_id && (
                                <span style={{ fontSize: 11, color: "#888", fontWeight: 400, marginLeft: 8 }}>
                                  📁 {projects.find(p => p.id === habit.project_id)?.name || habit.project_id}
                                </span>
                              )}
                            </div>
                            {habit.description && (
                              <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>{habit.description}</div>
                            )}
                          </div>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              onClick={() => {
                                setForm({ ...habit });
                                setShowModal("habit");
                              }}
                              style={{
                                ...s.btn("secondary"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✏️ Modifier
                            </button>
                            <button
                              onClick={async () => {
                                if (confirm(`Supprimer "${habit.name}" et tous ses logs ?`)) {
                                  const updated = habits.filter(h => h.id !== habit.id);
                                  updateHabits(updated);
                                  await supabase.from("habits").delete().eq("id", habit.id);
                                }
                              }}
                              style={{
                                ...s.btn("danger"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              🗑️
                            </button>
                            <button
                              onClick={() => {
                                setForm({
                                  _habit: habit,
                                  logged_at: getLocalDateTimeStr(),
                                  completed: true
                                });
                                setShowModal("habitLog");
                              }}
                              style={{
                                ...s.btn("primary"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✓ Log
                            </button>
                            <button
                              onClick={() => {
                                setForm({
                                  _habit: habit,
                                  logged_at: getLocalDateTimeStr(),
                                  completed: false
                                });
                                setShowModal("habitLog");
                              }}
                              style={{
                                ...s.btn("danger"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✗ Échec
                            </button>
                          </div>
                        </div>

                        {/* Streak & Progress */}
                        <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 8 }}>
                          <div>
                            <span style={{ fontSize: 11, color: "#aaa" }}>Série:</span>
                            <span style={{ fontSize: 14, fontWeight: 600, color: streak > 0 ? "#E85555" : "#888", marginLeft: 4 }}>
                              {streak} {streakLabel(streakUnit, streak)} {streak > 0 && "🔥"}
                            </span>
                          </div>
                          <div>
                            <span style={{ fontSize: 11, color: "#aaa" }}>Objectif: {goal.n} {unitLabel(goal.unit, goal.n)}</span>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ background: "#f0f0f0", borderRadius: 4, height: 6 }}>
                              <div style={{ width: `${Math.min(progress, 100)}%`, height: "100%", background: dept.color, borderRadius: 4, transition: "width 0.3s" }} />
                            </div>
                            <span style={{ fontSize: 10, color: "#aaa" }}>{progress}%</span>
                          </div>
                        </div>

                        {wp && (
                          <div style={{ fontSize: 12, color: wp.ok ? "#2E9E4F" : "#666", marginBottom: 8 }}>
                            🔁 {formatFrequency(habit.target_frequency)} · Cette semaine : {wp.done}/{wp.need} {wp.ok && "✅"}
                          </div>
                        )}

                        {/* Last 7 days - clickable */}
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <span style={{ fontSize: 11, color: "#aaa", marginRight: 4 }}>7 derniers jours:</span>
                          {last7.map((day, idx) => {
                            const dayName = new Date(day.date).toLocaleDateString('fr-FR', { weekday: 'short' });
                            const hasCompleted = day.completed > 0;
                            const hasFailed = day.failed > 0;
                            const isEmpty = !hasCompleted && !hasFailed;

                            return (
                              <div key={idx} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // Cycle: empty → completed → failed → empty
                                    if (isEmpty) {
                                      quickLogHabitForDate(habit.id, day.date, true);
                                    } else if (hasCompleted) {
                                      quickLogHabitForDate(habit.id, day.date, false);
                                    } else {
                                      quickLogHabitForDate(habit.id, day.date, false); // Remove failed
                                    }
                                  }}
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 6,
                                    background: hasCompleted ? dept.color : hasFailed ? "#E85555" : "#f0f0f0",
                                    border: isEmpty ? "1px dashed #ccc" : "none",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: hasCompleted || hasFailed ? "#fff" : "#ccc",
                                    cursor: "pointer",
                                    transition: "all 0.2s ease",
                                    opacity: isEmpty ? 0.4 : 1,
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.1)"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
                                  title={`${dayName} ${day.date}\nCliquer: ${isEmpty ? 'Compléter' : hasCompleted ? 'Marquer manqué' : 'Effacer'}`}>
                                  {hasCompleted ? "✓" : hasFailed ? "✗" : ""}
                                </div>
                                <span style={{ fontSize: 9, color: "#aaa", textTransform: "uppercase" }}>
                                  {dayName}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <HabitInsights habit={habit} logs={habitLogs} color={dept.color} />
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* Ungrouped habits */}
              {ungrouped.length > 0 && (
                <div style={s.section}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#888", marginBottom: 10 }}>
                    SANS DÉPARTEMENT
                  </div>
                  {ungrouped.map(habit => {
                    const { streak, unit: streakUnit } = getHabitStreakInfo(habit);
                    const goal = habitGoal(habit);
                    const wp = weekProgress(habit, habitLogs);
                    const last7 = getHabitCompletionLast7Days(habit.id);
                    const progress = Math.round((streak / goal.n) * 100);
                    const typeIcon = habit.habit_type === "acquire" ? "🟢" : "🔴";
                    return (
                      <div key={habit.id} style={{ ...s.card, marginBottom: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                          <div style={{ flex: 1, cursor: "pointer" }} onClick={() => setSelectedHabit(habit)}>
                            <div style={{ fontSize: 15, fontWeight: 600, color: "#222" }}>
                              {habit.icon} {habit.name} {typeIcon} {habit.focus !== false && "🔥"}
                              <span style={{ marginLeft: 8, opacity: 0.4, fontSize: 13 }}>{getDeptIcon(habit.department_id)}</span>
                              {habit.project_id && (
                                <span style={{ fontSize: 11, color: "#888", fontWeight: 400, marginLeft: 8 }}>
                                  📁 {projects.find(p => p.id === habit.project_id)?.name || habit.project_id}
                                </span>
                              )}
                            </div>
                            {habit.description && (
                              <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>{habit.description}</div>
                            )}
                          </div>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              onClick={() => {
                                setForm({ ...habit });
                                setShowModal("habit");
                              }}
                              style={{
                                ...s.btn("secondary"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✏️ Modifier
                            </button>
                            <button
                              onClick={async () => {
                                if (confirm(`Supprimer "${habit.name}" et tous ses logs ?`)) {
                                  const updated = habits.filter(h => h.id !== habit.id);
                                  updateHabits(updated);
                                  await supabase.from("habits").delete().eq("id", habit.id);
                                }
                              }}
                              style={{
                                ...s.btn("danger"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              🗑️
                            </button>
                            <button
                              onClick={() => {
                                setForm({
                                  _habit: habit,
                                  logged_at: getLocalDateTimeStr(),
                                  completed: true
                                });
                                setShowModal("habitLog");
                              }}
                              style={{
                                ...s.btn("primary"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✓ Log
                            </button>
                            <button
                              onClick={() => {
                                setForm({
                                  _habit: habit,
                                  logged_at: getLocalDateTimeStr(),
                                  completed: false
                                });
                                setShowModal("habitLog");
                              }}
                              style={{
                                ...s.btn("danger"),
                                padding: "6px 12px",
                                fontSize: 13,
                              }}>
                              ✗ Échec
                            </button>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 8 }}>
                          <div>
                            <span style={{ fontSize: 11, color: "#aaa" }}>Série:</span>
                            <span style={{ fontSize: 14, fontWeight: 600, color: streak > 0 ? "#E85555" : "#888", marginLeft: 4 }}>
                              {streak} {streakLabel(streakUnit, streak)} {streak > 0 && "🔥"}
                            </span>
                          </div>
                          <div>
                            <span style={{ fontSize: 11, color: "#aaa" }}>Objectif: {goal.n} {unitLabel(goal.unit, goal.n)}</span>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ background: "#f0f0f0", borderRadius: 4, height: 6 }}>
                              <div style={{ width: `${Math.min(progress, 100)}%`, height: "100%", background: "#888", borderRadius: 4, transition: "width 0.3s" }} />
                            </div>
                            <span style={{ fontSize: 10, color: "#aaa" }}>{progress}%</span>
                          </div>
                        </div>

                        {wp && (
                          <div style={{ fontSize: 12, color: wp.ok ? "#2E9E4F" : "#666", marginBottom: 8 }}>
                            🔁 {formatFrequency(habit.target_frequency)} · Cette semaine : {wp.done}/{wp.need} {wp.ok && "✅"}
                          </div>
                        )}

                        {/* Last 7 days - clickable */}
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <span style={{ fontSize: 11, color: "#aaa", marginRight: 4 }}>7 derniers jours:</span>
                          {last7.map((day, idx) => {
                            const dayName = new Date(day.date).toLocaleDateString('fr-FR', { weekday: 'short' });
                            const hasCompleted = day.completed > 0;
                            const hasFailed = day.failed > 0;
                            const isEmpty = !hasCompleted && !hasFailed;
                            const habitColor = "#888"; // Default color for ungrouped

                            return (
                              <div key={idx} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // Cycle: empty → completed → failed → empty
                                    if (isEmpty) {
                                      quickLogHabitForDate(habit.id, day.date, true);
                                    } else if (hasCompleted) {
                                      quickLogHabitForDate(habit.id, day.date, false);
                                    } else {
                                      quickLogHabitForDate(habit.id, day.date, false); // Remove failed
                                    }
                                  }}
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 6,
                                    background: hasCompleted ? habitColor : hasFailed ? "#E85555" : "#f0f0f0",
                                    border: isEmpty ? "1px dashed #ccc" : "none",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: hasCompleted || hasFailed ? "#fff" : "#ccc",
                                    cursor: "pointer",
                                    transition: "all 0.2s ease",
                                    opacity: isEmpty ? 0.4 : 1,
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.1)"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
                                  title={`${dayName} ${day.date}\nCliquer: ${isEmpty ? 'Compléter' : hasCompleted ? 'Marquer manqué' : 'Effacer'}`}>
                                  {hasCompleted ? "✓" : hasFailed ? "✗" : ""}
                                </div>
                                <span style={{ fontSize: 9, color: "#aaa", textTransform: "uppercase" }}>
                                  {dayName}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <HabitInsights habit={habit} logs={habitLogs} color={"#888"} />
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredHabits.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 20px", color: "#aaa" }}>
                  Aucune habitude trouvée. Créez-en une pour commencer !
                </div>
              )}
            </div>
          );
        })()}

        {/* ── DASHBOARD ── */}
        {tab === "dashboard" && (() => {
          // Shared style helpers
          const toggleStyle = (active) => ({ padding: "4px 10px", borderRadius: 6, border: "1px solid " + (active ? "#5b4ef8" : "#e0e0e0"), background: active ? "#5b4ef8" : "#fff", color: active ? "#fff" : "#666", fontSize: 11, cursor: "pointer", fontWeight: active ? 600 : 400 });
          const selectStyle = { padding: "4px 8px", borderRadius: 6, border: "1px solid #e0e0e0", fontSize: 12, background: "#fff", color: "#333" };

          const fp = deptFilter === "all" ? projects : projects.filter(p => p.dept === deptFilter);
          const ft = filteredTasks.filter(t => t.status !== "Abandonné"); // For KPIs (exclude abandoned)
          const ftAll = filteredTasks; // For pie chart (include abandoned)
          const done = ft.filter(t => t.status === "Terminé").length;
          const inProgress = ft.filter(t => t.status === "En cours").length;
          const todo = ft.filter(t => t.status === "À faire").length;
          const abandoned = ftAll.filter(t => t.status === "Abandonné").length;
          const overdue = ft.filter(t => isOverdue(t.due) && t.status !== "Terminé").length;
          const completion = ft.length ? Math.round((done / ft.length) * 100) : 0;

          // Helper: filter tasks by period based on creation date
          const filterByPeriod = (tasks, period) => {
            if (period === "daily") {
              return tasks.filter(t => t.createdDate && t.createdDate === todayStr);
            } else if (period === "weekly") {
              const weekAgo = new Date();
              weekAgo.setDate(weekAgo.getDate() - 7);
              const weekAgoStr = weekAgo.toISOString().split('T')[0];
              return tasks.filter(t => t.createdDate && t.createdDate >= weekAgoStr);
            } else if (period === "monthly") {
              const monthAgo = new Date();
              monthAgo.setMonth(monthAgo.getMonth() - 1);
              const monthAgoStr = monthAgo.toISOString().split('T')[0];
              return tasks.filter(t => t.createdDate && t.createdDate >= monthAgoStr);
            }
            return tasks;
          };

          // Bar chart: tasks by dept
          const tasksForDeptChart = filterByPeriod(filteredTasks, deptTaskPeriod);
          const tasksByDept = DEPTS.map(d => {
            const dt = tasksForDeptChart.filter(t => t.dept === d.id); // Include all statuses
            return {
              name: d.icon,
              label: d.label,
              Terminé: dt.filter(t => t.status === "Terminé").length,
              "En cours": dt.filter(t => t.status === "En cours").length,
              "À faire": dt.filter(t => t.status === "À faire").length,
              Abandonné: dt.filter(t => t.status === "Abandonné").length,
              color: d.color,
            };
          });

          // Hours bar chart
          const tasksForTimeChart = filterByPeriod(filteredTasks, timePeriod);
          const hoursByDept = DEPTS.map(d => {
            const dt = tasksForTimeChart.filter(t => t.dept === d.id && t.status !== "Abandonné");
            return {
              name: d.icon,
              label: d.label,
              Estimées: parseFloat(dt.reduce((s, t) => s + (t.estH || 0), 0).toFixed(1)),
              Passées: parseFloat(dt.reduce((s, t) => s + (t.passedH || 0), 0).toFixed(1)),
              color: d.color,
            };
          });

          // Temperature line chart (journal over time)
          const tempLine = [...journal]
            .filter(j => j.type === "📝 Note")
            .sort((a, b) => a.date.localeCompare(b.date))
            .filter(j => deptFilter === "all" || j.dept === deptFilter)
            .map(j => ({
              date: j.date, // full YYYY-MM-DD for aggregation
              temp: j.temp,
              emoji: getTempEmoji(j.temp),
            }));

          // Pie: task status breakdown
          const pieData = [
            { name: "Terminé", value: done, color: "#6BBF6B" },
            { name: "En cours", value: inProgress, color: "#4A90D9" },
            { name: "À faire", value: todo, color: "#E8A838" },
            { name: "En retard", value: overdue, color: "#E85555" },
            { name: "Abandonné", value: abandoned, color: "#999" },
          ].filter(d => d.value > 0);

          // Radial: completion dial
          const radialData = [{ name: "Complétion", value: completion, fill: "#5b4ef8" }];

          const chartCard = { background: "#fafafa", border: "1px solid #eee", borderRadius: 12, padding: "20px 20px 10px 20px", marginBottom: 16 };
          const chartTitle = { fontSize: 13, fontWeight: 600, color: "#444", marginBottom: 16 };

          const CustomTooltip = ({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            return (
              <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: "8px 12px", fontSize: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 4, color: "#222" }}>{label}</div>
                {payload.map(p => <div key={p.name} style={{ color: p.color }}>{p.name}: {p.value}</div>)}
              </div>
            );
          };

          // Satisfaction score
          const avgScore = tempLine.length
            ? (tempLine.reduce((s, t) => s + t.temp, 0) / tempLine.length)
            : null;
          const avgScoreRounded = avgScore !== null ? Math.round(avgScore * 10) / 10 : null;
          const avgScoreEmoji = avgScore !== null ? getTempEmoji(Math.round(avgScore)) : "-";

          return (
            <div>
              <div style={{ ...s.sectionTitle, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>DASHBOARD - {deptFilter === "all" ? "TOUS DÉPARTEMENTS" : DEPTS.find(d => d.id === deptFilter)?.label.toUpperCase()}</span>
                <button style={s.btn("ghost")} onClick={printDashboard}>🖨️ Exporter PDF</button>
              </div>

              {/* Row 0: Satisfaction Score - compact */}
              <div style={{ ...chartCard, display: "flex", alignItems: "center", gap: 20, padding: "18px 24px", marginBottom: 16 }}>
                <div style={{ fontSize: 48 }}>{avgScoreEmoji}</div>
                <div>
                  <div style={chartTitle}>📊 1. Score de satisfaction</div>
                  <div style={{ fontSize: 32, fontWeight: 800, color: "#5b4ef8" }}>{avgScoreRounded !== null ? `${avgScoreRounded}/10` : "-"}</div>
                  <div style={{ fontSize: 12, color: "#aaa" }}>{tempLine.length} entrée{tempLine.length > 1 ? "s" : ""} journal</div>
                </div>
              </div>

              {/* Velocity chart: tasks created vs completed */}
              {(() => {
                const getCreatedDate = (t) => t.createdDate || t.due || null;
                // Filter tasks by velocity filters
                let vTasks = tasks;
                if (veloDept !== "all") vTasks = vTasks.filter(t => t.dept === veloDept);
                if (veloProject !== "all") vTasks = vTasks.filter(t => t.project === veloProject);
                // Build date map
                const dateMap = {};
                vTasks.forEach(t => {
                  const cd = getCreatedDate(t);
                  if (cd) { dateMap[cd] = dateMap[cd] || { date: cd, created: 0, completed: 0, abandoned: 0 }; dateMap[cd].created++; }
                  // Use completedDate, or fallback to due/today for completed tasks
                  const doneDate = t.status === "Terminé" ? (t.completedDate || t.due || todayStr) : t.completedDate;
                  if (doneDate) { dateMap[doneDate] = dateMap[doneDate] || { date: doneDate, created: 0, completed: 0, abandoned: 0 }; dateMap[doneDate].completed++; }
                  // Use abandonedDate for abandoned tasks, fallback to createdDate for old tasks without abandonedDate
                  if (t.status === "Abandonné") {
                    const abandonDate = t.abandonedDate || t.createdDate || todayStr;
                    dateMap[abandonDate] = dateMap[abandonDate] || { date: abandonDate, created: 0, completed: 0, abandoned: 0 };
                    dateMap[abandonDate].abandoned++;
                  }
                });
                let veloDataRaw = Object.values(dateMap).filter(d => d.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));
                
                // Filter by date range (only for "daily" period)
                if (veloPeriod === "daily" && veloDateRange !== "all") {
                  const daysBack = parseInt(veloDateRange);
                  const cutoffDate = new Date();
                  cutoffDate.setDate(cutoffDate.getDate() - daysBack);
                  const cutoffStr = cutoffDate.toISOString().split('T')[0];
                  veloDataRaw = veloDataRaw.filter(d => d.date >= cutoffStr);
                }
                
                const veloData = aggregateByPeriod(veloDataRaw, veloPeriod, ["created", "completed", "abandoned"], "sum");
                const selectStyle = { padding: "4px 8px", borderRadius: 6, border: "1px solid #e0e0e0", fontSize: 12, background: "#fff", color: "#333" };
                const toggleStyle = (active) => ({ padding: "4px 10px", borderRadius: 6, border: "1px solid " + (active ? "#5b4ef8" : "#e0e0e0"), background: active ? "#5b4ef8" : "#fff", color: active ? "#fff" : "#666", fontSize: 11, cursor: "pointer", fontWeight: active ? 600 : 400 });
                return (<>
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={chartTitle}>📈 2. Vélocité - Tâches créées vs complétées</div>
                        <div style={{ display: "flex", gap: 4 }}>
                          {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                            <button key={k} style={toggleStyle(veloPeriod === k)} onClick={() => setVeloPeriod(k)}>{l}</button>
                          ))}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        {veloPeriod === "daily" && (
                          <select value={veloDateRange} onChange={e => setVeloDateRange(e.target.value)} style={selectStyle}>
                            <option value="7">7 derniers jours</option>
                            <option value="14">14 derniers jours</option>
                            <option value="30">30 derniers jours</option>
                            <option value="all">Tout</option>
                          </select>
                        )}
                        <select value={veloDept} onChange={e => setVeloDept(e.target.value)} style={selectStyle}>
                          <option value="all">Tous départements</option>
                          {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                        </select>
                        <select value={veloProject} onChange={e => setVeloProject(e.target.value)} style={selectStyle}>
                          <option value="all">Tous projets</option>
                          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        
                        {/* Statuts checkboxes */}
                        <div style={{ display: "flex", gap: 8, marginLeft: 8, paddingLeft: 8, borderLeft: "1px solid #e0e0e0" }}>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={veloShowCreated}
                              onChange={e => setVeloShowCreated(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Créées
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={veloShowCompleted}
                              onChange={e => setVeloShowCompleted(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Complétées
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={veloShowAbandoned}
                              onChange={e => setVeloShowAbandoned(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Abandonnées
                          </label>
                        </div>
                      </div>
                    </div>
                    {veloData.length < 1
                      ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Pas assez de données pour afficher la vélocité.</div>
                      : <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={veloData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} tickFormatter={d => d.length > 7 ? d.slice(5) : d} />
                          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} />
                          <Tooltip />
                          <Legend />
                          {veloShowCreated && <Line type="monotone" dataKey="created" name="Créées" stroke="#4A90D9" strokeWidth={2.5} dot={{ fill: "#4A90D9", r: 4 }} />}
                          {veloShowCompleted && <Line type="monotone" dataKey="completed" name="Complétées" stroke="#6BBF6B" strokeWidth={2.5} dot={{ fill: "#6BBF6B", r: 4 }} />}
                          {veloShowAbandoned && <Line type="monotone" dataKey="abandoned" name="Abandonnées" stroke="#E85555" strokeWidth={2.5} dot={{ fill: "#E85555", r: 4 }} />}
                        </LineChart>
                      </ResponsiveContainer>
                    }
                  </div>

                  {/* Chart 2.1: Fréquence des saisies */}
                  {(() => {
                    // Count only Notes with temperature (type = "📝 Note")
                    const notesWithTemp = journal.filter(j => j.type === "📝 Note");
                    
                    // Build date map (count entries per date)
                    const freqMap = {};
                    notesWithTemp.forEach(j => {
                      if (!freqMap[j.date]) freqMap[j.date] = 0;
                      freqMap[j.date]++;
                    });
                    
                    let freqDataRaw = Object.keys(freqMap).map(date => ({
                      date,
                      count: freqMap[date]
                    })).sort((a, b) => a.date.localeCompare(b.date));
                    
                    // Apply date range filter (only for daily)
                    if (freqPeriod === "daily" && freqDateRange !== "all") {
                      const days = parseInt(freqDateRange);
                      const cutoffDate = new Date();
                      cutoffDate.setDate(cutoffDate.getDate() - days);
                      const cutoffStr = cutoffDate.toISOString().split('T')[0];
                      freqDataRaw = freqDataRaw.filter(d => d.date >= cutoffStr);
                    }
                    
                    const freqData = aggregateByPeriod(freqDataRaw, freqPeriod, ["count"], "sum");
                    const selectStyle = { padding: "4px 8px", borderRadius: 6, border: "1px solid #e0e0e0", fontSize: 12, background: "#fff", color: "#333" };
                    const toggleStyle = (active) => ({ padding: "4px 10px", borderRadius: 6, border: "1px solid " + (active ? "#5b4ef8" : "#e0e0e0"), background: active ? "#5b4ef8" : "#fff", color: active ? "#fff" : "#666", fontSize: 11, cursor: "pointer", fontWeight: active ? 600 : 400 });
                    
                    return (
                      <div style={{ ...chartCard, marginBottom: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div style={chartTitle}>📊 2.1. Fréquence des saisies journal (notes)</div>
                            <div style={{ display: "flex", gap: 4 }}>
                              {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                                <button key={k} style={toggleStyle(freqPeriod === k)} onClick={() => setFreqPeriod(k)}>{l}</button>
                              ))}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            {freqPeriod === "daily" && (
                              <select value={freqDateRange} onChange={e => setFreqDateRange(e.target.value)} style={selectStyle}>
                                <option value="7">7 derniers jours</option>
                                <option value="14">14 derniers jours</option>
                                <option value="30">30 derniers jours</option>
                                <option value="all">Tous</option>
                              </select>
                            )}
                          </div>
                        </div>
                        {freqData.length < 1
                          ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Pas de saisies à afficher.</div>
                          : <ResponsiveContainer width="100%" height={220}>
                            <LineChart data={freqData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} tickFormatter={d => d.length > 7 ? d.slice(5) : d} />
                              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} />
                              <Tooltip />
                              <Legend />
                              <Line type="monotone" dataKey="count" name="Saisies" stroke="#5b4ef8" strokeWidth={2.5} dot={{ fill: "#5b4ef8", r: 4 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        }
                      </div>
                    );
                  })()}

                  {/* Satisfaction trend - full width */}
                  {(() => {
                    // Build tempLine with independent dept filter (not using global deptFilter)
                    let tempLineForSat = [...journal]
                      .filter(j => j.type === "📝 Note")
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .filter(j => satDeptFilter === "all" || j.dept === satDeptFilter)
                      .map(j => ({
                        date: j.date,
                        temp: j.temp,
                        emoji: getTempEmoji(j.temp),
                      }));

                    let filteredTempLine = [...tempLineForSat];
                    
                    // Filter by date range (only for "daily" period)
                    if (satPeriod === "daily" && satDateRange !== "all") {
                      const daysBack = parseInt(satDateRange);
                      const cutoffDate = new Date();
                      cutoffDate.setDate(cutoffDate.getDate() - daysBack);
                      const cutoffStr = cutoffDate.toISOString().split('T')[0];
                      filteredTempLine = filteredTempLine.filter(d => d.date >= cutoffStr);
                    }
                    
                    const satData = aggregateByPeriod(filteredTempLine, satPeriod, ["temp"], "avg");
                    const toggleStyle2 = (active) => ({ padding: "4px 10px", borderRadius: 6, border: "1px solid " + (active ? "#5b4ef8" : "#e0e0e0"), background: active ? "#5b4ef8" : "#fff", color: active ? "#fff" : "#666", fontSize: 11, cursor: "pointer", fontWeight: active ? 600 : 400 });
                    return (
                      <div style={{ ...chartCard, marginBottom: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                            <div style={chartTitle}>📉 3. Tendance satisfaction 💀 → 🚀</div>
                            
                            {/* Department filter */}
                            <select value={satDeptFilter} onChange={e => setSatDeptFilter(e.target.value)} style={selectStyle}>
                              <option value="all">Tous départements</option>
                              {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                            </select>
                            
                            {/* Period buttons */}
                            <div style={{ display: "flex", gap: 4 }}>
                              {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                                <button key={k} style={toggleStyle2(satPeriod === k)} onClick={() => setSatPeriod(k)}>{l}</button>
                              ))}
                            </div>
                          </div>
                          
                          {/* Date range filter (only for daily) */}
                          {satPeriod === "daily" && (
                            <select value={satDateRange} onChange={e => setSatDateRange(e.target.value)} style={selectStyle}>
                              <option value="7">7 derniers jours</option>
                              <option value="14">14 derniers jours</option>
                              <option value="30">30 derniers jours</option>
                              <option value="all">Tout</option>
                            </select>
                          )}
                        </div>
                        {satData.length < 1
                          ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Pas assez d'entrées journal pour afficher la tendance.</div>
                          : <ResponsiveContainer width="100%" height={220}>
                            <LineChart data={satData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} tickFormatter={d => d.length > 7 ? d.slice(5) : d} />
                              <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }}
                                tickFormatter={v => getTempEmoji(v)} />
                              <Tooltip formatter={(val) => [getTempEmoji(Math.round(val)) + " " + val + "/10", "Satisfaction"]} labelFormatter={l => `${satPeriod === "daily" ? "Date" : satPeriod === "weekly" ? "Semaine du" : "Mois"}: ${l}`} />
                              <Line type="monotone" dataKey="temp" stroke="#5b4ef8" strokeWidth={2.5} dot={{ fill: "#5b4ef8", r: 4 }} activeDot={{ r: 6 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        }
                      </div>
                    );
                  })()}

                  {/* Habit tracking - logs per habit over time */}
                  {(() => {
                    if (!habits.length) return null;

                    // Build time series: each date has a score per habit
                    // +1 for completed, -1 for failed (completed=false), 0 for missing days
                    const dateMap = {};
                    const habitColors = ["#4A90D9", "#E8A838", "#6BBF6B", "#B07FE8", "#E85555", "#5b4ef8", "#FF6B9D", "#4ECDC4"];

                    // Get all unique habit names
                    const habitNames = [...new Set(habits.map(h => h.name))];

                    // Initialize visibleHabits if needed (on first render of this section)
                    if (habitNames.length > 0 && Object.keys(visibleHabits).length === 0) {
                      const initial = {};
                      habitNames.forEach(name => { initial[name] = false; }); // Default: all unchecked
                      setVisibleHabits(initial);
                    }

                    // Toggle habit visibility
                    const toggleHabit = (name) => {
                      setVisibleHabits(prev => ({ ...prev, [name]: !prev[name] }));
                    };

                    // Process all logs
                    habitLogs.forEach(log => {
                      const date = log.logged_at.split('T')[0]; // YYYY-MM-DD
                      if (!dateMap[date]) {
                        dateMap[date] = { date };
                        // Initialize all habits to 0 for this date
                        habitNames.forEach(name => { dateMap[date][name] = 0; });
                      }
                      const habit = habits.find(h => h.id === log.habit_id);
                      if (habit) {
                        const key = habit.name;
                        // +1 for completed, -1 for failed
                        dateMap[date][key] += log.completed ? 1 : -1;
                      }
                    });

                    // Fill in missing dates with zeros
                    const dates = Object.keys(dateMap).sort();
                    if (dates.length > 0) {
                      const startDate = new Date(dates[0]);
                      const endDate = new Date(dates[dates.length - 1]);
                      const currentDate = new Date(startDate);

                      while (currentDate <= endDate) {
                        const dateStr = currentDate.toISOString().split('T')[0];
                        if (!dateMap[dateStr]) {
                          dateMap[dateStr] = { date: dateStr };
                          habitNames.forEach(name => { dateMap[dateStr][name] = 0; });
                        }
                        currentDate.setDate(currentDate.getDate() + 1);
                      }
                    }

                    let habitTrackingData = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));
                    if (!habitTrackingData.length) return null;

                    // Filter by date range (only for "daily" period)
                    if (habitPeriod === "daily" && habitDateRange !== "all") {
                      const daysBack = parseInt(habitDateRange);
                      const cutoffDate = new Date();
                      cutoffDate.setDate(cutoffDate.getDate() - daysBack);
                      const cutoffStr = cutoffDate.toISOString().split('T')[0];
                      habitTrackingData = habitTrackingData.filter(d => d.date >= cutoffStr);
                    }

                    // Aggregate habit data by period
                    const habitDataAggregated = habitTrackingData.length > 0
                      ? aggregateByPeriod(habitTrackingData, habitPeriod, habitNames, "sum")
                      : [];

                    return (
                      <div style={{ ...chartCard, marginBottom: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div style={chartTitle}>🎯 4. Suivi des habitudes</div>
                            <div style={{ display: "flex", gap: 4 }}>
                              {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                                <button key={k} style={toggleStyle(habitPeriod === k)} onClick={() => setHabitPeriod(k)}>{l}</button>
                              ))}
                            </div>
                          </div>
                          {habitPeriod === "daily" && (
                            <select value={habitDateRange} onChange={e => setHabitDateRange(e.target.value)} style={selectStyle}>
                              <option value="7">7 derniers jours</option>
                              <option value="14">14 derniers jours</option>
                              <option value="30">30 derniers jours</option>
                              <option value="all">Tout</option>
                            </select>
                          )}
                        </div>

                        {/* Habit filter checkboxes */}
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, paddingBottom: 12, borderBottom: "1px solid #f0f0f0" }}>
                          {habitNames.map((name, i) => {
                            const color = habitColors[i % habitColors.length];
                            const isVisible = visibleHabits[name];
                            return (
                              <label
                                key={name}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "6px 10px",
                                  borderRadius: 6,
                                  border: `1px solid ${isVisible ? color : "#e0e0e0"}`,
                                  background: isVisible ? color + "15" : "#fff",
                                  cursor: "pointer",
                                  fontSize: 11,
                                  fontWeight: isVisible ? 600 : 400,
                                  color: isVisible ? "#333" : "#999",
                                  transition: "all 0.2s ease"
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isVisible}
                                  onChange={() => toggleHabit(name)}
                                  style={{ cursor: "pointer" }}
                                />
                                <div style={{ width: 12, height: 12, borderRadius: 2, background: color, opacity: isVisible ? 1 : 0.3 }} />
                                <span>{name}</span>
                              </label>
                            );
                          })}
                        </div>

                        <ResponsiveContainer width="100%" height={240}>
                          <LineChart data={habitDataAggregated}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} tickFormatter={d => d.slice(5)} />
                            <YAxis allowDecimals={false} domain={['auto', 'auto']} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} />
                            <Tooltip formatter={(val, name) => [`${val > 0 ? '+' : ''}${val}`, name]} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            {habitNames.filter(name => visibleHabits[name]).map((name, i) => {
                              const originalIndex = habitNames.indexOf(name);
                              return (
                                <Line
                                  key={name}
                                  type="monotone"
                                  dataKey={name}
                                  stroke={habitColors[originalIndex % habitColors.length]}
                                  strokeWidth={2}
                                  dot={{ r: 3 }}
                                  activeDot={{ r: 5 }}
                                />
                              );
                            })}
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    );
                  })()}
                </>);
              })()}

              {/* Project milestones progress */}
              {(() => {
                // Get projects with milestones (filtered by status)
                const projectsWithMilestones = projects.filter(p => {
                  const pms = getProjectMilestones(p.id, projectMilestones);
                  const hasStatus = projectProgressStatusFilter === "all" ? true : p.status === projectProgressStatusFilter;
                  return pms.length > 0 && hasStatus;
                });
                
                // Always show the chart container with filter
                const showEmptyMessage = projectsWithMilestones.length === 0;
                
                // Calculate progress for each project
                const projectProgress = projectsWithMilestones.map(p => {
                  const pms = getProjectMilestones(p.id, projectMilestones);
                  const completed = pms.filter(isMilestoneComplete).length;
                  const progress = Math.round((completed / pms.length) * 100);
                  
                  return {
                    id: p.id,
                    name: p.name,
                    total: pms.length,
                    completed,
                    progress,
                    color: getDeptColor(p.dept),
                    dept: DEPTS.find(d => d.id === p.dept),
                  };
                }).sort((a, b) => b.progress - a.progress); // Sort by progress descending
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                      <div style={chartTitle}>📊 5. Progression des projets (milestones)</div>
                      <select 
                        value={projectProgressStatusFilter} 
                        onChange={e => setProjectProgressStatusFilter(e.target.value)} 
                        style={selectStyle}
                      >
                        <option value="all">Tous statuts</option>
                        {PROJECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                    {showEmptyMessage ? (
                      <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>
                        Aucun projet avec milestones pour ce statut.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {projectProgress.map((p) => (
                        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          {/* Project name - clickable */}
                          <div 
                            style={{ 
                              minWidth: 200, 
                              maxWidth: 200,
                              cursor: "pointer"
                            }}
                            onClick={() => openModal("project", projects.find(proj => proj.id === p.id))}
                          >
                            <div style={{ fontSize: 12, fontWeight: 600, color: "#5b4ef8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {p.dept && <span style={{ marginRight: 4 }}>{p.dept.icon}</span>}
                              {p.name}
                            </div>
                            <div style={{ fontSize: 10, color: "#888" }}>{p.completed}/{p.total} milestones</div>
                          </div>
                          
                          {/* Progress bar */}
                          <div style={{ flex: 1, position: "relative" }}>
                            <div style={{ background: "#f0f0f0", borderRadius: 6, height: 24, position: "relative", overflow: "hidden" }}>
                              <div 
                                style={{ 
                                  width: `${p.progress}%`, 
                                  height: "100%", 
                                  background: p.color, 
                                  borderRadius: 6, 
                                  transition: "width 0.3s ease" 
                                }} 
                              />
                            </div>
                          </div>
                          
                          {/* Percentage */}
                          <div style={{ minWidth: 50, textAlign: "right", fontSize: 13, fontWeight: 700, color: p.progress >= 100 ? "#6BBF6B" : "#5b4ef8" }}>
                            {p.progress}%
                          </div>
                        </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Projects created over time */}
              {(() => {
                // Filter projects by department only
                let filteredProjects = projects;
                if (projectCreatedDept !== "all") filteredProjects = filteredProjects.filter(p => p.dept === projectCreatedDept);
                
                // Build date map (use startDate or createdDate for created; completedDate/endDate for completed; abandonedDate for abandoned)
                const dateMap = {};
                filteredProjects.forEach(p => {
                  const createdDate = p.startDate || p.createdDate || todayStr;
                  if (createdDate) {
                    dateMap[createdDate] = dateMap[createdDate] || { date: createdDate, created: 0, completed: 0, abandoned: 0 };
                    dateMap[createdDate].created++;
                  }
                  // For completed projects: use actual_completion_date, or endDate, or today as fallback
                  if (p.status === "Terminé") {
                    const completedDate = p.actual_completion_date || p.endDate || todayStr;
                    dateMap[completedDate] = dateMap[completedDate] || { date: completedDate, created: 0, completed: 0, abandoned: 0 };
                    dateMap[completedDate].completed++;
                  }
                  // For abandoned projects: use abandonedDate, or endDate, or today as fallback
                  if (p.status === "Abandonné") {
                    const abandonedDate = p.abandonedDate || p.endDate || todayStr;
                    dateMap[abandonedDate] = dateMap[abandonedDate] || { date: abandonedDate, created: 0, completed: 0, abandoned: 0 };
                    dateMap[abandonedDate].abandoned++;
                  }
                });
                
                const projectDataRaw = Object.values(dateMap)
                  .sort((a, b) => a.date.localeCompare(b.date));
                
                const projectData = aggregateByPeriod(projectDataRaw, projectCreatedPeriod, ["created", "completed", "abandoned"], "sum");
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={chartTitle}>📈 6. Projets créés au fil du temps</div>
                        <div style={{ display: "flex", gap: 4 }}>
                          {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                            <button key={k} style={toggleStyle(projectCreatedPeriod === k)} onClick={() => setProjectCreatedPeriod(k)}>{l}</button>
                          ))}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <select value={projectCreatedDept} onChange={e => setProjectCreatedDept(e.target.value)} style={selectStyle}>
                          <option value="all">Tous départements</option>
                          {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                        </select>
                        
                        {/* Statuts checkboxes */}
                        <div style={{ display: "flex", gap: 8, marginLeft: 8, paddingLeft: 8, borderLeft: "1px solid #e0e0e0" }}>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={projectShowCreated}
                              onChange={e => setProjectShowCreated(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Créés
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={projectShowCompleted}
                              onChange={e => setProjectShowCompleted(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Terminés
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, cursor: "pointer" }}>
                            <input 
                              type="checkbox" 
                              checked={projectShowAbandoned}
                              onChange={e => setProjectShowAbandoned(e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Abandonnés
                          </label>
                        </div>
                      </div>
                    </div>
                    {projectData.length < 1
                      ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Pas de projets à afficher.</div>
                      : <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={projectData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} tickFormatter={d => d.length > 7 ? d.slice(5) : d} />
                          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Legend />
                          {projectShowCreated && <Line type="monotone" dataKey="created" name="Créés" stroke="#5b4ef8" strokeWidth={2.5} dot={{ fill: "#5b4ef8", r: 4 }} />}
                          {projectShowCompleted && <Line type="monotone" dataKey="completed" name="Terminés" stroke="#6BBF6B" strokeWidth={2.5} dot={{ fill: "#6BBF6B", r: 4 }} />}
                          {projectShowAbandoned && <Line type="monotone" dataKey="abandoned" name="Abandonnés" stroke="#E85555" strokeWidth={2.5} dot={{ fill: "#E85555", r: 4 }} />}
                        </LineChart>
                      </ResponsiveContainer>
                    }
                  </div>
                );
              })()}

              {/* Project pie charts: by status and by department */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                
                {/* Pie: projects by department */}
                {(() => {
                  let filtered = projectPieDept === "all" ? projects : projects.filter(p => p.status === projectPieDept);
                  
                  const pieByDept = DEPTS.map(dept => ({
                    name: `${dept.icon} ${dept.label}`,
                    value: filtered.filter(p => p.dept === dept.id).length,
                    color: dept.color,
                  })).filter(d => d.value > 0);
                  
                  return (
                    <div style={chartCard}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <div style={chartTitle}>🥧 7. Projets par département</div>
                        <select value={projectPieDept} onChange={e => setProjectPieDept(e.target.value)} style={selectStyle}>
                          <option value="all">Tous statuts</option>
                          {PROJECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      {pieByDept.length === 0
                        ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Aucun projet</div>
                        : <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie data={pieByDept} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(entry) => `${entry.name} (${entry.value})`}>
                              {pieByDept.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      }
                    </div>
                  );
                })()}
                
                {/* Pie: projects by status */}
                {(() => {
                  let filtered = projectPieStatus === "all" ? projects : projects.filter(p => p.dept === projectPieStatus);
                  
                  const pieByStatus = PROJECT_STATUSES.map(status => ({
                    name: status,
                    value: filtered.filter(p => p.status === status).length,
                    color: PROJECT_STATUS_COLOR[status],
                  })).filter(d => d.value > 0);
                  
                  return (
                    <div style={chartCard}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <div style={chartTitle}>🥧 8. Projets par statut</div>
                        <select value={projectPieStatus} onChange={e => setProjectPieStatus(e.target.value)} style={selectStyle}>
                          <option value="all">Tous depts</option>
                          {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                        </select>
                      </div>
                      {pieByStatus.length === 0
                        ? <div style={{ textAlign: "center", color: "#aaa", fontSize: 13, padding: "40px 0" }}>Aucun projet</div>
                        : <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie data={pieByStatus} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(entry) => `${entry.name} (${entry.value})`}>
                              {pieByStatus.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      }
                    </div>
                  );
                })()}
                
              </div>

              {/* Project Status Distribution (All Time) */}
              {(() => {
                const statusCounts = {};
                PROJECT_STATUSES.forEach(s => { statusCounts[s] = 0; });
                projects.forEach(p => {
                  if (statusCounts[p.status] !== undefined) statusCounts[p.status]++;
                });
                
                const total = projects.length;
                if (total === 0) return null;
                
                const completed = statusCounts["Terminé"] || 0;
                const abandoned = statusCounts["Abandonné"] || 0;
                const completionRate = Math.round((completed / total) * 100);
                const abandonRate = Math.round((abandoned / total) * 100);
                
                const statusData = PROJECT_STATUSES.map(status => ({
                  name: status,
                  value: statusCounts[status],
                  color: status === "Terminé" ? "#6BBF6B" : 
                         status === "Abandonné" ? "#E85555" :
                         status === "En cours" ? "#5b4ef8" : "#aaa"
                })).filter(d => d.value > 0);
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={chartTitle}>📊 9. Statuts projets (tous les temps)</div>
                    
                    {/* Summary stats */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '1fr 1fr 1fr', 
                      gap: 12, 
                      marginBottom: 16,
                      padding: 12,
                      background: '#f9f9f9',
                      borderRadius: 8
                    }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>Total projets</div>
                        <div style={{ fontSize: 20, fontWeight: 700, color: '#333' }}>{total}</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>Taux complétion</div>
                        <div style={{ fontSize: 20, fontWeight: 700, color: completionRate >= 40 ? '#6BBF6B' : '#E8A838' }}>
                          {completionRate}%
                        </div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>Taux abandon</div>
                        <div style={{ fontSize: 20, fontWeight: 700, color: abandonRate >= 30 ? '#E85555' : '#E8A838' }}>
                          {abandonRate}%
                        </div>
                      </div>
                    </div>
                    
                    {/* Pie chart */}
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie 
                          data={statusData} 
                          dataKey="value" 
                          nameKey="name" 
                          cx="50%" 
                          cy="50%" 
                          outerRadius={80}
                          label={(entry) => `${entry.name} (${entry.value})`}
                        >
                          {statusData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()}

              {/* Abandoned Projects Over Time */}
              {(() => {
                const abandonedProjects = projects.filter(p => p.status === "Abandonné" && p.abandonedDate);
                
                if (abandonedProjects.length === 0) return null;
                
                // Group by month
                const monthMap = {};
                abandonedProjects.forEach(p => {
                  const month = p.abandonedDate.substring(0, 7); // YYYY-MM
                  monthMap[month] = (monthMap[month] || 0) + 1;
                });
                
                const monthData = Object.keys(monthMap)
                  .sort()
                  .map(month => ({
                    month,
                    count: monthMap[month]
                  }));
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={chartTitle}>📉 10. Projets abandonnés par mois</div>
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={monthData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis />
                        <Tooltip />
                        <Line type="monotone" dataKey="count" stroke="#E85555" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()}

              {/* Abandon Reasons */}
              {(() => {
                const abandonedWithReason = projects.filter(p => p.status === "Abandonné" && p.abandonReason);
                
                if (abandonedWithReason.length === 0) return null;
                
                const reasonMap = {};
                abandonedWithReason.forEach(p => {
                  reasonMap[p.abandonReason] = (reasonMap[p.abandonReason] || 0) + 1;
                });
                
                const reasonData = Object.keys(reasonMap)
                  .map(reason => ({
                    name: reason,
                    value: reasonMap[reason],
                    percent: Math.round((reasonMap[reason] / abandonedWithReason.length) * 100)
                  }))
                  .sort((a, b) => b.value - a.value);
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={chartTitle}>🤔 11. Raisons d'abandon ({abandonedWithReason.length} projets)</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {reasonData.map(r => (
                        <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div style={{ minWidth: 200, fontSize: 13, fontWeight: 600, color: '#333' }}>
                            {r.name}
                          </div>
                          <div style={{ flex: 1, position: 'relative' }}>
                            <div style={{ background: '#f0f0f0', borderRadius: 4, height: 24, overflow: 'hidden' }}>
                              <div style={{ 
                                width: `${r.percent}%`, 
                                height: '100%', 
                                background: '#E85555',
                                transition: 'width 0.3s'
                              }} />
                            </div>
                          </div>
                          <div style={{ minWidth: 80, textAlign: 'right', fontSize: 13, fontWeight: 700, color: '#E85555' }}>
                            {r.value} ({r.percent}%)
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Hours: Estimated vs Actual (Completed Projects) */}
              {(() => {
                const completedProjects = projects.filter(p => p.status === "Terminé");
                
                if (completedProjects.length === 0) return null;
                
                const projectHoursData = completedProjects.map(p => {
                  const actualHours = parseFloat(calculateProjectActualHours(p.id, tasks).toFixed(2));
                  const estHours = parseFloat((p.estHours || 0).toFixed(2));
                  const diff = parseFloat((actualHours - estHours).toFixed(2));
                  const deptData = DEPTS.find(d => d.id === p.dept);
                  
                  return {
                    id: p.id,
                    name: p.name,
                    dept: deptData,
                    estHours,
                    actualHours,
                    diff,
                    diffPercent: estHours > 0 ? Math.round((diff / estHours) * 100) : 0,
                    overBudget: diff > 0
                  };
                }); // Show ALL completed projects (including those without estimates)
                
                if (projectHoursData.length === 0) return null;
                
                // Sort by biggest overrun first
                projectHoursData.sort((a, b) => b.diff - a.diff);
                
                // Calculate overall stats
                const totalEst = parseFloat(projectHoursData.reduce((sum, p) => sum + p.estHours, 0).toFixed(2));
                const totalActual = parseFloat(projectHoursData.reduce((sum, p) => sum + p.actualHours, 0).toFixed(2));
                const totalDiff = parseFloat((totalActual - totalEst).toFixed(2));
                const totalDiffPercent = totalEst > 0 ? Math.round((totalDiff / totalEst) * 100) : 0;
                
                return (
                  <div style={{ ...chartCard, marginBottom: 16 }}>
                    <div style={chartTitle}>⏱️ 12. Heures réelles vs estimées (projets terminés)</div>
                    
                    {/* Overall summary */}
                    <div style={{ 
                      background: totalDiff > 0 ? '#fff5f5' : '#f5fff5', 
                      border: `1px solid ${totalDiff > 0 ? '#ffcccc' : '#ccffcc'}`,
                      borderRadius: 6,
                      padding: 12,
                      marginBottom: 16,
                      display: 'flex',
                      justifyContent: 'space-around',
                      fontSize: 13
                    }}>
                      <div>
                        <div style={{ color: '#666', fontSize: 11 }}>Total estimé</div>
                        <div style={{ fontWeight: 600, color: '#333' }}>{totalEst}h</div>
                      </div>
                      <div>
                        <div style={{ color: '#666', fontSize: 11 }}>Total réel</div>
                        <div style={{ fontWeight: 600, color: '#333' }}>{totalActual}h</div>
                      </div>
                      <div>
                        <div style={{ color: '#666', fontSize: 11 }}>Écart moyen</div>
                        <div style={{ fontWeight: 700, color: totalDiff > 0 ? '#d32f2f' : '#388e3c' }}>
                          {totalDiff > 0 ? '+' : ''}{totalDiff}h ({totalDiffPercent > 0 ? '+' : ''}{totalDiffPercent}%)
                        </div>
                      </div>
                    </div>
                    
                    {/* Individual project bars */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {projectHoursData.map(p => (
                        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {/* Project name - clickable */}
                          <div 
                            style={{ 
                              minWidth: 180, 
                              maxWidth: 180,
                              cursor: 'pointer'
                            }}
                            onClick={() => openModal("project", projects.find(proj => proj.id === p.id))}
                          >
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#5b4ef8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {p.dept && <span style={{ marginRight: 4 }}>{p.dept.icon}</span>}
                              {p.name}
                            </div>
                            <div style={{ fontSize: 10, color: '#888' }}>
                              {p.estHours}h → {p.actualHours}h
                            </div>
                          </div>
                          
                          {/* Bars: estimated (gray) + actual (colored) */}
                          <div style={{ flex: 1, position: 'relative', height: 28 }}>
                            {/* Estimated bar (background) */}
                            <div style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: '100%',
                              background: '#f0f0f0',
                              borderRadius: 4,
                              overflow: 'hidden'
                            }}>
                              {/* Actual bar (overlay) */}
                              <div style={{
                                height: '100%',
                                width: `${Math.min((p.actualHours / Math.max(p.estHours, p.actualHours)) * 100, 100)}%`,
                                background: p.overBudget ? '#d32f2f' : '#388e3c',
                                transition: 'width 0.3s',
                                display: 'flex',
                                alignItems: 'center',
                                paddingLeft: 8,
                                color: 'white',
                                fontSize: 11,
                                fontWeight: 600
                              }}>
                                {p.actualHours > 0 && `${p.actualHours}h`}
                              </div>
                            </div>
                            {/* Estimated marker line */}
                            {p.overBudget && (
                              <div style={{
                                position: 'absolute',
                                top: 0,
                                left: `${(p.estHours / p.actualHours) * 100}%`,
                                width: 2,
                                height: '100%',
                                background: '#999',
                                opacity: 0.5
                              }} />
                            )}
                          </div>
                          
                          {/* Diff */}
                          <div style={{ minWidth: 80, textAlign: 'right' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: p.overBudget ? '#d32f2f' : '#388e3c' }}>
                              {p.diff > 0 ? '+' : ''}{p.diff}h
                            </div>
                            <div style={{ fontSize: 10, color: '#999' }}>
                              {p.diffPercent > 0 ? '+' : ''}{p.diffPercent}%
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Row 1: Dial + Pie + System state */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 0 }}>

                {/* Completion dial */}
                <div style={chartCard}>
                  <div style={chartTitle}>🎯 13. Taux de complétion</div>
                  <div style={{ position: "relative", height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <RadialBarChart cx="50%" cy="80%" innerRadius="70%" outerRadius="100%" startAngle={180} endAngle={0} data={[{ value: 100, fill: "#f0f0f0" }, { value: completion, fill: "#5b4ef8" }]}>
                        <RadialBar dataKey="value" cornerRadius={6} />
                      </RadialBarChart>
                    </ResponsiveContainer>
                    <div style={{ position: "absolute", bottom: 10, left: 0, right: 0, textAlign: "center" }}>
                      <div style={{ fontSize: 32, fontWeight: 700, color: "#5b4ef8" }}>{completion}%</div>
                      <div style={{ fontSize: 11, color: "#aaa" }}>{done} / {ft.length} tâches</div>
                    </div>
                  </div>
                </div>

                {/* Pie: task breakdown */}
                <div style={chartCard}>
                  <div style={chartTitle}>📄 14. Répartition des tâches</div>
                  <div style={{ height: 160, display: "flex", alignItems: "center", gap: 12 }}>
                    <ResponsiveContainer width="60%" height="100%">
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={3}>
                          {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ flex: 1, fontSize: 11 }}>
                      {pieData.map(d => {
                        const handleClick = () => {
                          // Map pie slice names to status filter values
                          const statusMap = {
                            "Terminé": "Terminé",
                            "En cours": "En cours",
                            "À faire": "À faire",
                            "En retard": "overdue", // Special filter for overdue tasks
                            "Abandonné": "Abandonné"
                          };
                          const filterValue = statusMap[d.name];
                          if (filterValue) {
                            setStatusFilter(filterValue);
                            setTab("kanban"); // Switch to Kanban tab
                          }
                        };
                        
                        return (
                          <div 
                            key={d.name} 
                            style={{ 
                              display: "flex", 
                              alignItems: "center", 
                              gap: 6, 
                              marginBottom: 6,
                              cursor: "pointer",
                              padding: "4px 6px",
                              borderRadius: 4,
                              transition: "background 0.2s"
                            }}
                            onClick={handleClick}
                            onMouseEnter={e => e.currentTarget.style.background = "#f0f0f0"}
                            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                            title={`Cliquez pour afficher les tâches "${d.name}"`}
                          >
                            <div style={{ width: 8, height: 8, borderRadius: "50%", background: d.color, flexShrink: 0 }} />
                            <span style={{ color: "#666" }}>{d.name}</span>
                            <span style={{ marginLeft: "auto", fontWeight: 600, color: "#222" }}>{d.value}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* System state */}
                <div style={chartCard}>
                  <div style={chartTitle}>⚙️ 15. État du système</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
                    {[
                      ["Projets actifs", fp.filter(p => p.status === "En cours").length, "#4A90D9"],
                      ["Tâches en cours", inProgress, "#E8A838"],
                      ["En retard", overdue, overdue > 0 ? "#E85555" : "#6BBF6B"],
                      ["Terminées", done, "#6BBF6B"],
                      ["Abandonnées", abandoned, "#999"],
                    ].map(([label, val, color]) => (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#fff", border: "1px solid #eee", borderLeft: `3px solid ${color}`, borderRadius: 8 }}>
                        <span style={{ fontSize: 12, color: "#666" }}>{label}</span>
                        <span style={{ fontSize: 20, fontWeight: 700, color }}>{val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 2: Tasks by dept grouped bar */}
              <div style={{ ...chartCard, marginTop: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <div style={chartTitle}>🏛️ 16. Tâches par département</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                      <button key={k} style={toggleStyle(deptTaskPeriod === k)} onClick={() => setDeptTaskPeriod(k)}>{l}</button>
                    ))}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={tasksByDept} barGap={4} barCategoryGap="30%">
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 16 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="À faire" stackId="a" fill="#E8A83866" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="En cours" stackId="a" fill="#4A90D966" />
                    <Bar dataKey="Terminé" stackId="a" fill="#6BBF6B" />
                    <Bar dataKey="Abandonné" stackId="a" fill="#999" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Row 3: Hours estimated vs actual */}
              <div style={{ ...chartCard, marginTop: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <div style={chartTitle}>⏱️ 17. Heures estimées vs passées par département</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[["daily", "Jour"], ["weekly", "Sem"], ["monthly", "Mois"]].map(([k, l]) => (
                      <button key={k} style={toggleStyle(timePeriod === k)} onClick={() => setTimePeriod(k)}>{l}</button>
                    ))}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={hoursByDept} barGap={6} barCategoryGap="35%">
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 16 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#aaa" }} unit="h" />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="Estimées" fill="#5b4ef833" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Passées" fill="#5b4ef8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })()}


        {/* Abandon Reasons Pie Chart */}
        {tab === "dashboard" && (() => {
          const abandonedTasks = filteredTasks.filter(t => t.status === "Abandonné" && t.abandonReason);
          
          if (abandonedTasks.length === 0) return null;

          // Group by reason
          const reasonCounts = {};
          abandonedTasks.forEach(t => {
            const reason = t.abandonReason || "Non spécifiée";
            reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
          });

          const pieData = Object.entries(reasonCounts)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

          const colors = ["#E85555", "#E8A838", "#4A90D9", "#6BBF6B", "#B07FE8", "#999", "#5b4ef8"];

          return (
            <div style={{ ...chartCard, marginTop: 16 }}>
              <div style={chartTitle}>🔍 18. Raisons d'abandon</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie 
                    data={pieData} 
                    dataKey="value" 
                    nameKey="name" 
                    cx="50%" 
                    cy="50%" 
                    outerRadius={80} 
                    label={(entry) => `${entry.name} (${entry.value})`}
                  >
                    {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ fontSize: 11, color: "#666", textAlign: "center", marginTop: 8 }}>
                Total tâches abandonnées avec raison: {abandonedTasks.length}
              </div>
            </div>
          );
        })()}
        {/* ── JOURNAL ── */}
        {tab === "journal" && (() => {
          let journalList = journal;
          if (journalDeptFilter !== "all") journalList = journalList.filter(j => j.dept === journalDeptFilter);
          if (journalProjectFilter !== "all") journalList = journalList.filter(j => j.project === journalProjectFilter);
          if (journalTypeFilter !== "all") journalList = journalList.filter(j => j.type === journalTypeFilter);
          if (journalScoreFilter !== "all") journalList = journalList.filter(j => j.temp === Number(journalScoreFilter));

          return (
          <div style={{ maxWidth: 680 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-end", marginBottom: 20, flexWrap: "wrap" }}>
              <div>
                <label style={s.label}>Projet</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 160 }} value={journalProjectFilter} onChange={e => setJournalProjectFilter(e.target.value)}>
                  <option value="all">Tous les projets</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{getDeptIcon(p.dept)} {p.name}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Département</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 150 }} value={journalDeptFilter} onChange={e => setJournalDeptFilter(e.target.value)}>
                  <option value="all">Tous</option>
                  {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Type</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 130 }} value={journalTypeFilter} onChange={e => setJournalTypeFilter(e.target.value)}>
                  <option value="all">Tous</option>
                  {["📝 Note", "💡 Idée", "🚧 Obstacle"].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>Score</label>
                <select style={{ ...s.select, marginBottom: 0, minWidth: 100 }} value={journalScoreFilter} onChange={e => setJournalScoreFilter(e.target.value)}>
                  <option value="all">Tous</option>
                  {TEMPS.map(t => <option key={t.score} value={t.score}>{t.emoji} {t.score}</option>)}
                </select>
              </div>
              <div style={{ marginLeft: "auto" }}>
                <button style={s.btn("primary")} onClick={() => openModal("journal", { type: "📝 Note", dept: journalDeptFilter === "all" ? "ops" : journalDeptFilter, priority: "Moyenne" })}>+ Entrée</button>
              </div>
            </div>
            {journalList.map(j => {
              const linkedTask = j.linkedTask ? tasks.find(t => t.id === j.linkedTask) : null;
              return (
                <div key={j.id} style={{ ...s.card, borderLeft: `3px solid ${getDeptColor(j.dept)}`, cursor: "pointer" }}
                  onClick={() => openModal("journal", { ...j })}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                    <div>
                      <span style={{ fontSize: 13, color: "#222" }}>{j.title}</span>
                      <span style={{ marginLeft: 8, fontSize: 14 }}>{getTempEmoji(j.temp)}</span>
                    </div>
                    <span style={{ fontSize: 12, color: "#aaa" }}>{j.date}</span>
                  </div>
                  <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                    <span style={s.tag(getDeptColor(j.dept))}>{getDeptIcon(j.dept)}</span>
                    <span style={s.tag("#555")}>{j.type}</span>
                    {j.priority === "Haute" && <span style={s.tag(PRIO_COLOR.Haute)}>Haute</span>}
                    {linkedTask && <span style={s.tag("#5b4ef8")}>📋 {linkedTask.name}</span>}
                  </div>
                  {j.description && <div style={{ fontSize: 13, color: "#666", lineHeight: 1.5 }}>{j.description}</div>}
                </div>
              );
            })}
          </div>
          );
        })()}

        {/* ── DONNÉES ── */}
        {tab === "data" && (() => {
          const tables = {
            projects: {
              label: "Projets",
              data: projects,
              cols: [
                { key: "id", label: "ID", w: 60, readonly: true },
                { key: "name", label: "Nom", w: 180 },
                { key: "dept", label: "Dept", w: 80, type: "select", options: DEPTS.map(d => ({ value: d.id, label: d.icon + " " + d.label })) },
                { key: "status", label: "Statut", w: 110, type: "select", options: PROJECT_STATUSES.map(s => ({ value: s, label: s })) },
                { key: "focus", label: "Focus", w: 70, type: "select", options: [{ value: false, label: "Non" }, { value: true, label: "🔥 Oui" }] },
                { key: "created_at", label: "Créé le", w: 140, readonly: true },
                { key: "startDate", label: "Début", w: 100, type: "date" },
                { key: "endDate", label: "Fin", w: 100, type: "date" },
                { key: "estHours", label: "H. est.", w: 70, type: "number" },
                { key: "revenue", label: "Revenu €", w: 90, type: "number" },
                { key: "notes", label: "Notes", w: 200 },
              ],
            },
            tasks: {
              label: "Tâches",
              data: tasks,
              cols: [
                { key: "id", label: "ID", w: 60, readonly: true },
                { key: "name", label: "Nom", w: 180 },
                { key: "project", label: "Projet", w: 80, type: "select", options: [{ value: "", label: "-" }, ...projects.map(p => ({ value: p.id, label: p.id }))] },
                { key: "dept", label: "Dept", w: 80, type: "select", options: DEPTS.map(d => ({ value: d.id, label: d.icon })) },
                { key: "status", label: "Statut", w: 100, type: "select", options: STATUSES.map(s => ({ value: s, label: s })) },
                { key: "priority", label: "Priorité", w: 80, type: "select", options: PRIORITIES.map(p => ({ value: p, label: p })) },
                { key: "due", label: "Échéance", w: 100, type: "date" },
                { key: "estH", label: "H. est.", w: 70, type: "number" },
                { key: "passedH", label: "H. réel", w: 70, type: "number" },
                { key: "temp", label: "Temp", w: 60, type: "number" },
                { key: "createdBy", label: "Créé par", w: 90, type: "select", options: [{ value: "user", label: "👤 User" }, { value: "bot", label: "🤖 Bot" }] },
                { key: "notes", label: "Notes", w: 160 },
              ],
            },
            journal: {
              label: "Journal",
              data: journal,
              cols: [
                { key: "id", label: "ID", w: 60, readonly: true },
                { key: "date", label: "Date", w: 100, type: "date" },
                { key: "type", label: "Type", w: 100, type: "select", options: ["📝 Note", "💡 Idée", "🚧 Obstacle"].map(t => ({ value: t, label: t })) },
                { key: "title", label: "Titre", w: 180 },
                { key: "dept", label: "Dept", w: 70, type: "select", options: DEPTS.map(d => ({ value: d.id, label: d.icon })) },
                { key: "temp", label: "Temp", w: 60, type: "number" },
                { key: "priority", label: "Priorité", w: 80, type: "select", options: PRIORITIES.map(p => ({ value: p, label: p })) },
                { key: "description", label: "Description", w: 200 },
                { key: "nextAction", label: "Prochaine action", w: 160 },
              ],
            },
            habits: {
              label: "Habitudes",
              data: habits,
              cols: [
                { key: "id", label: "ID", w: 80, readonly: true },
                { key: "name", label: "Nom", w: 180 },
                { key: "description", label: "Description", w: 200 },
                { key: "department_id", label: "Dept", w: 80, type: "select", options: DEPTS.map(d => ({ value: d.id, label: d.icon + " " + d.label })) },
                { key: "project_id", label: "Projet", w: 80, type: "select", options: [{ value: "", label: "-" }, ...projects.map(p => ({ value: p.id, label: p.id }))] },
                { key: "habit_type", label: "Type", w: 90, type: "select", options: [{ value: "acquire", label: "🟢 Acquérir" }, { value: "eliminate", label: "🔴 Éliminer" }] },
                { key: "icon", label: "Icône", w: 60 },
                { key: "target_frequency", label: "Fréquence", w: 110 },
                { key: "target_days", label: "Jours cible", w: 90, type: "number" },
                { key: "allowed_misses", label: "Ratés permis", w: 100, type: "number" },
                { key: "unit", label: "Unité", w: 70 },
                { key: "target_value", label: "Valeur cible", w: 100, type: "number" },
                { key: "archived", label: "Archivé", w: 70, type: "select", options: [{ value: false, label: "Non" }, { value: true, label: "Oui" }] },
              ],
            },
            habit_logs: {
              label: "Logs habitudes",
              data: habitLogs,
              cols: [
                { key: "id", label: "ID", w: 80, readonly: true },
                { key: "habit_id", label: "Habitude", w: 100, readonly: true },
                { key: "logged_at", label: "Date/Heure", w: 160, readonly: true },
                { key: "completed", label: "Fait", w: 60, type: "select", options: [{ value: true, label: "Oui" }, { value: false, label: "Non" }] },
                { key: "note", label: "Note", w: 200 },
                { key: "value", label: "Valeur", w: 80, type: "number" },
                { key: "time_spent_minutes", label: "Minutes", w: 80, type: "number" },
                { key: "temp", label: "Temp", w: 60, type: "number" },
              ],
            },
          };

          const { data, cols } = tables[dataTab];
          const thStyle = { padding: "8px 10px", fontSize: 11, color: "#aaa", fontWeight: 600, textAlign: "left", borderBottom: "2px solid #eee", whiteSpace: "nowrap", background: "#fafafa" };
          const tdStyle = (editable) => ({ padding: "6px 10px", fontSize: 13, color: "#222", borderBottom: "1px solid #f0f0f0", cursor: editable ? "pointer" : "default", whiteSpace: "nowrap" });

          const CellDisplay = ({ row, col }) => {
            const val = row[col.key];
            const isEditing = editingCell?.table === dataTab && editingCell?.id === row.id && editingCell?.field === col.key;

            if (isEditing) {
              if (col.type === "select") {
                return (
                  <select autoFocus style={{ ...s.select, marginBottom: 0, padding: "3px 6px", fontSize: 12, width: col.w }}
                    value={cellValue}
                    onChange={e => setCellValue(e.target.value)}
                    onBlur={commitEdit}>
                    {col.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                );
              }
              return (
                <input autoFocus type={col.type === "number" ? "number" : col.type === "date" ? "date" : "text"}
                  style={{ ...s.input, marginBottom: 0, padding: "3px 6px", fontSize: 12, width: col.w }}
                  value={cellValue}
                  onChange={e => setCellValue(e.target.value)}
                  onBlur={commitEdit}
                  onKeyDown={e => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditingCell(null); }} />
              );
            }

            // Display value
            let display = val ?? "-";
            if (col.key === "dept") display = getDeptIcon(val) || val;
            if (col.key === "temp") display = getTempEmoji(Number(val));
            if (col.key === "project") display = val || "-";
            if (col.type === "select" && col.options) {
              const opt = col.options.find(o => o.value === val);
              if (opt) display = opt.label;
            }

            return (
              <span onClick={() => !col.readonly && startEdit(dataTab, row.id, col.key, val)}
                style={{ display: "block", minWidth: col.w, color: col.readonly ? "#ccc" : "#222" }}
                title={col.readonly ? "" : "Cliquer pour modifier"}>
                {String(display)}
              </span>
            );
          };

          return (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ display: "flex", gap: 0, background: "#f0f0f0", borderRadius: 8, padding: 3 }}>
                  {Object.entries(tables).map(([key, t]) => (
                    <button key={key}
                      style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: dataTab === key ? "#fff" : "transparent", color: dataTab === key ? "#222" : "#aaa", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif", fontWeight: dataTab === key ? 600 : 400, boxShadow: dataTab === key ? "0 1px 3px #0001" : "none", transition: "all 0.15s" }}
                      onClick={() => { setDataTab(key); setEditingCell(null); setSelectedRows(new Set()); }}>
                      {t.label} <span style={{ color: "#aaa", fontWeight: 400 }}>({t.data.length})</span>
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {selectedRows.size > 0 && (
                    <button style={s.btn("danger")} onClick={async () => {
                      if (window.confirm(`Supprimer ${selectedRows.size} ligne(s) ?`)) {
                        // Delete all from Supabase first
                        for (const id of selectedRows) {
                          await deleteRecord(dataTab, id);
                        }
                        // Then update local state in one batch
                        const idsToDelete = new Set(selectedRows);
                        if (dataTab === "projects") {
                          updateProjects(projects.filter(p => !idsToDelete.has(p.id)));
                        } else if (dataTab === "tasks") {
                          updateTasks(tasks.filter(t => !idsToDelete.has(t.id)));
                        } else if (dataTab === "journal") {
                          updateJournal(journal.filter(j => !idsToDelete.has(j.id)));
                        } else if (dataTab === "habits") {
                          updateHabits(habits.filter(h => !idsToDelete.has(h.id)));
                        } else if (dataTab === "habit_logs") {
                          updateHabitLogs(habitLogs.filter(hl => !idsToDelete.has(hl.id)));
                        }
                        setSelectedRows(new Set());
                      }
                    }}>🗑 Supprimer ({selectedRows.size})</button>
                  )}
                  <button style={s.btn("ghost")} onClick={() => exportCSV(data, `${dataTab}.csv`)}>↓ Export CSV</button>
                  <button style={s.btn("primary")} onClick={() => {
                    if (dataTab === "projects") openModal("project", { status: "Potentiel", dept: "ops", estHours: 0, revenue: 0 });
                    else if (dataTab === "tasks") openModal("task", { status: "À faire", priority: "Moyenne", dept: "ops" });
                    else if (dataTab === "journal") openModal("journal", { type: "📝 Note", dept: "ops", priority: "Moyenne" });
                    else if (dataTab === "habits") openModal("habit", { habit_type: "acquire", target_days: 60, allowed_misses: 0, icon: "✅" });
                    else if (dataTab === "habit_logs") openModal("habitLog", { logged_at: getLocalDateTimeStr(), completed: true });
                  }}>+ Ajouter</button>
                </div>
              </div>

              <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr>
                        <th style={{ ...thStyle, width: 30, textAlign: "center" }}>
                          <input type="checkbox"
                            checked={data.length > 0 && selectedRows.size === data.length}
                            onChange={e => {
                              if (e.target.checked) setSelectedRows(new Set(data.map(r => r.id)));
                              else setSelectedRows(new Set());
                            }} />
                        </th>
                        {cols.map(col => <th key={col.key} style={{ ...thStyle, width: col.w }}>{col.label}</th>)}
                        <th style={{ ...thStyle, width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((row, i) => (
                        <tr key={row.id} style={{ background: selectedRows.has(row.id) ? "#f0eeff" : i % 2 === 0 ? "#fff" : "#fafafa" }}>
                          <td style={{ ...tdStyle(false), textAlign: "center" }}>
                            <input type="checkbox"
                              checked={selectedRows.has(row.id)}
                              onChange={e => {
                                const next = new Set(selectedRows);
                                if (e.target.checked) next.add(row.id);
                                else next.delete(row.id);
                                setSelectedRows(next);
                              }} />
                          </td>
                          {cols.map(col => (
                            <td key={col.key} style={tdStyle(!col.readonly)}>
                              <CellDisplay row={row} col={col} />
                            </td>
                          ))}
                          <td style={{ ...tdStyle(false), textAlign: "center" }}>
                            <button
                              onClick={() => { if (window.confirm("Supprimer cette ligne ?")) deleteRow(dataTab, row.id); }}
                              style={{ background: "none", border: "none", cursor: "pointer", color: "#ddd", fontSize: 16, padding: "0 4px" }}
                              title="Supprimer">×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ padding: "10px 16px", borderTop: "1px solid #f0f0f0", fontSize: 11, color: "#bbb" }}>
                  {data.length} entrée{data.length > 1 ? "s" : ""} · Cliquer une cellule pour modifier · Les modifications sont sauvegardées automatiquement
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {deepLinkError && (
        <div onClick={() => setDeepLinkError(null)} style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, background: "#fff3f3", color: "#b33", border: "1px solid #f0c0c0", borderRadius: 8, padding: "8px 14px", fontSize: 13, boxShadow: "0 2px 8px rgba(0,0,0,0.12)", cursor: "pointer" }}>
          ⚠️ {deepLinkError}
        </div>
      )}

      {/* ── MODAL ── */}
      {showModal && (
        <div style={s.modal} onClick={e => e.target === e.currentTarget && setShowModal(null)}>
          <div style={s.modalBox}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: "#222" }}>
                {showModal === "task" ? (form.id ? "Modifier tâche" : "Nouvelle tâche") :
                 showModal === "journal" ? (form.id ? "Modifier entrée journal" : "Nouvelle entrée journal") :
                 showModal === "project" ? (form.id ? "Modifier projet" : "Nouveau projet") :
                 showModal === "habit" ? (form.id ? "Modifier habitude" : "Nouvelle habitude") :
                 showModal === "habitLog" ? "Logger habitude" : ""}
              </div>
              <button style={{ background: "none", border: "none", color: "#aaa", cursor: "pointer", fontSize: 20 }} onClick={() => setShowModal(null)}>×</button>
            </div>

            {showModal === "task" && (
              <>
                <label style={s.label}>Nom de la tâche</label>
                <input style={s.input} value={form.name || ""} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ce qui doit être fait..." />

                <label style={s.label}>Projet</label>
                <div className="project-dropdown-container" style={{ position: 'relative' }}>
                  <div 
                    style={{
                      ...s.select,
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                    onClick={() => {
                      setTaskProjectDropdownOpen(!taskProjectDropdownOpen);
                      setTaskProjectSearch("");
                    }}
                  >
                    <span>{form.project ? projects.find(p => p.id === form.project)?.name || "- Sans projet -" : "- Sans projet -"}</span>
                    <span style={{ fontSize: 10 }}>▼</span>
                  </div>
                  
                  {taskProjectDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      maxHeight: 300,
                      overflowY: 'auto',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: 6,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                      zIndex: 1000,
                      marginTop: 4
                    }}>
                      {/* Search bar */}
                      <div style={{ padding: 8, borderBottom: '1px solid #eee', position: 'sticky', top: 0, background: '#fff' }}>
                        <input 
                          type="text"
                          placeholder="🔍 Chercher un projet..."
                          value={taskProjectSearch}
                          onChange={e => setTaskProjectSearch(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          style={{
                            width: '100%',
                            padding: '6px 10px',
                            border: '1px solid #ddd',
                            borderRadius: 4,
                            fontSize: 13
                          }}
                          autoFocus
                        />
                      </div>
                      
                      {/* Sans projet option */}
                      <div 
                        style={{
                          padding: '8px 12px',
                          cursor: 'pointer',
                          background: !form.project ? '#f0f0ff' : 'transparent',
                          fontSize: 13
                        }}
                        onClick={() => {
                          setForm({ ...form, project: "" });
                          setTaskProjectDropdownOpen(false);
                          setTaskProjectSearch("");
                        }}
                      >
                        - Sans projet -
                      </div>
                      
                      {/* Project list with department groups */}
                      {(() => {
                        const searchLower = taskProjectSearch.toLowerCase();
                        const filteredProjects = projects.filter(p => 
                          p.name.toLowerCase().includes(searchLower)
                        );
                        
                        if (filteredProjects.length === 0) {
                          return (
                            <div style={{ padding: '12px', textAlign: 'center', color: '#aaa', fontSize: 12 }}>
                              Aucun projet trouvé
                            </div>
                          );
                        }
                        
                        // Group projects by department
                        const groupedByDept = DEPTS.map(dept => ({
                          ...dept,
                          projects: filteredProjects.filter(p => p.dept === dept.id)
                        })).filter(d => d.projects.length > 0);
                        
                        // Projects without valid department
                        const deptIds = DEPTS.map(d => d.id);
                        const projectsWithoutDept = filteredProjects.filter(p => !p.dept || !deptIds.includes(p.dept));
                        
                        return (
                          <>
                            {groupedByDept.map(dept => (
                          <div key={dept.id}>
                            <div style={{
                              padding: '6px 12px',
                              background: '#f8f8f8',
                              fontSize: 11,
                              fontWeight: 600,
                              color: '#666',
                              borderTop: '1px solid #eee'
                            }}>
                              {dept.icon} {dept.label}
                            </div>
                            {dept.projects.map(p => (
                              <div 
                                key={p.id}
                                style={{
                                  padding: '8px 12px',
                                  cursor: 'pointer',
                                  background: form.project === p.id ? '#f0f0ff' : 'transparent',
                                  fontSize: 13,
                                  paddingLeft: 24
                                }}
                                onClick={() => {
                                  setForm({ ...form, project: p.id, dept: p.dept });
                                  setTaskProjectDropdownOpen(false);
                                  setTaskProjectSearch("");
                                }}
                                onMouseEnter={e => e.currentTarget.style.background = form.project === p.id ? '#f0f0ff' : '#fafafa'}
                                onMouseLeave={e => e.currentTarget.style.background = form.project === p.id ? '#f0f0ff' : 'transparent'}
                              >
                                {p.icon || '🔥'} {p.name}
                              </div>
                            ))}
                          </div>
                            ))}
                            
                            {/* Projects without valid department */}
                            {projectsWithoutDept.length > 0 && (
                              <div>
                                <div style={{
                                  padding: '6px 12px',
                                  background: '#f8f8f8',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: '#666',
                                  borderTop: '1px solid #eee'
                                }}>
                                  📎 Autres
                                </div>
                                {projectsWithoutDept.map(p => (
                                  <div 
                                    key={p.id}
                                    style={{
                                      padding: '8px 12px',
                                      cursor: 'pointer',
                                      background: form.project === p.id ? '#f0f0ff' : 'transparent',
                                      fontSize: 13,
                                      paddingLeft: 24
                                    }}
                                    onClick={() => {
                                      setForm({ ...form, project: p.id, dept: p.dept || 'ops' });
                                      setTaskProjectDropdownOpen(false);
                                      setTaskProjectSearch("");
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = form.project === p.id ? '#f0f0ff' : '#fafafa'}
                                    onMouseLeave={e => e.currentTarget.style.background = form.project === p.id ? '#f0f0ff' : 'transparent'}
                                  >
                                    {p.icon || '🔥'} {p.name}
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>

                <label style={s.label}>Milestone (optionnel)</label>
                <select 
                  style={s.select} 
                  value={form.milestone_id || ""} 
                  onChange={e => setForm({ ...form, milestone_id: e.target.value || null })}
                  disabled={!form.project}
                >
                  <option value="">- Aucun milestone -</option>
                  {form.project && getProjectMilestones(form.project, projectMilestones)
                    .sort((a, b) => (a.target_date || '9999').localeCompare(b.target_date || '9999'))
                    .map(m => (
                      <option key={m.id} value={m.id}>
                        {m.label} ({m.type === 'count' ? `${m.current_value || 0}/${m.target_value}` : 
                                   m.type === 'currency' ? `${m.current_value || 0}€/${m.target_value}€` :
                                   `${m.current_value || 0}${m.unit || ''}/${m.target_value}${m.unit || ''}`})
                      </option>
                    ))}
                </select>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Département</label>
                    <select style={s.select} value={form.dept || "ops"} onChange={e => setForm({ ...form, dept: e.target.value })}>
                      {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Statut</label>
                    <select style={s.select} value={form.status || "À faire"} onChange={e => setForm({ ...form, status: e.target.value })}>
                      {STATUSES.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Priorité</label>
                    <select style={s.select} value={form.priority || "Moyenne"} onChange={e => setForm({ ...form, priority: e.target.value })}>
                      {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Échéance</label>
                    <input type="date" style={s.input} value={form.due || ""} onChange={e => setForm({ ...form, due: e.target.value })} />
                  </div>
                </div>

                {/* Date de complétion - only if status = Terminé */}
                {form.status === "Terminé" && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={s.label}>Date de complétion 🎉</label>
                    <input type="date" style={s.input} value={form.completedDate || ""} onChange={e => setForm({ ...form, completedDate: e.target.value })} />
                    <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Date à laquelle la tâche a été terminée</div>
                  </div>
                )}

                {/* Date d'abandon - only if status = Abandonné */}
                {form.status === "Abandonné" && (
                  <>
                    <div style={{ marginBottom: 16 }}>
                      <label style={s.label}>Date d'abandon 🗑️</label>
                      <input type="date" style={s.input} value={form.abandonedDate || ""} onChange={e => setForm({ ...form, abandonedDate: e.target.value })} />
                      <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Date à laquelle la tâche a été abandonnée</div>
                    </div>

                    <div style={{ marginBottom: 16 }}>
                      <label style={s.label}>Raison d'abandon 🔍</label>
                      <select 
                        style={s.input} 
                        value={form.abandonReason && ABANDON_REASONS.find(r => form.abandonReason.startsWith(r.label)) ? form.abandonReason : (form.abandonReason ? "other" : "")} 
                        onChange={e => {
                          const val = e.target.value;
                          if (val === "other") {
                            setForm({ ...form, abandonReason: "" }); // Clear to show text input
                          } else {
                            setForm({ ...form, abandonReason: val });
                          }
                        }}
                      >
                        <option value="">Sélectionner une raison...</option>
                        {ABANDON_REASONS.map(r => <option key={r.id} value={r.label}>{r.label}</option>)}
                      </select>

                      {/* Custom text input if "Autre" selected or custom text exists */}
                      {(form.abandonReason === "" || (form.abandonReason && !ABANDON_REASONS.find(r => r.label === form.abandonReason))) && (
                        <input 
                          type="text" 
                          placeholder="Précisez la raison..."
                          style={{ ...s.input, marginTop: 8 }}
                          value={form.abandonReason || ""}
                          onChange={e => setForm({ ...form, abandonReason: e.target.value })}
                        />
                      )}

                      <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Pourquoi cette tâche a-t-elle été abandonnée ?</div>
                    </div>
                  </>
                )}

                <div style={{ marginBottom: 16 }}>
                  <label style={s.label}>Date de création</label>
                  <input type="date" style={{ ...s.input, background: "#f5f5f5", color: "#888" }} value={form.createdDate || ""} readOnly />
                </div>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Heures estimées</label>
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      style={s.input} 
                      value={form.estH ?? ""} 
                      onChange={e => {
                        const val = e.target.value;
                        setForm({ ...form, estH: val === "" ? null : parseFloat(val) || 0 });
                      }} 
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Heures passées</label>
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      style={s.input} 
                      value={form.passedH ?? ""} 
                      onChange={e => {
                        const val = e.target.value;
                        // Allow empty string during typing, otherwise parse
                        setForm({ ...form, passedH: val === "" ? null : parseFloat(val) || 0 });
                      }} 
                    />
                  </div>
                </div>

                <label style={s.label}>Notes</label>
                <textarea style={{ ...s.input, resize: "vertical", minHeight: 60 }} value={form.notes || ""} onChange={e => setForm({ ...form, notes: e.target.value })} />

                <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    {form.id && <>
                      <button style={s.btnDanger} onClick={() => { if (window.confirm("Supprimer cette tâche ?")) { deleteRow("tasks", form.id); setShowModal(null); } }}>🗑 Supprimer</button>
                      <button style={s.btn("ghost")} onClick={() => setForm({ ...form, id: undefined, name: form.name + " (copie)" })}>📋 Dupliquer</button>
                    </>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={s.btn("ghost")} onClick={() => setShowModal(null)}>Annuler</button>
                    <button style={s.btn("primary")} onClick={saveTask}>Enregistrer</button>
                  </div>
                </div>
              </>
            )}

            {showModal === "project" && (
              <>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "#444", cursor: "pointer", userSelect: "none", marginBottom: 16, padding: "8px 0" }}>
                  <input
                    type="checkbox"
                    checked={form.focus || false}
                    onChange={e => setForm({ ...form, focus: e.target.checked })}
                    style={{ accentColor: "#5b4ef8", width: 18, height: 18, cursor: "pointer" }}
                  />
                  🔥 Projet en focus
                </label>

                <label style={s.label}>Nom du projet</label>
                <input style={s.input} value={form.name || ""} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nom court et descriptif..." />

                <label style={s.label}>Description</label>
                <textarea style={{ ...s.input, resize: "vertical", minHeight: 60 }} value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Pourquoi ce projet existe..." />

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Département *</label>
                    <select 
                      style={{
                        ...s.select,
                        borderColor: !form.dept ? '#E85555' : '#ddd'
                      }} 
                      value={form.dept || ""} 
                      onChange={e => setForm({ ...form, dept: e.target.value })}
                    >
                      <option value="">(Sélectionnez un département)</option>
                      {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                    </select>
                    {!form.dept && <div style={{ color: '#E85555', fontSize: 11, marginTop: 4 }}>⚠️ Obligatoire</div>}
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Statut</label>
                    <select style={s.select} value={form.status || "Potentiel"} onChange={e => setForm({ ...form, status: e.target.value })}>
                      {PROJECT_STATUSES.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  
                  {/* Raison abandon (only if status = Abandonné) */}
                  {form.status === "Abandonné" && (
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Raison abandon</label>
                      <select style={s.select} value={form.abandonReason?.startsWith('Autre:') ? 'Autre' : (form.abandonReason || "")} onChange={e => {
                        if (e.target.value === 'Autre') {
                          setForm({ ...form, abandonReason: 'Autre:' });
                        } else {
                          setForm({ ...form, abandonReason: e.target.value });
                        }
                      }}>
                        <option value="">(Non spécifiée)</option>
                        <option value="Trop ambitieux">Trop ambitieux</option>
                        <option value="Manque de temps">Manque de temps</option>
                        <option value="Plus d'intérêt">Plus d'intérêt</option>
                        <option value="Priorité changée">Priorité changée</option>
                        <option value="Bloqué (matériel/compétence)">Bloqué (matériel/compétence)</option>
                        <option value="Autre">Autre</option>
                      </select>
                    </div>
                  )}
                </div>
                
                {/* Autre raison (text libre) - only if "Autre" selected */}
                {form.status === "Abandonné" && (form.abandonReason === 'Autre:' || form.abandonReason?.startsWith('Autre:')) && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={s.label}>Précisez la raison</label>
                    <input 
                      type="text" 
                      style={s.input} 
                      placeholder="Ex: Pas les bons outils, trop compliqué, etc."
                      value={form.abandonReason?.replace('Autre:', '') || ''} 
                      onChange={e => setForm({ ...form, abandonReason: `Autre:${e.target.value}` })}
                    />
                  </div>
                )}

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Date de début</label>
                    <input type="date" style={s.input} value={form.startDate || ""} onChange={e => setForm({ ...form, startDate: e.target.value })} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Date de fin cible</label>
                    <input type="date" style={s.input} value={form.endDate || ""} onChange={e => setForm({ ...form, endDate: e.target.value })} />
                  </div>
                </div>

                {/* Date de complétion - only if status = Terminé */}
                {form.status === "Terminé" && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={s.label}>Date de complétion 🎉</label>
                    <input type="date" style={s.input} value={form.actual_completion_date || ""} onChange={e => setForm({ ...form, actual_completion_date: e.target.value })} />
                    <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Date à laquelle le projet a été terminé</div>
                  </div>
                )}

                {/* Date d'abandon - only if status = Abandonné */}
                {form.status === "Abandonné" && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={s.label}>Date d'abandon 🗑️</label>
                    <input type="date" style={s.input} value={form.abandonedDate || ""} onChange={e => setForm({ ...form, abandonedDate: e.target.value })} />
                    <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>Date à laquelle le projet a été abandonné</div>
                  </div>
                )}

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Heures estimées</label>
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      style={s.input} 
                      value={form.estHours ?? ""} 
                      onChange={e => {
                        const val = e.target.value;
                        setForm({ ...form, estHours: val === "" ? null : parseFloat(val) || 0 });
                      }} 
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Revenu lié (€)</label>
                    <input type="number" step="100" style={s.input} value={form.revenue || ""} onChange={e => setForm({ ...form, revenue: parseFloat(e.target.value) })} />
                  </div>
                </div>

                {/* Warning if project marked Terminé but no hours recorded */}
                {form.status === "Terminé" && (() => {
                  const actualHours = calculateProjectActualHours(form.id, tasks);
                  
                  if (actualHours === 0) {
                    return (
                      <div style={{ 
                        border: '2px solid #ff9800', 
                        borderRadius: 8, 
                        padding: 12, 
                        marginBottom: 16, 
                        background: '#fff3e0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10
                      }}>
                        <div style={{ fontSize: 24 }}>⚠️</div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#e65100', marginBottom: 4 }}>
                            Attention : Projet marqué "Terminé" mais aucun temps passé
                          </div>
                          <div style={{ fontSize: 12, color: '#666' }}>
                            Veuillez enregistrer le temps passé sur les tâches de ce projet pour finaliser la complétion.
                          </div>
                        </div>
                      </div>
                    );
                  }
                  
                  // Show actual hours comparison if hours were recorded
                  const estHours = form.estHours || 0;
                  const diff = actualHours - estHours;
                  const diffPercent = estHours > 0 ? Math.round((diff / estHours) * 100) : 0;
                  const overBudget = diff > 0;
                  
                  return (
                    <div style={{ 
                      border: `1px solid ${overBudget ? '#ffcccc' : '#ccffcc'}`, 
                      borderRadius: 8, 
                      padding: 12, 
                      marginBottom: 16, 
                      background: overBudget ? '#fff5f5' : '#f5fff5' 
                    }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#444", marginBottom: 8 }}>⏱️ Heures réelles</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>Estimé: {estHours}h</div>
                          <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>Réel: {actualHours}h</div>
                          <div style={{ 
                            fontSize: 13, 
                            fontWeight: 600, 
                            color: overBudget ? '#d32f2f' : '#388e3c' 
                          }}>
                            {diff > 0 ? '+' : ''}{diff}h ({diffPercent > 0 ? '+' : ''}{diffPercent}%)
                          </div>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ 
                            height: 24, 
                            background: '#e8e8e8', 
                            borderRadius: 4, 
                            overflow: 'hidden',
                            position: 'relative'
                          }}>
                            <div style={{ 
                              height: '100%', 
                              width: `${Math.min((actualHours / estHours) * 100, 150)}%`,
                              background: overBudget ? '#d32f2f' : '#388e3c',
                              transition: 'width 0.3s'
                            }} />
                          </div>
                          <div style={{ fontSize: 11, color: '#999', marginTop: 4, textAlign: 'center' }}>
                            {estHours > 0 ? Math.round((actualHours / estHours) * 100) : 0}% du budget
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Metric section */}
                <div style={{ border: "1px solid #e8e8e8", borderRadius: 8, padding: 16, marginBottom: 16, background: "#fafafa" }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#444", marginBottom: 12 }}>📊 Métrique principale (optionnel)</div>

                  <div style={s.row}>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Label</label>
                      <input style={s.input} value={form.metric_label || ""} onChange={e => setForm({ ...form, metric_label: e.target.value })} placeholder="Ex: Poids, Articles fabriqués..." />
                    </div>
                    <div style={{ flex: 0, minWidth: 100 }}>
                      <label style={s.label}>Unité</label>
                      <input style={s.input} value={form.metric_unit || ""} onChange={e => setForm({ ...form, metric_unit: e.target.value })} placeholder="kg, €, #..." />
                    </div>
                  </div>

                  <div style={{ marginBottom: 8 }}>
                    <label style={s.label}>Habitude liée (la valeur actuelle vient de ses logs) — optionnel</label>
                    <select style={s.select} value={form.metric_habit_id || ""} disabled={dbCols.projectHabit === false} onChange={e => setForm({ ...form, metric_habit_id: e.target.value || null })}>
                      <option value="">- Aucune (saisie manuelle) -</option>
                      {habits.filter(h => !h.archived || h.id === form.metric_habit_id).map(h => (
                        <option key={h.id} value={h.id}>{h.icon} {h.name}{h.unit ? ` (${h.unit})` : ""}</option>
                      ))}
                    </select>
                    {dbCols.projectHabit === false && (
                      <div style={{ fontSize: 11, color: "#B26A00", background: "#FFF6E5", borderRadius: 6, padding: "6px 10px", marginTop: 4 }}>
                        ⚠️ Le lien n'est pas encore enregistré : la migration SQL <code>migrations/add_metric_habit_link.sql</code> n'a pas été exécutée dans Supabase.
                      </div>
                    )}
                  </div>

                  <div style={s.row}>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Départ (start)</label>
                      <input type="number" step="0.1" style={s.input} value={form.metric_start !== undefined ? form.metric_start : ""} onChange={e => setForm({ ...form, metric_start: e.target.value ? parseFloat(e.target.value) : null })} placeholder="0" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Objectif (target)</label>
                      <input type="number" step="0.1" style={s.input} value={form.metric_target !== undefined ? form.metric_target : ""} onChange={e => setForm({ ...form, metric_target: e.target.value ? parseFloat(e.target.value) : null })} placeholder="10" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Final (terminé)</label>
                      <input type="number" step="0.1" style={s.input} value={form.metric_final !== undefined ? form.metric_final : ""} onChange={e => setForm({ ...form, metric_final: e.target.value ? parseFloat(e.target.value) : null })} placeholder="8" disabled={form.status !== "Terminé"} />
                    </div>
                  </div>

                  <div style={{ marginBottom: 8 }}>
                    <label style={s.label}>Sens de l'objectif</label>
                    <select style={s.select} value={form.metric_direction || "increase"} disabled={dbCols.projectDirection === false} onChange={e => setForm({ ...form, metric_direction: e.target.value })}>
                      <option value="increase">↑ Augmenter (plus haut = mieux)</option>
                      <option value="decrease">↓ Diminuer (plus bas = mieux, ex. poids)</option>
                    </select>
                    {dbCols.projectDirection === false && (
                      <div style={{ fontSize: 11, color: "#B26A00", background: "#FFF6E5", borderRadius: 6, padding: "6px 10px", marginTop: 4 }}>
                        ⚠️ Le sens n'est pas encore enregistré : la migration SQL <code>migrations/add_metric_direction.sql</code> n'a pas été exécutée dans Supabase.
                      </div>
                    )}
                  </div>

                  {form.metric_habit_id && (() => {
                    const mc = getProjectMetric(form);
                    const hab = habits.find(h => h.id === form.metric_habit_id);
                    const unit = form.metric_unit || hab?.unit || "";
                    return (
                      <div style={{ marginBottom: 8, padding: "8px 12px", background: "#fff", borderRadius: 6, fontSize: 13, color: "#666" }}>
                        {mc.points.length > 0 ? (
                          <>
                            <div style={{ marginBottom: 4 }}>
                              Valeur actuelle : <strong>{mc.value} {unit}</strong> (le {mc.date}) · progression <strong>{metricProgress(form.metric_start, mc.value, form.metric_target, form.metric_direction)}%</strong>
                            </div>
                            <ValueChart points={mc.points} target={form.metric_target} startValue={form.metric_start} unit={unit} height={170} />
                          </>
                        ) : (
                          <span>Aucune valeur enregistrée sur « {hab?.name || "l'habitude"} » pour l'instant. Saisissez une valeur dans le log de l'habitude.</span>
                        )}
                      </div>
                    );
                  })()}

                  {!form.metric_habit_id && form.metric_start !== null && form.metric_target !== null && form.metric_final !== null && (
                    <div style={{ marginTop: 8, padding: "8px 12px", background: "#fff", borderRadius: 6, fontSize: 13, color: "#666" }}>
                      Progress: <strong>{metricProgress(form.metric_start, form.metric_final, form.metric_target, form.metric_direction)}%</strong> atteint
                    </div>
                  )}
                </div>

                {/* Milestones section */}
                <div style={{ border: "1px solid #e8e8e8", borderRadius: 8, padding: 16, marginBottom: 16, background: "#fafafa" }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#444", marginBottom: 12 }}>🎯 Milestones du projet {form.id && `(${getProjectMilestones(form.id, projectMilestones).filter(isMilestoneComplete).length}/${getProjectMilestones(form.id, projectMilestones).length})`}</div>
                  
                  {form.id && getProjectMilestones(form.id, projectMilestones).length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
                      {getProjectMilestones(form.id, projectMilestones).map((m, idx) => {
                        const isComplete = isMilestoneComplete(m);
                        const icon = isComplete ? "✅" : (m.current_value !== null && m.current_value !== undefined ? "⚠️" : "⏳");
                        const progress = m.type === 'currency' 
                          ? (m.current_value !== null ? Math.round((m.current_value / m.target_value) * 100) : 0)
                          : (m.current_value !== null ? metricProgress(m.start_value, m.current_value, m.target_value, m.direction) : 0);
                        
                        return (
                          <div key={m.id} style={{ background: "#fff", border: "1px solid #e0e0e0", borderRadius: 6, padding: 10 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 12, fontWeight: 600, color: "#333" }}>
                                  {icon} {m.label}
                                </div>
                                <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>
                                  {m.type === 'count' && `${m.current_value !== null ? m.current_value : m.start_value}/${m.target_value}${isDecreasing(m.direction) ? " ↓" : ""}`}
                                  {m.type === 'currency' && `${m.current_value !== null ? m.current_value : m.start_value}${m.unit}/${m.target_value}${m.unit}`}
                                  {m.type === 'metric' && `${m.current_value !== null ? m.current_value : m.start_value} → ${m.target_value} ${m.unit}${isDecreasing(m.direction) ? " (plus bas = mieux)" : ""}`}
                                  {m.target_date && ` ● Cible: ${m.target_date}`}
                                  {m.completed_date && ` ✓ ${m.completed_date}`}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 4 }}>
                                <button 
                                  style={{ ...s.btn("ghost"), padding: "2px 6px", fontSize: 11 }} 
                                  onClick={() => {
                                    setForm({ ...form, _editingMilestone: m });
                                  }}
                                >
                                  ✏️
                                </button>
                                <button 
                                  style={{ ...s.btn("ghost"), padding: "2px 6px", fontSize: 11, color: "#E85555" }} 
                                  onClick={async () => {
                                    if (window.confirm(`Supprimer le milestone "${m.label}" ?`)) {
                                      await supabase.from("project_milestones").delete().eq("id", m.id);
                                      setProjectMilestones(projectMilestones.filter(pm => pm.id !== m.id));
                                    }
                                  }}
                                >
                                  🗑
                                </button>
                              </div>
                            </div>
                            <div style={{ background: "#f0f0f0", borderRadius: 4, height: 6, marginTop: 6 }}>
                              <div style={{ width: `${Math.max(0, Math.min(100, progress))}%`, height: "100%", background: isComplete ? "#6BBF6B" : "#5b4ef8", borderRadius: 4, transition: "width 0.3s" }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ textAlign: "center", color: "#aaa", fontSize: 12, padding: "20px 0" }}>
                      {form.id ? "Aucun milestone pour ce projet" : "Enregistrez d'abord le projet pour ajouter des milestones"}
                    </div>
                  )}
                  
                  {form.id && (
                    <button 
                      style={{ ...s.btn("primary"), width: "100%" }} 
                      onClick={() => {
                        setForm({ 
                          ...form, 
                          _editingMilestone: { 
                            id: null, 
                            project_id: form.id, 
                            label: "", 
                            type: "count", 
                            unit: "", 
                            start_value: 0, 
                            target_value: 1, 
                            current_value: null,
                            target_date: "",
                            completed_date: "",
                            order_index: getProjectMilestones(form.id, projectMilestones).length
                          } 
                        });
                      }}
                    >
                      + Ajouter un milestone
                    </button>
                  )}
                  
                  {form._editingMilestone && (
                    <div style={{ marginTop: 16, padding: 12, background: "#fff", border: "2px solid #5b4ef8", borderRadius: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
                        {form._editingMilestone.id ? "✏️ Modifier milestone" : "➕ Nouveau milestone"}
                      </div>
                      
                      <label style={{ ...s.label, marginBottom: 4 }}>Label</label>
                      <input 
                        style={{ ...s.input, marginBottom: 10 }} 
                        value={form._editingMilestone.label} 
                        onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, label: e.target.value } })} 
                        placeholder="Ex: Design plan créé" 
                      />
                      
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Type</label>
                          <select 
                            style={s.select} 
                            value={form._editingMilestone.type} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, type: e.target.value } })}
                          >
                            <option value="count">Count (#)</option>
                            <option value="currency">Currency (€)</option>
                            <option value="metric">Metric (kg, h...)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Unité</label>
                          <input 
                            style={s.input} 
                            value={form._editingMilestone.unit} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, unit: e.target.value } })} 
                            placeholder="€, kg, h..." 
                          />
                        </div>
                      </div>
                      
                      {form._editingMilestone.type !== 'currency' && (
                        <div style={{ marginBottom: 10 }}>
                          <label style={{ ...s.label, marginBottom: 4 }}>Sens de l'objectif</label>
                          <select
                            style={s.select}
                            value={form._editingMilestone.direction || "increase"}
                            disabled={dbCols.milestoneDirection === false}
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, direction: e.target.value } })}
                          >
                            <option value="increase">↑ Augmenter (atteint si actuel ≥ cible)</option>
                            <option value="decrease">↓ Diminuer (atteint si actuel ≤ cible)</option>
                          </select>
                          {dbCols.milestoneDirection === false && (
                            <div style={{ fontSize: 11, color: "#B26A00", background: "#FFF6E5", borderRadius: 6, padding: "6px 10px", marginTop: 4 }}>
                              ⚠️ Le sens n'est pas encore enregistré : la migration SQL <code>migrations/add_metric_direction.sql</code> n'a pas été exécutée dans Supabase.
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Start</label>
                          <input 
                            type="number" 
                            step="0.1" 
                            style={s.input} 
                            value={form._editingMilestone.start_value} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, start_value: parseFloat(e.target.value) || 0 } })} 
                          />
                        </div>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Target</label>
                          <input 
                            type="number" 
                            step="0.1" 
                            style={s.input} 
                            value={form._editingMilestone.target_value} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, target_value: parseFloat(e.target.value) || 1 } })} 
                          />
                        </div>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Current</label>
                          <input 
                            type="number" 
                            step="0.1" 
                            style={s.input} 
                            value={form._editingMilestone.current_value !== null ? form._editingMilestone.current_value : ""} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, current_value: e.target.value ? parseFloat(e.target.value) : null } })} 
                            placeholder="-" 
                          />
                        </div>
                      </div>
                      
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Date cible</label>
                          <input 
                            type="date" 
                            style={s.input} 
                            value={form._editingMilestone.target_date || ""} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, target_date: e.target.value } })} 
                          />
                        </div>
                        <div>
                          <label style={{ ...s.label, marginBottom: 4 }}>Date complétée</label>
                          <input 
                            type="date" 
                            style={s.input} 
                            value={form._editingMilestone.completed_date || ""} 
                            onChange={e => setForm({ ...form, _editingMilestone: { ...form._editingMilestone, completed_date: e.target.value } })} 
                          />
                        </div>
                      </div>
                      
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                        <button 
                          style={s.btn("ghost")} 
                          onClick={() => setForm({ ...form, _editingMilestone: null })}
                        >
                          Annuler
                        </button>
                        <button 
                          style={s.btn("primary")} 
                          onClick={async () => {
                            const m = form._editingMilestone;
                            if (!m.label || !m.target_value) {
                              alert("Label et Target sont obligatoires");
                              return;
                            }
                            
                            const milestone = {
                              id: m.id || `M${Date.now()}`,
                              project_id: m.project_id,
                              label: m.label,
                              type: m.type,
                              unit: m.unit || "",
                              start_value: m.start_value || 0,
                              target_value: m.target_value,
                              current_value: m.current_value,
                              target_date: m.target_date || null,
                              completed_date: m.completed_date || null,
                              order_index: m.order_index || 0,
                              ...(dbCols.milestoneDirection !== false ? { direction: m.type === 'currency' ? 'increase' : (m.direction || 'increase') } : {}),
                            };
                            
                            if (m.id) {
                              await supabase.from("project_milestones").update(milestone).eq("id", m.id);
                              setProjectMilestones(projectMilestones.map(pm => pm.id === m.id ? milestone : pm));
                            } else {
                              await supabase.from("project_milestones").insert([milestone]);
                              setProjectMilestones([...projectMilestones, milestone]);
                            }
                            
                            setForm({ ...form, _editingMilestone: null });
                          }}
                        >
                          {form._editingMilestone.id ? "Mettre à jour" : "Créer"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Tasks grouped by milestones */}
                {form.id && (() => {
                  const projectTasks = tasks.filter(t => t.project === form.id);
                  const unassignedTasks = getUnassignedTasks(form.id, tasks);
                  const projectMs = getProjectMilestones(form.id, projectMilestones);
                  
                  if (projectTasks.length === 0) return null;
                  
                  return (
                    <div style={{ border: "1px solid #e8e8e8", borderRadius: 8, padding: 16, marginBottom: 16, background: "#fafafa" }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#444", marginBottom: 12 }}>
                        📋 Tâches du projet ({projectTasks.filter(t => t.status === "Terminé").length}/{projectTasks.length})
                      </div>
                      
                      {/* Tasks by milestone */}
                      {projectMs.length > 0 && projectMs.map(m => {
                        const milestoneTasks = getMilestoneTasks(m.id, tasks);
                        if (milestoneTasks.length === 0) return null;
                        
                        const taskProgress = getMilestoneTaskProgress(m.id, tasks);
                        
                        return (
                          <div key={m.id} style={{ marginBottom: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: "#5b4ef8", marginBottom: 6 }}>
                              🎯 {m.label} (Tâches: {taskProgress.completed}/{taskProgress.total} = {taskProgress.percentage}%)
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 12 }}>
                              {milestoneTasks.map(t => (
                                <div 
                                  key={t.id} 
                                  style={{ 
                                    fontSize: 11, 
                                    color: t.status === "Terminé" ? "#888" : "#333",
                                    textDecoration: t.status === "Terminé" ? "line-through" : "none",
                                    cursor: "pointer",
                                    padding: "4px 8px",
                                    borderRadius: 4,
                                    background: "#fff",
                                    border: "1px solid #e8e8e8"
                                  }}
                                  onClick={() => openModal("task", t)}
                                >
                                  {STATUS_ICONS[t.status]} {t.name} {t.priority === "Haute" ? "🔥" : ""} {t.due ? `(⏰ ${t.due})` : ""}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      
                      {/* Unassigned tasks */}
                      {unassignedTasks.length > 0 && (
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "#888", marginBottom: 6, marginTop: 12 }}>
                            ⬜ Tâches non assignées ({unassignedTasks.length})
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 12 }}>
                            {unassignedTasks.map(t => (
                              <div 
                                key={t.id} 
                                style={{ 
                                  fontSize: 11, 
                                  color: t.status === "Terminé" ? "#888" : "#333",
                                  textDecoration: t.status === "Terminé" ? "line-through" : "none",
                                  cursor: "pointer",
                                  padding: "4px 8px",
                                  borderRadius: 4,
                                  background: "#fff",
                                  border: "1px solid #e8e8e8"
                                }}
                                onClick={() => openModal("task", t)}
                              >
                                {STATUS_ICONS[t.status]} {t.name} {t.priority === "Haute" ? "🔥" : ""} {t.due ? `(⏰ ${t.due})` : ""}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      <div style={{ fontSize: 10, color: "#aaa", marginTop: 12, fontStyle: "italic" }}>
                        💡 Astuce: Utilisez le dropdown "Milestone" dans le modal tâche pour assigner une tâche à un milestone
                      </div>
                    </div>
                  );
                })()}

                <label style={s.label}>Notes</label>
                <textarea style={{ ...s.input, resize: "vertical", minHeight: 60 }} value={form.notes || ""} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Contexte, blocages, prochaines étapes..." />

                <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", gap: 8 }}>
                    {form.id && <button style={s.btnDanger} onClick={async () => { 
                      if (window.confirm("Supprimer ce projet et toutes ses tâches associées ?")) { 
                        // Delete all tasks linked to this project
                        await supabase.from("tasks").delete().eq("project", form.id);
                        // Delete all milestones linked to this project
                        await supabase.from("project_milestones").delete().eq("project_id", form.id);
                        // Delete the project
                        deleteRow("projects", form.id); 
                        setShowModal(null); 
                      } 
                    }}>🗑 Supprimer</button>}
                    
                    {form.id && <button style={s.btn("secondary")} onClick={async () => {
                      if (window.confirm("Dupliquer ce projet avec toutes ses tâches et milestones ?")) {
                        const timestamp = Date.now();
                        const newProjectId = `P${timestamp}`;
                        
                        // Copy project
                        const newProject = {
                          ...form,
                          id: newProjectId,
                          name: `${form.name} (copie)`,
                          createdDate: getLocalDateStr(),
                          startDate: getLocalDateStr(),
                          endDate: null,
                          completedDate: null
                        };
                        
                        await supabase.from("projects").insert([newProject]);
                        
                        // Copy tasks
                        const { data: projectTasks } = await supabase
                          .from("tasks")
                          .select("*")
                          .eq("project", form.id);
                        
                        if (projectTasks && projectTasks.length > 0) {
                          const newTasks = projectTasks.map((t, index) => ({
                            ...t,
                            id: `T${timestamp}_${index}`,
                            project: newProjectId,
                            createdDate: getLocalDateStr(),
                            due: null,
                            status: "À faire",
                            completedDate: null,
                            passedH: null
                          }));
                          await supabase.from("tasks").insert(newTasks);
                        }
                        
                        // Copy milestones
                        const { data: projectMilestones } = await supabase
                          .from("project_milestones")
                          .select("*")
                          .eq("project_id", form.id);
                        
                        if (projectMilestones && projectMilestones.length > 0) {
                          const newMilestones = projectMilestones.map((m, index) => ({
                            ...m,
                            id: `M${timestamp}_${index}`,
                            project_id: newProjectId,
                            target_date: null,
                            completed_date: null,
                            current_value: null
                          }));
                          await supabase.from("project_milestones").insert(newMilestones);
                        }
                        
                        // Refresh data
                        await Promise.all([fetchProjects(), fetchTasks(), fetchProjectMilestones()]);
                        
                        // Open the new project
                        setForm(newProject);
                        alert(`Projet dupliqué ! ${projectTasks?.length || 0} tâches et ${projectMilestones?.length || 0} milestones copiés.`);
                      }
                    }}>📋 Dupliquer</button>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={s.btn("ghost")} onClick={() => setShowModal(null)}>Annuler</button>
                    <button style={s.btn("primary")} onClick={saveProject}>Enregistrer</button>
                  </div>
                </div>
              </>
            )}

            {showModal === "journal" && (
              journalSaveSuccess ? (
                // Success screen with follow-up options
                <div style={{ textAlign: "center", padding: "20px 0" }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>✅</div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: "#222", marginBottom: 8 }}>Note enregistrée !</div>
                  <div style={{ fontSize: 13, color: "#666", marginBottom: 20 }}>Autre chose à capturer ?</div>

                  <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 16 }}>
                    <button
                      onClick={() => {
                        setJournalSaveSuccess(false);
                        setForm({
                          type: "💡 Idée",
                          dept: completionJournal?.dept || "ops",
                          project: completionJournal?.project || "",
                          priority: "Moyenne",
                          title: "",
                          description: ""
                        });
                      }}
                      style={{ ...s.btn("primary"), padding: "10px 20px", fontSize: 14 }}
                    >
                      💡 Ajouter une Idée
                    </button>
                    <button
                      onClick={() => {
                        setJournalSaveSuccess(false);
                        setForm({
                          type: "🚧 Obstacle",
                          dept: completionJournal?.dept || "ops",
                          project: completionJournal?.project || "",
                          priority: "Moyenne",
                          title: "",
                          description: ""
                        });
                      }}
                      style={{ ...s.btn("secondary"), padding: "10px 20px", fontSize: 14 }}
                    >
                      🚧 Signaler un Obstacle
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      setJournalSaveSuccess(false);
                      setShowModal(null);
                      setCompletionJournal(null);
                    }}
                    style={{ ...s.btn("ghost"), fontSize: 13 }}
                  >
                    ✕ Fermer
                  </button>
                </div>
              ) : (
                <>
                <label style={s.label}>Type</label>
                <select style={s.select} value={form.type || "📝 Note"} onChange={e => setForm({ ...form, type: e.target.value })}>
                  {["📝 Note", "💡 Idée", "🚧 Obstacle"].map(t => <option key={t}>{t}</option>)}
                </select>

                <label style={s.label}>Titre</label>
                <input style={s.input} value={form.title || ""} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Résumé en quelques mots..." />

                {!completionJournal && (<>
                  <label style={s.label}>Description</label>
                  <textarea style={{ ...s.input, resize: "vertical", minHeight: 50 }} value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} />

                  <label style={s.label}>Projet (optionnel)</label>
                  <select style={s.select} value={form.project || ""} onChange={e => setForm({ ...form, project: e.target.value })}>
                    <option value="">— Sans projet —</option>
                    {getProjectOptionsWithSeparators()}
                  </select>

                  <div style={s.row}>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Département</label>
                      <select style={s.select} value={form.dept || "ops"} onChange={e => setForm({ ...form, dept: e.target.value })}>
                        {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                      </select>
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={s.label}>Priorité</label>
                      <select style={s.select} value={form.priority || "Moyenne"} onChange={e => setForm({ ...form, priority: e.target.value })}>
                        {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                      </select>
                    </div>
                  </div>
                </>)}

                {form.type === "📝 Note" && (<>
                  <label style={s.label}>Température (1-10) *<span style={{ color: '#E85555', fontSize: 12, marginLeft: 4 }}>obligatoire</span></label>
                  <div style={{ display: "flex", gap: 3, marginBottom: 8, flexWrap: "wrap" }}>
                    {TEMPS.map(t => (
                      <button key={t.score} style={{ ...s.tempBtn(form.temp === t.score), flex: "0 0 auto", padding: "4px 6px", fontSize: 15 }} onClick={() => setForm({ ...form, temp: t.score })} title={`${t.score} - ${t.label}`}>{t.emoji}</button>
                    ))}
                  </div>
                  {form.type === "📝 Note" && !form.temp && <div style={{ color: '#E85555', fontSize: 11, marginTop: -4, marginBottom: 8 }}>⚠️ Veuillez choisir une température</div>}
                </>)}

                <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    {form.id && <button style={s.btnDanger} onClick={() => { if (window.confirm("Supprimer cette entrée ?")) { deleteRow("journal", form.id); setShowModal(null); } }}>🗑 Supprimer</button>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={s.btn("ghost")} onClick={() => setShowModal(null)}>Annuler</button>
                    <button 
                      style={s.btn("primary")} 
                      onClick={() => {
                        if (form.type === "📝 Note" && !form.temp) {
                          alert("⚠️ Veuillez choisir une température (1-10) avant d'enregistrer.");
                          return;
                        }
                        saveJournal();
                      }}
                    >Enregistrer</button>
                  </div>
                </div>
              </>
              )
            )}

            {showModal === "habit" && (
              <>
                <label style={s.label}>Nom de l'habitude</label>
                <input style={s.input} value={form.name || ""} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Méditer 10 minutes" />

                <label style={s.label}>Description (optionnel)</label>
                <textarea style={{ ...s.input, resize: "vertical", minHeight: 60 }} value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Détails ou notes..." />

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Type</label>
                    <select style={s.select} value={form.habit_type || "acquire"} onChange={e => setForm({ ...form, habit_type: e.target.value })}>
                      <option value="acquire">🟢 Acquérir (construire)</option>
                      <option value="eliminate">🔴 Éliminer (arrêter)</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Icône/Emoji</label>
                    <input style={s.input} value={form.icon || ""} onChange={e => setForm({ ...form, icon: e.target.value })} placeholder="✅" />
                  </div>
                </div>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Département</label>
                    <select style={s.select} value={form.department_id || ""} onChange={e => setForm({ ...form, department_id: e.target.value })}>
                      <option value="">- Sans département -</option>
                      {DEPTS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.label}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Projet (optionnel)</label>
                    <select style={s.select} value={form.project_id || ""} onChange={e => setForm({ ...form, project_id: e.target.value })}>
                      <option value="">- Sans projet -</option>
                      {projects.map(p => <option key={p.id} value={p.id}>{getDeptIcon(p.dept)} {p.name}</option>)}
                    </select>
                  </div>
                </div>

                {(() => {
                  const f = parseFrequency(form.target_frequency);
                  const kindValue = f.kind === "weekly" ? "weekly" : f.kind === "perweek" ? "perweek" : "daily";
                  return (
                    <div style={s.row}>
                      <div style={{ flex: 1 }}>
                        <label style={s.label}>Fréquence</label>
                        <select style={s.select} value={kindValue} onChange={e => setForm({ ...form, target_frequency: encodeFrequency(e.target.value, e.target.value === "weekly" ? 6 : 3) })}>
                          <option value="daily">Tous les jours</option>
                          <option value="weekly">Chaque semaine, un jour précis</option>
                          <option value="perweek">N jours par semaine</option>
                        </select>
                      </div>
                      {kindValue === "weekly" && (
                        <div style={{ flex: 1 }}>
                          <label style={s.label}>Jour de la semaine</label>
                          <select style={s.select} value={f.weekday || ""} onChange={e => setForm({ ...form, target_frequency: encodeFrequency("weekly", parseInt(e.target.value, 10) || null) })}>
                            <option value="">N'importe quel jour</option>
                            {WEEKDAYS_FR.map((d, i) => <option key={i} value={i + 1}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
                          </select>
                        </div>
                      )}
                      {kindValue === "perweek" && (
                        <div style={{ flex: 1 }}>
                          <label style={s.label}>Jours par semaine</label>
                          <select style={s.select} value={f.perWeek} onChange={e => setForm({ ...form, target_frequency: encodeFrequency("perweek", e.target.value) })}>
                            {[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })()}
                {parseFrequency(form.target_frequency).kind !== "daily" && (
                  <div style={{ fontSize: 11, color: "#888", marginTop: -4, marginBottom: 8 }}>
                    La série compte les semaines réussies d'affilée (lundi → dimanche). « Objectif » est converti en semaines et « Manqués autorisés » compte en semaines.
                  </div>
                )}

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Objectif (jours)</label>
                    <input type="number" style={s.input} value={form.target_days || 60} onChange={e => setForm({ ...form, target_days: parseInt(e.target.value) || 60 })} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Manqués autorisés</label>
                    <input type="number" style={s.input} value={form.allowed_misses || 0} onChange={e => setForm({ ...form, allowed_misses: parseInt(e.target.value) || 0 })} />
                  </div>
                </div>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Unité de mesure (optionnel)</label>
                    <input style={s.input} value={form.unit || ""} onChange={e => setForm({ ...form, unit: e.target.value })} placeholder="Ex: kg, min, pas" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Valeur cible (optionnel)</label>
                    <input type="number" step="any" style={s.input} value={form.target_value ?? ""} onChange={e => setForm({ ...form, target_value: e.target.value })} placeholder="Ex: 78.8" />
                  </div>
                </div>
                {dbCols.habitTargets === false && (
                  <div style={{ fontSize: 11, color: "#B26A00", background: "#FFF6E5", borderRadius: 6, padding: "6px 10px", marginBottom: 8 }}>
                    ⚠️ Unité et valeur cible ne sont pas encore enregistrées : la migration SQL <code>migrations/add_habit_values.sql</code> n'a pas été exécutée dans Supabase.
                  </div>
                )}

                <div style={{ marginTop: 16 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input 
                      type="checkbox" 
                      checked={form.focus !== false}
                      onChange={e => setForm({ ...form, focus: e.target.checked })}
                      style={{ width: 16, height: 16, cursor: "pointer" }}
                    />
                    <span style={{ fontSize: 14 }}>🔥 Focus (afficher par défaut)</span>
                  </label>
                </div>

                <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
                  <div>
                    {form.id && <button style={s.btnDanger} onClick={() => { if (window.confirm("Archiver cette habitude ?")) { const record = { ...habits.find(h => h.id === form.id), archived: true }; updateHabits(habits.map(h => h.id === form.id ? record : h)); syncRecord("habits", record); setShowModal(null); } }}>🗃 Archiver</button>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={s.btn("ghost")} onClick={() => setShowModal(null)}>Annuler</button>
                    <button style={s.btn("primary")} onClick={saveHabit}>Enregistrer</button>
                  </div>
                </div>
              </>
            )}

            {showModal === "habitLog" && (
              <>
                {!form._habit ? (
                  <div style={{ padding: 20, textAlign: "center", color: "#888" }}>
                    Erreur: Aucune habitude sélectionnée
                  </div>
                ) : (
                  <>
                    <div style={{ background: "#f0eeff", border: "1px solid #d8d0ff", borderRadius: 8, padding: "10px 14px", marginBottom: 16, fontSize: 13, color: "#5b4ef8" }}>
                      {form._habit.icon} {form._habit.name}
                    </div>

                <label style={s.label}>Date & heure</label>
                <input type="datetime-local" style={s.input} value={form.logged_at ? new Date(form.logged_at).toISOString().slice(0, 16) : ""} onChange={e => setForm({ ...form, logged_at: new Date(e.target.value).toISOString() })} />

                <label style={s.label}>Statut</label>
                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  <button
                    onClick={() => setForm({ ...form, completed: true })}
                    style={{
                      ...s.btn(form.completed ? "primary" : "ghost"),
                      flex: 1,
                    }}>
                    ✅ Fait
                  </button>
                  <button
                    onClick={() => setForm({ ...form, completed: false })}
                    style={{
                      ...s.btn(form.completed === false ? "primary" : "ghost"),
                      flex: 1,
                    }}>
                    ❌ Manqué
                  </button>
                </div>

                <div style={s.row}>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Valeur{form._habit.unit ? ` (${form._habit.unit})` : " (optionnel)"}</label>
                    <input type="number" step="any" style={s.input} value={form.value ?? ""} onChange={e => setForm({ ...form, value: e.target.value })} placeholder={form._habit.target_value != null ? `Objectif : ${form._habit.target_value}` : "Ex: 85.4"} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={s.label}>Minutes (optionnel)</label>
                    <input type="number" min="0" step="1" style={s.input} value={form.time_spent_minutes ?? ""} onChange={e => setForm({ ...form, time_spent_minutes: e.target.value })} placeholder="Ex: 30" />
                  </div>
                </div>
                {dbCols.habitValues === false && (
                  <div style={{ fontSize: 11, color: "#B26A00", background: "#FFF6E5", borderRadius: 6, padding: "6px 10px", marginBottom: 8 }}>
                    ⚠️ La valeur ne sera pas enregistrée : la migration SQL <code>migrations/add_habit_values.sql</code> n'a pas été exécutée dans Supabase (les minutes, elles, le seront).
                  </div>
                )}

                <label style={s.label}>Note (optionnel)</label>
                <textarea style={{ ...s.input, resize: "vertical", minHeight: 60 }} value={form.note || ""} onChange={e => setForm({ ...form, note: e.target.value })} placeholder={form.completed === false ? "Pourquoi avez-vous manqué ?" : "Contexte ou observations..."} />

                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                      <button style={s.btn("ghost")} onClick={() => { setShowModal(null); setForm({}); }}>Annuler</button>
                      <button style={s.btn("primary")} onClick={saveHabitLog}>Enregistrer</button>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── COMPLETION JOURNAL MODAL ── */}
      {completionJournal && (
        <div style={s.modal} onClick={e => {
          if (e.target === e.currentTarget) {
            setCompletionJournal(null);
            setJournalSaveSuccess(false);
          }
        }}>
          <div style={s.modalBox}>
            {journalSaveSuccess ? (
              // Success screen with follow-up options
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>✅</div>
                <div style={{ fontSize: 16, fontWeight: 600, color: "#222", marginBottom: 8 }}>Note enregistrée !</div>
                <div style={{ fontSize: 13, color: "#666", marginBottom: 20 }}>Autre chose à capturer ?</div>

                <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 16 }}>
                  <button
                    onClick={() => {
                      setJournalSaveSuccess(false);
                      setForm({
                        type: "💡 Idée",
                        dept: completionJournal?.dept || "ops",
                        project: completionJournal?.project || "",
                        priority: "Moyenne",
                        title: "",
                        description: ""
                      });
                    }}
                    style={{ ...s.btn("primary"), padding: "10px 20px", fontSize: 14 }}
                  >
                    💡 Ajouter une Idée
                  </button>
                  <button
                    onClick={() => {
                      setJournalSaveSuccess(false);
                      setForm({
                        type: "🚧 Obstacle",
                        dept: completionJournal?.dept || "ops",
                        project: completionJournal?.project || "",
                        priority: "Moyenne",
                        title: "",
                        description: ""
                      });
                    }}
                    style={{ ...s.btn("secondary"), padding: "10px 20px", fontSize: 14 }}
                  >
                    🚧 Signaler un Obstacle
                  </button>
                </div>

                <button
                  onClick={() => {
                    setJournalSaveSuccess(false);
                    setCompletionJournal(null);
                  }}
                  style={{ ...s.btn("ghost"), fontSize: 13 }}
                >
                  ✕ Fermer
                </button>
              </div>
            ) : (
              // Form
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#222" }}>
                    ✅ Tâche terminée - Capturer une note ?
                  </div>
                  <button style={{ background: "none", border: "none", color: "#aaa", cursor: "pointer", fontSize: 20 }} onClick={() => { setCompletionJournal(null); setJournalSaveSuccess(false); }}>×</button>
                </div>

                <div style={{ background: "#f0eeff", border: "1px solid #d8d0ff", borderRadius: 8, padding: "10px 14px", marginBottom: 16, fontSize: 13, color: "#5b4ef8" }}>
                  📋 {completionJournal.taskName}
                </div>

                <label style={s.label}>Type</label>
                <select style={s.select} value={form.type || "📝 Note"} onChange={e => setForm({ ...form, type: e.target.value })}>
                  {["📝 Note", "💡 Idée", "🚧 Obstacle"].map(t => <option key={t}>{t}</option>)}
                </select>

                <label style={s.label}>Titre</label>
                <input style={s.input} value={form.title || ""} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Résumé en quelques mots..." />

                {form.type === "📝 Note" && (<>
                  <label style={s.label}>Température (1-10) *<span style={{ color: '#E85555', fontSize: 12, marginLeft: 4 }}>obligatoire</span></label>
                  <div style={{ display: "flex", gap: 3, marginBottom: 8, flexWrap: "wrap" }}>
                    {TEMPS.map(t => (
                      <button key={t.score} style={{ ...s.tempBtn(form.temp === t.score), flex: "0 0 auto", padding: "4px 6px", fontSize: 15 }} onClick={() => setForm({ ...form, temp: t.score })} title={`${t.score} - ${t.label}`}>{t.emoji}</button>
                    ))}
                  </div>
                  {!form.temp && <div style={{ color: '#E85555', fontSize: 11, marginTop: -4, marginBottom: 8 }}>⚠️ Veuillez choisir une température</div>}
                </>)}

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                  <button style={s.btn("ghost")} onClick={() => { setCompletionJournal(null); setJournalSaveSuccess(false); }}>Passer</button>
                  <button 
                    style={s.btn("primary")} 
                    onClick={() => {
                      if (form.type === "📝 Note" && !form.temp) {
                        alert("⚠️ Veuillez choisir une température (1-10) avant d'enregistrer.");
                        return;
                      }
                      saveJournal();
                    }}
                  >Enregistrer</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── PRINT OPTIONS MODAL ── */}
      {showModal === "printOptions" && (
        <div style={s.modal} onClick={e => e.target === e.currentTarget && setShowModal(null)}>
          <div style={{ ...s.modalBox, maxWidth: 400 }}>
            <h3 style={{ margin: "0 0 20px 0", fontSize: 18 }}>Options d'impression</h3>
            
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: 12 }}>
                <input 
                  type="checkbox" 
                  checked={printOptions.includeTasks}
                  onChange={e => setPrintOptions({ ...printOptions, includeTasks: e.target.checked })}
                  style={{ width: 18, height: 18, cursor: "pointer" }}
                />
                <span style={{ fontSize: 14 }}>Inclure les tâches</span>
              </label>
              
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", paddingLeft: 26 }}>
                <input 
                  type="checkbox" 
                  checked={printOptions.includeCompletedTasks}
                  onChange={e => setPrintOptions({ ...printOptions, includeCompletedTasks: e.target.checked })}
                  style={{ width: 18, height: 18, cursor: "pointer" }}
                  disabled={!printOptions.includeTasks}
                />
                <span style={{ fontSize: 14, color: printOptions.includeTasks ? "#222" : "#aaa" }}>Inclure les tâches terminées</span>
              </label>
            </div>
            
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button style={s.btn("ghost")} onClick={() => setShowModal(null)}>Annuler</button>
              <button 
                style={s.btn("primary")} 
                onClick={() => {
                  setShowModal(null);
                  doPrintVisibleProjects(printOptions.includeTasks, printOptions.includeCompletedTasks);
                }}
              >🖨️ Imprimer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
