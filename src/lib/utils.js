export const clone = (value) => JSON.parse(JSON.stringify(value));

export function localISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso, amount) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + amount);
  return localISODate(date);
}

export function dateDiff(from, to) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

export function mondayOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  return localISODate(date);
}

export function formatShort(iso) {
  if (!iso) return "未設定";
  const [, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}`;
}

export function formatLong(iso) {
  if (!iso) return "未設定";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
  return `${m} 月 ${d} 日 星期${weekdays[date.getDay()]}`;
}

export function progressOf(project) {
  const tasks = (project.stages || []).flatMap((stage) => stage.tasks || []);
  const total = tasks.reduce((sum, task) => sum + Number(task.hours || 0), 0);
  const done = tasks.reduce((sum, task) => sum + (task.done ? Number(task.hours || 0) : 0), 0);
  return { totalHours: total, doneHours: done, percent: total ? Math.round((done / total) * 100) : 0, doneTasks: tasks.filter((task) => task.done).length, totalTasks: tasks.length };
}

export function taskIsLate(task, today = localISODate()) {
  return !task.done && task.dueDate < today;
}

export function stageIsLate(stage, today = localISODate()) {
  const hasIncomplete = (stage.tasks || []).some((task) => !task.done);
  return (stage.dueDate < today && hasIncomplete) || (stage.tasks || []).some((task) => taskIsLate(task, today));
}

export function projectStatus(project) {
  const tasks = (project.stages || []).flatMap((stage) => stage.tasks || []);
  return tasks.length > 0 && tasks.every((task) => task.done) ? "done" : "active";
}

export function projectIsLate(project, today = localISODate()) {
  return (project.stages || []).some((stage) => stageIsLate(stage, today));
}

export function allTasks(project) {
  return (project.stages || []).flatMap((stage) => stage.tasks || []);
}

export function nextOpenTask(project, today = localISODate()) {
  return allTasks(project).filter((task) => !task.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] || null;
}

export function htmlEscape(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function dateLabel(iso, today = localISODate()) {
  if (!iso) return "未設定";
  const diff = dateDiff(today, iso);
  if (diff < 0) return `原定 ${formatShort(iso)}`;
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  return formatShort(iso);
}

export function bufferDays(deadline, today = localISODate()) {
  return Math.max(1, Math.ceil(dateDiff(today, deadline) * 0.1));
}
