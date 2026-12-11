import { authErrorMessage, signInWithGoogle, signOutUser, watchAuthState } from "./services/firebaseAuth.js";
import { clearProjectCache, deleteProject, getProject, listProjects, loadProjects, saveProject, subscribeProjectChanges } from "./services/firestoreProjectRepository.js";
import { AI_SOFT_TIMEOUT_MS, LITE_MODEL_NAME, requestAIPlan } from "./services/aiPlanner.js?v=aifallback3-20261212";
import { withTimeout } from "./lib/withTimeout.js";
import { generateMockPlan, validatePlan } from "./services/mockPlanner.js";
import { addDays, allTasks, dateDiff, dateLabel, formatLong, formatShort, htmlEscape, localISODate, mondayOf, progressOf, projectIsLate, projectStatus, stageIsLate, taskIsLate } from "./lib/utils.js";

const root = document.querySelector("#app-root");
const toastRoot = document.querySelector("#toast-region");
const state = { planSource: "ai", user: null, authReady: false, projectsLoading: false, projectsError: null, form: null, plan: null, showCompleted: true, navOpen: false, userMenu: false };

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.1"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
};
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
}
function googleMark() {
  return `<svg class="google-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
}
function clearFieldErrors(scope) {
  scope.querySelectorAll(".field-error").forEach((node) => node.remove());
  scope.querySelectorAll(".field.has-error").forEach((node) => node.classList.remove("has-error"));
  scope.querySelectorAll('[aria-invalid="true"]').forEach((node) => { node.removeAttribute("aria-invalid"); node.removeAttribute("aria-describedby"); });
}
let aiJob = 0;
function showAIFallback(form, reason, { stillRunning = false, liteOnly = false } = {}) {
  form.querySelector(".ai-fallback")?.remove();
  form.insertAdjacentHTML("beforeend", `<div class="ai-fallback" role="alert"><div class="ai-fallback-head">${icon("alert")}<div><strong>AI 這次沒有產生草案</strong><span>${safe(reason)}</span></div></div>${stillRunning ? `<p class="ai-late-wait">原本的 AI 請求仍在背景繼續，完成後會在這裡通知你；你也可以先選下面的備案。</p>` : ""}<p>你可以稍後再按一次「讓 AI 拆解專題」${liteOnly ? "" : "、改用速度較快的輕量模型"}，或先用內建範本產生一份草案。範本會依你的 deadline、成品與每週時數排出階段與子任務，一樣可以修改後再採用。</p><div class="ai-fallback-actions">${liteOnly ? "" : `<button type="button" class="btn btn-secondary" data-action="retry-lite-model">${icon("sparkles")}改用輕量模型重試</button>`}<button type="button" class="btn btn-secondary" data-action="use-template-plan">${icon("folder")}改用內建範本產生草案</button></div></div>`);
}
async function runAIGeneration(form, modelNames) {
  const jobId = ++aiJob;
  const input = { ...state.form, deliverables: [...state.form.deliverables] };
  const button = form.querySelector('[type="submit"]');
  button.disabled = true; button.innerHTML = `<span class="spinner" aria-hidden="true"></span>正在產生草案…`;
  form.querySelector(".ai-progress")?.remove();
  form.querySelector(".ai-fallback")?.remove();
  form.insertAdjacentHTML("beforeend", `<div class="ai-progress" role="status"><div class="ai-progress-head">${icon("sparkles")}<div><strong>AI 正在拆解你的專題…</strong><span>完成後會自動打開計畫草案，草案在你採用前不會儲存。</span></div></div><div class="skeleton-stages">${[0, 1, 2].map(() => `<div class="skeleton-stage"><div class="skeleton" style="width:45%"></div><div class="skeleton"></div><div class="skeleton" style="width:75%"></div></div>`).join("")}</div></div>`);
  const setStatus = (text) => { const node = form.querySelector(".ai-progress-head strong"); if (node) node.textContent = text; };
  const job = requestAIPlan(input, { modelNames, onStatus: setStatus });
  try {
    const plan = await withTimeout(job, AI_SOFT_TIMEOUT_MS, "AI_REQUEST_TIMEOUT");
    if (jobId !== aiJob || state.plan) return;
    state.plan = plan; state.planSource = "ai";
    routeTo("/plan");
  } catch (error) {
    if (jobId !== aiJob) return;
    const timedOut = /AI_REQUEST_TIMEOUT/.test(String(error?.message || ""));
    button.disabled = false; button.innerHTML = `${icon("sparkles")}讓 AI 拆解專題`;
    form.querySelector(".ai-progress")?.remove();
    const liteOnly = Array.isArray(modelNames) && modelNames.length === 1 && modelNames[0] === LITE_MODEL_NAME;
    showAIFallback(form, timedOut ? "AI 回應時間較長，已先停止等待。" : (error.message || "AI 暫時無法產生計畫。"), { stillRunning: timedOut, liteOnly: liteOnly || !timedOut });
    if (!timedOut) return;
    job.then((plan) => {
      if (state.plan || currentRoute() !== "/new") return;
      state.latePlan = plan;
      const panel = document.querySelector(".ai-fallback");
      if (!panel) return;
      panel.querySelector(".ai-late-wait")?.remove();
      panel.querySelector(".ai-fallback-head")?.remove();
      panel.classList.add("is-late-done");
      panel.insertAdjacentHTML("afterbegin", `<div class="ai-late">${icon("check")}<div><strong>AI 草案剛剛完成了</strong><span>背景的請求最後成功產生了草案。</span></div><button type="button" class="btn btn-primary btn-small" data-action="use-late-plan">使用這份 AI 草案</button></div>`);
    }).catch(() => {
      const note = document.querySelector(".ai-late-wait");
      if (note) note.textContent = "背景的 AI 請求最後也沒有成功，請改用下面的備案。";
    });
  }
}
function showFieldError(control, message) {
  const field = control?.closest(".field");
  if (!field) { toast(message, "error"); return; }
  const note = document.createElement("p");
  note.className = "field-error";
  note.id = `${control.id || "field"}-error`;
  note.setAttribute("role", "alert");
  note.innerHTML = `${icon("alert")}<span>${safe(message)}</span>`;
  field.classList.add("has-error");
  field.append(note);
  control.setAttribute("aria-invalid", "true");
  control.setAttribute("aria-describedby", note.id);
  control.focus();
}
function safe(value) { return htmlEscape(value ?? ""); }
function currentRoute() { return location.hash.replace(/^#/, "") || "/home"; }
function getProjects() { return state.user ? listProjects(state.user.uid) : []; }
function getProjectById(id) { return state.user ? getProject(state.user.uid, id) : null; }
function routeTo(path) {
  if (state.plan && path !== "/plan" && path !== "/new") state.plan = null;
  location.hash = path;
}
function toast(message, type = "success") {
  const item = document.createElement("div");
  item.className = `toast ${type === "error" ? "error" : ""}`;
  item.textContent = message;
  toastRoot.append(item);
  setTimeout(() => item.remove(), type === "error" ? 7000 : 3600);
}
function brandMark() {
  return `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="4" y="12" width="4" height="8" rx="1.4" fill="#8ED8C9"/><rect x="10" y="8" width="4" height="12" rx="1.4" fill="#38A18E"/><rect x="16" y="4" width="4" height="16" rx="1.4" fill="#0C7567"/></svg></span>`;
}
function header(active = "home") {
  return `<header class="app-header"><div class="header-inner">
    <a class="brand" href="#/home" aria-label="伊始 Onset 首頁">${brandMark()}<span class="brand-name">伊始</span><span class="brand-en">ONSET</span></a>
    <button class="menu-toggle" data-action="toggle-menu" aria-label="切換導覽" aria-expanded="${state.navOpen}">${icon("menu")}</button>
    <nav class="main-nav ${state.navOpen ? "open" : ""}" aria-label="主要導覽">
      <a class="nav-link ${active === "home" ? "active" : ""}" href="#/home">首頁</a>
      <a class="nav-link ${active === "projects" || active === "detail" ? "active" : ""}" href="#/projects">我的專題</a>
    </nav>
    <div class="header-actions"><a class="btn btn-primary btn-small header-create" href="#/new">${icon("plus")}建立專題</a><button class="avatar" data-action="toggle-user-menu" aria-label="開啟使用者選單" title="${safe(state.user?.email)}">${safe(state.user?.initials || "學")}</button>${state.userMenu ? `<div class="user-menu"><span>${safe(state.user?.email)}</span><button data-action="logout">登出</button></div>` : ""}</div>
  </div></header>`;
}
let lastShellRoute = "";
function shell(content, active = "home") {
  const enter = currentRoute() !== lastShellRoute;
  lastShellRoute = currentRoute();
  root.innerHTML = `${header(active)}<main class="page-wrap ${enter ? "enter" : ""}">${content}</main><div id="modal-root"></div>`;
}
function loginView() {
  root.innerHTML = `<main class="login-page">
    <section class="login-hero"><div class="login-brand">${brandMark()}<span>伊始</span><span class="brand-en">ONSET</span></div>
      <div class="login-hero-content"><div class="hero-bars" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <h1>把大專題，拆成<br>今天就能開始的一步</h1>
        <p>輸入 deadline、要交的成品和評分標準，AI 幫你排好階段、子任務與每個階段的 deadline。</p>
      </div><div class="login-hero-foot">萬象伊始，從第一步開始</div>
    </section>
    <section class="login-side"><div class="login-box"><h2>歡迎使用伊始</h2><p>使用 Google 帳號登入，開始整理自己的課程專題。</p>
      <button class="btn btn-google full-width" data-action="login">${googleMark()}<span>使用 Google 帳號登入</span></button>
      <p class="small text-muted" style="margin:10px 0 0;text-align:center">登入後，專題資料會存放在你的 Firebase 帳戶範圍內。</p>
      <div class="login-benefits">
        <div class="benefit"><span class="benefit-index">1</span><div><strong>AI 拆解專題</strong><span>依成品與評分標準切出階段和子任務</span></div></div>
        <div class="benefit"><span class="benefit-index">2</span><div><strong>排好階段 deadline</strong><span>依每週可投入的時間安排，並預留緩衝</span></div></div>
        <div class="benefit"><span class="benefit-index">3</span><div><strong>追蹤進度、提醒落後</strong><span>首頁就看得到本週該做什麼、哪裡落後了</span></div></div>
      </div>
    </div></section>
  </main><div id="modal-root"></div>`;
}
function taskMeta(project, stage) { return `${safe(project.name)}　·　${safe(stage.name)}`; }
function taskRows(project, tasks, stageByTask = new Map()) {
  if (!tasks.length) return `<div class="empty-state"><div class="empty-mark">${icon("check")}</div><h3>目前沒有待辦</h3><p>接下來的任務會在這裡出現。</p></div>`;
  return `<ul class="task-list">${tasks.map(({ task, stage }) => {
    const late = taskIsLate(task);
    const delta = dateDiff(localISODate(), task.dueDate);
    const badge = late ? `<span class="task-date late">${dateLabel(task.dueDate)}</span>` : delta <= 2 ? `<span class="task-date soon">${dateLabel(task.dueDate)}</span>` : `<span class="task-date">${dateLabel(task.dueDate)}</span>`;
    return `<li class="task-row"><input class="task-checkbox" type="checkbox" data-action="toggle-task" data-project="${safe(project.id)}" data-task="${safe(task.id)}" aria-label="標記 ${safe(task.name)} 完成" ${task.done ? "checked" : ""}>
      <div><div class="task-title ${task.done ? "done" : ""}">${safe(task.name)}</div><div class="task-meta">${taskMeta(project, stage)}　·　${task.hours} 小時</div></div>${task.done ? `<span class="task-date">已完成</span>` : badge}</li>`;
  }).join("")}</ul>`;
}
function completionMessage(project, stage) {
  if (projectStatus(project) === "done") return `太好了！「${project.name}」全部完成。`;
  const left = stage.tasks.filter((task) => !task.done).length;
  if (!left) return `完成！「${stage.name}」階段做完了，下一階段見。`;
  return `完成！「${stage.name}」階段只差 ${left} 項。`;
}
function stagePips(project) {
  const current = project.stages.find((stage) => stage.tasks.some((task) => !task.done));
  const pips = project.stages.map((stage) => {
    const total = stage.tasks.reduce((sum, task) => sum + Number(task.hours || 0), 0);
    const done = stage.tasks.reduce((sum, task) => sum + (task.done ? Number(task.hours || 0) : 0), 0);
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `<span class="pip ${pct === 100 ? "done" : stage === current ? "current" : ""}" title="${safe(stage.name)}"><span style="width:${pct}%"></span></span>`;
  }).join("");
  return `<div class="pips" aria-hidden="true"><span class="pip done plan-pip" title="完成規劃"><span style="width:100%"></span></span>${pips}</div>`;
}
function stageStatusLine(project) {
  const current = project.stages.find((stage) => stage.tasks.some((task) => !task.done));
  if (!current) return "所有階段已完成";
  const left = current.tasks.filter((task) => !task.done).length;
  return `目前階段：${safe(current.name)}　·　還差 ${left} 項`;
}
function projectCard(project) {
  const progress = progressOf(project);
  const late = projectIsLate(project);
  const next = allTasks(project).filter((task) => !task.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const stage = next ? project.stages.find((item) => item.tasks.some((task) => task.id === next.id)) : null;
  const remaining = dateDiff(localISODate(), project.finalDeadline);
  return `<a class="card project-card" href="#/project/${safe(project.id)}">
    <div class="project-card-head"><h3>${safe(project.name)}</h3><span class="badge ${late ? "badge-orange" : "badge-green"}">${late ? "落後" : "進度正常"}</span></div>
    <div class="progress-meta" style="margin-top:9px"><span>最終 deadline ${formatShort(project.finalDeadline)}</span><span>${remaining >= 0 ? `剩 ${remaining} 天` : `逾期 ${Math.abs(remaining)} 天`}</span></div>
    ${stagePips(project)}
    <div class="progress-meta"><span>${stageStatusLine(project)}</span><strong>整體 ${progress.percent}%</strong></div>
    ${next ? `<div class="next-task-box"><span>下一個子任務</span><strong>${safe(next.name)}${taskIsLate(next) ? `（${dateLabel(next.dueDate)}）` : ""}</strong></div>` : ""}
  </a>`;
}
function homeView() {
  const today = localISODate();
  const projects = getProjects();
  const active = projects.filter((project) => projectStatus(project) === "active");
  const overdue = active.flatMap((project) => project.stages.flatMap((stage) => stage.tasks.filter((task) => taskIsLate(task, today)).map((task) => ({ project, stage, task })))).sort((a, b) => a.task.dueDate.localeCompare(b.task.dueDate));
  const upcoming = active.flatMap((project) => project.stages.flatMap((stage) => stage.tasks.filter((task) => !task.done && task.dueDate >= today && task.dueDate < addDays(today, 7)).map((task) => ({ project, stage, task })))).sort((a, b) => a.task.dueDate.localeCompare(b.task.dueDate));
  const upcomingStages = active.flatMap((project) => project.stages.filter((stage) => stage.dueDate >= today && stage.tasks.some((task) => !task.done)).map((stage) => ({ project, stage }))).sort((a, b) => a.stage.dueDate.localeCompare(b.stage.dueDate)).slice(0, 5);
  const date = new Date();
  const hour = date.getHours();
  const greeting = hour < 12 ? "早安" : hour < 18 ? "午安" : "晚安";
  const mapped = (items) => items.map(({ project, stage, task }) => ({ task, stage, project }));
  const dueDates = upcomingStages.length ? upcomingStages.map(({ stage }) => `<span>${formatShort(stage.dueDate)}</span>`).join("") : "";
  return `<div class="page-head home-head"><div><div class="eyebrow">${formatLong(today)}</div><h1>${greeting}，${safe(state.user?.displayName || "同學")}</h1><p class="subhead">今天先完成一小步，讓專題持續往前。</p></div>
    <div class="metrics"><div class="metric"><strong>${active.length}</strong><span>進行中的專題</span></div><div class="metric"><strong>${upcoming.length}</strong><span>本週待辦</span></div><div class="metric"><strong>${active.reduce((sum, project) => sum + allTasks(project).filter((task) => task.done).length, 0)}</strong><span>已完成子任務</span></div></div></div>
    ${(() => { const pick = overdue[0] || upcoming[0]; if (!pick) return ""; const { project, stage, task } = pick; const isLate = taskIsLate(task, today); return `<section class="focus-card ${isLate ? "is-late" : ""}" aria-label="今天先做這件"><div class="focus-label">${icon(isLate ? "alert" : "sparkles")}今天先做這件</div><div class="focus-body"><input class="task-checkbox focus-check" type="checkbox" data-action="toggle-task" data-project="${safe(project.id)}" data-task="${safe(task.id)}" aria-label="標記 ${safe(task.name)} 完成"><div class="focus-text"><strong>${safe(task.name)}</strong><span>${safe(project.name)}　·　${safe(stage.name)}　·　${task.hours} 小時</span></div><span class="task-date ${isLate ? "late" : "soon"}">${isLate ? `原定 ${formatShort(task.dueDate)}` : dateLabel(task.dueDate)}</span><a class="btn btn-secondary btn-small" href="#/project/${safe(project.id)}">查看專題${icon("arrow-right")}</a></div></section>`; })()}
    <div class="home-grid">
      <div class="stack">
      <section class="panel"><div class="section-title"><div><h2>本週待辦</h2><p class="small text-muted">${formatShort(today)} – ${formatShort(addDays(today, 6))} 到期的未完成子任務</p></div><span class="small text-muted">${upcoming.length} 項未完成</span></div>
        ${upcoming.length ? renderHomeTasks(mapped(upcoming)) : `<div class="empty-state"><div class="empty-mark">${icon("check")}</div><h3>本週沒有未完成待辦</h3><p>新增專題或繼續編修計畫，待辦會自動出現在這裡。</p><a class="btn btn-primary btn-small" href="#/new">建立專題</a></div>`}
      </section>
      </div>
      <div class="stack">
        ${overdue.length ? `<section class="panel overdue-panel"><div class="section-title"><h2>可以重新排一下 <span class="badge badge-orange">${overdue.length} 項</span></h2></div><p class="small text-muted overdue-hint">這些任務超過了原定日期。沒關係，挑一件先做，或把它們重新排進這週。</p>${overdue.slice(0, 4).map(({ project, stage, task }) => `<a class="overdue-item" href="#/project/${safe(project.id)}"><strong>${safe(task.name)}</strong><span>${safe(project.name)}　·　${safe(stage.name)}　·　原定 ${formatShort(task.dueDate)}</span></a>`).join("")}${overdue.length > 4 ? `<details class="overdue-more"><summary>顯示其餘 ${overdue.length - 4} 項</summary>${overdue.slice(4).map(({ project, stage, task }) => `<a class="overdue-item" href="#/project/${safe(project.id)}"><strong>${safe(task.name)}</strong><span>${safe(project.name)}　·　${safe(stage.name)}　·　原定 ${formatShort(task.dueDate)}</span></a>`).join("")}</details>` : ""}<button type="button" class="btn btn-secondary btn-small overdue-reschedule" data-action="reschedule-overdue">${icon("arrow-right")}全部重新排進這週</button></section>` : `<section class="panel"><div class="section-title" style="margin-bottom:0"><h2>進度狀態</h2><span class="badge badge-green">目前沒有逾期項目</span></div></section>`}
      </div>
    </div>
    <section class="panel deadline-panel"><div class="section-title"><h2>即將到來的階段 deadline</h2></div>${upcomingStages.length ? `<div class="deadline-list">${upcomingStages.map(({ project, stage }) => `<a class="deadline-row" href="#/project/${safe(project.id)}"><div class="date-tile"><span>${Number(stage.dueDate.slice(5,7))} 月</span><strong>${stage.dueDate.slice(8,10)}</strong></div><div><strong>${safe(stage.name)}</strong><small>${safe(project.name)}</small></div></a>`).join("")}</div>` : `<p class="small text-muted">目前沒有待完成的階段期限。</p>`}</section>
    <section style="margin-top:24px"><div class="section-title"><h2>進行中的專題</h2><a class="btn btn-quiet btn-small" href="#/projects">查看全部${icon("arrow-right")}</a></div>${active.length ? `<div class="project-grid">${active.map(projectCard).join("")}</div>` : `<div class="panel empty-state"><div class="empty-mark">${icon("plus")}</div><h3>建立你的第一個專題</h3><p>把 deadline 和作業要求交給 AI，先產生一份可編修的計畫草案。</p><a class="btn btn-primary" href="#/new">建立專題</a></div>`}</section>`;
}
function renderHomeTasks(items) {
  return `<ul class="task-list">${items.map(({ project, stage, task }) => `<li class="task-row"><input class="task-checkbox" type="checkbox" data-action="toggle-task" data-project="${safe(project.id)}" data-task="${safe(task.id)}" aria-label="標記 ${safe(task.name)} 完成">
    <div><div class="task-title">${safe(task.name)}</div><div class="task-meta">${safe(project.name)}　·　${safe(stage.name)}</div></div><span class="task-date ${dateDiff(localISODate(), task.dueDate) <= 2 ? "soon" : ""}">${dateLabel(task.dueDate)}</span></li>`).join("")}</ul>`;
}
function makeFormDefaults() {
  return { name: "", finalDeadline: addDays(localISODate(), 28), deliverables: ["書面報告"], otherDeliverable: "", rubric: "", weeklyHours: 5 };
}
function stepper(active) {
  const labels = ["輸入專題資訊", "AI 拆解", "檢視與修改", "開始執行"];
  return `<div class="stepper">${labels.map((label, index) => `<div class="step ${index + 1 === active ? "active" : index + 1 < active ? "complete" : ""}"><span class="step-number">${index + 1 < active ? icon("check") : index + 1}</span><span>${label}</span></div>${index < labels.length - 1 ? `<span class="step-line"></span>` : ""}`).join("")}</div>`;
}
function newProjectView() {
  if (!state.form) state.form = makeFormDefaults();
  const form = state.form;
  const choices = ["書面報告", "口頭簡報", "程式／網站", "影片"];
  return `<div class="breadcrumb"><a href="#/home">${icon("arrow-left")}返回首頁</a></div><div class="page-head"><div><div class="eyebrow">開始規劃</div><h1>建立新專題</h1></div></div>
    ${stepper(1)}
    <div class="two-col"><form id="create-form" class="panel" novalidate><div class="form-grid">
      <div class="field"><label for="project-name">專題名稱 <span class="text-muted">*</span></label><input class="input" id="project-name" name="name" maxlength="80" required placeholder="例如：行銷學期末報告" value="${safe(form.name)}"></div>
      <div class="field"><label for="final-deadline">最終 deadline <span class="text-muted">*</span></label><input class="input" type="date" id="final-deadline" name="finalDeadline" min="${addDays(localISODate(), 1)}" required value="${safe(form.finalDeadline)}"></div>
      <div class="field full"><span class="field-label">要交的成品 <span class="text-muted">*</span></span><div class="chip-group">${choices.map((item) => `<button type="button" class="chip ${form.deliverables.includes(item) ? "selected" : ""}" data-action="toggle-deliverable" data-value="${safe(item)}" aria-pressed="${form.deliverables.includes(item)}">${safe(item)}</button>`).join("")}
        ${form.deliverables.filter((item) => !choices.includes(item)).map((item) => `<button type="button" class="chip selected" data-action="remove-deliverable" data-value="${safe(item)}">${safe(item)} ${icon("x")}</button>`).join("")}</div>
        <div class="inline-add"><label class="sr-only" for="other-deliverable">其他成品名稱</label><input class="input" id="other-deliverable" maxlength="40" placeholder="其他成品，例如：海報" value="${safe(form.otherDeliverable)}"><button type="button" class="btn btn-secondary btn-small" data-action="add-deliverable">${icon("plus")}新增成品</button></div></div>
      <div class="field full"><label for="rubric">評分標準與老師的要求</label><textarea class="textarea" id="rubric" name="rubric" maxlength="2000" placeholder="直接貼上作業說明或評分標準。AI 會優先參考明列的比重；未提供時會標示推斷。">${safe(form.rubric)}</textarea><div class="help-row"><span class="help-text">按下「讓 AI 拆解專題」時，專題名稱、成品、評分標準、期限與可投入時數會傳送至 Google Gemini（Firebase AI Logic）產生草案；請勿貼入不必要的個人敏感資料。</span><span class="help-text" id="rubric-count">${form.rubric.length} / 2000 字</span></div></div>
      <div class="field full"><span class="field-label">每週大約可投入的時間 <span class="text-muted">*</span></span><div class="segmented">${[3, 5, 10, 15].map((hours) => `<button type="button" data-action="preset-hours" data-hours="${hours}" class="${Number(form.weeklyHours) === hours ? "selected" : ""}">${hours === 15 ? "15 小時以上" : `${hours} 小時`}</button>`).join("")}</div><div class="inline-add"><label for="weekly-hours" class="help-text">自訂每週時數</label><input class="input hours-input" type="number" id="weekly-hours" name="weeklyHours" min="0.01" step="0.01" required value="${safe(form.weeklyHours)}"></div></div>
    </div><div class="form-actions"><button type="button" class="btn btn-quiet" data-action="cancel-create">取消</button><button class="btn btn-primary" type="submit" id="generate-button">${icon("sparkles")}讓 AI 拆解專題</button></div></form>
    <aside class="stack"><section class="rule-card"><h3>AI 會依照這些規則排程</h3><ul><li>分成 3–6 個階段，每個階段 2–5 個子任務</li><li>每週排入的時數不超過你填的可投入時間</li><li>評分比重越高的成品，分配越多時間</li><li>最終 deadline 前預留緩衝天數</li></ul></section><section class="note-card"><h3>產生後先讓你檢查</h3><p>AI 的結果是草案，你可以修改階段、子任務和日期，按下「採用此計畫」後才會開始追蹤。草案在採用前不會存檔。</p></section></aside></div>`;
}
function planTimeline(plan) {
  const segments = plan.stages.map((stage) => `<div class="timeline-segment"><strong>${safe(stage.name)}</strong><small>${formatShort(stage.startDate)}–${formatShort(stage.dueDate)}</small></div>`).join("");
  const margin = Math.max(1, Math.ceil(dateDiff(localISODate(), plan.finalDeadline) * 0.1));
  const start = plan.stages[0]?.startDate || localISODate();
  const bufferStart = addDays(plan.finalDeadline, -margin + 1);
  return `<section class="panel timeline-card"><div class="timeline-track">${segments}<div class="timeline-segment" style="background:#f4f5f3;color:#5f6965;border:1px dashed #d8dfdb"><strong>緩衝</strong><small>${formatShort(bufferStart)}–${formatShort(plan.finalDeadline)}</small></div></div><div class="timeline-axis"><span>${formatShort(start)} 建立</span><span>階段期限依序排列</span><strong>${formatShort(plan.finalDeadline)} 最終 deadline</strong></div></section>`;
}
function planStageCard(stage, index) {
  return `<section class="panel stage-card"><div class="stage-heading"><span class="stage-number">${index + 1}</span><div class="stage-title-wrap"><h3>${safe(stage.name)}</h3><p class="stage-summary">${formatShort(stage.startDate)}–${formatShort(stage.dueDate)}　·　階段 deadline ${formatShort(stage.dueDate)}　·　${stage.tasks.reduce((sum, task) => sum + Number(task.hours || 0), 0)} h</p></div><button class="icon-btn" data-action="edit-stage" data-stage="${safe(stage.id)}" aria-label="編輯階段">${icon("edit")}</button></div>
    <div>${stage.tasks.map((task) => `<details class="task-edit-row"><summary><span class="task-title">${safe(task.name)}</span>${task.edited ? `<span class="badge badge-green">已修改</span>` : ""}<span class="small text-muted">${safe(task.hours)}h</span><span class="task-date">${formatShort(task.dueDate)}</span></summary>
      <form class="task-edit-form" data-form="plan-task" data-stage="${safe(stage.id)}" data-task="${safe(task.id)}"><div class="task-edit-grid"><input class="input" name="name" maxlength="100" aria-label="子任務名稱" required value="${safe(task.name)}"><input class="input" name="hours" type="number" min="0.01" step="0.01" aria-label="預估時數" required value="${safe(task.hours)}"><input class="input date-field" name="dueDate" type="date" aria-label="到期日" required value="${safe(task.dueDate)}"></div><div class="task-edit-actions"><button type="button" class="btn btn-danger btn-small" data-action="delete-plan-task" data-stage="${safe(stage.id)}" data-task="${safe(task.id)}">刪除任務</button><button class="btn btn-primary btn-small" type="submit">儲存變更</button></div></form></details>`).join("")}
      <button class="add-task" data-action="add-plan-task" data-stage="${safe(stage.id)}" ${stage.tasks.length >= 5 ? "disabled" : ""}>${icon("plus")}新增子任務</button></div></section>`;
}
function validationMarkup(errors) {
  if (!errors.length) return `<div class="validation-box valid"><strong>計畫符合目前的排程規則。</strong> 採用後會開始儲存及追蹤。</div>`;
  return `<div class="validation-box"><strong>請先修正以下問題，再採用計畫：</strong><ul>${errors.map((error) => `<li>${safe(error)}</li>`).join("")}</ul></div>`;
}
function planView() {
  const plan = state.plan;
  if (!plan) return `<div class="panel empty-state"><div class="empty-mark">${icon("sparkles")}</div><h2>目前沒有計畫草案</h2><p>草案尚未採用時不會保存，請重新輸入專題資訊。</p><a class="btn btn-primary" href="#/new">建立專題</a></div>`;
  const errors = validatePlan(plan);
  const stats = plan.stages.reduce((sum, stage) => sum + stage.tasks.reduce((total, task) => total + Number(task.hours || 0), 0), 0);
  return `<div class="page-head"><div><div class="eyebrow">${icon("sparkles")}步驟 3／4　${state.planSource === "template" ? "內建範本草案" : "AI 計畫草案"}</div><h1>${safe(plan.name)}</h1><p class="subhead">依你的成品、評分標準與每週 ${safe(plan.weeklyHours)} 小時排出。確認前都可以修改。</p></div><div class="plan-stats"><div class="plan-stat"><strong>${plan.stages.length}</strong><span>階段</span></div><div class="plan-stat"><strong>${allTasks(plan).length}</strong><span>子任務</span></div><div class="plan-stat"><strong>${stats} h</strong><span>預估時數</span></div><div class="plan-stat"><strong>${Math.max(1, Math.ceil(dateDiff(localISODate(), plan.finalDeadline) * .1))} 天</strong><span>緩衝</span></div></div></div>
    ${stepper(3)}${planTimeline(plan)}
    <section class="panel" style="margin-top:15px"><div class="section-title"><div><h2>成品權重與推斷依據</h2><p class="small text-muted">權重合計需為 100%；編修權重不會自動重排任務。</p></div></div><div class="weight-list">${plan.deliverableWeights.map((item, index) => `<label class="weight-row"><span><strong>${safe(item.deliverable)}</strong><br><span class="small text-muted">${safe(item.rationale)}　·　${item.basis === "explicit" ? "評分標準明列" : "AI 推斷"}</span></span><span class="inline-suffix"><input class="input" type="number" min="0" max="100" step="0.01" data-weight-index="${index}" aria-label="${safe(item.deliverable)}權重百分比" value="${safe(item.weightPercent)}"><b>%</b></span><span class="badge ${item.basis === "explicit" ? "badge-green" : "badge-neutral"}">${item.basis === "explicit" ? "明列" : "推斷"}</span></label>`).join("")}</div></section>
    <div id="plan-validation" style="margin-top:14px">${validationMarkup(errors)}</div>
    <div class="plan-stage-grid">${plan.stages.map(planStageCard).join("")}</div>
    <div class="detail-layout" style="margin-top:15px"><section class="panel"><h3>AI 的安排說明</h3><p class="text-muted" style="margin-top:8px">${safe(plan.aiNote)}</p></section><section class="panel"><h3>採用前提醒</h3><p class="small text-muted" style="margin-top:8px">硬性規則未通過時不能採用。未採用草案離開頁面或重載後會消失。</p></section></div>
    <div class="form-actions" style="border:0"><button class="btn btn-quiet" data-action="return-to-form">${icon("arrow-left")}返回修改專題資訊</button><button class="btn btn-primary" data-action="adopt-plan" ${errors.length ? "disabled" : ""}>採用此計畫　${icon("arrow-right")}</button></div>`;
}
function projectListCard(project) {
  const progress = progressOf(project);
  const late = projectIsLate(project);
  const currentStage = project.stages.find((stage) => stage.tasks.some((task) => !task.done));
  const next = currentStage?.tasks.find((task) => !task.done);
  const remaining = dateDiff(localISODate(), project.finalDeadline);
  return `<a class="card project-card" href="#/project/${safe(project.id)}"><div class="project-card-head"><h3>${safe(project.name)}</h3><span class="badge ${late ? "badge-orange" : "badge-green"}">${late ? "落後" : "進度正常"}</span></div><p class="small text-muted" style="margin-top:7px">最終 deadline ${formatShort(project.finalDeadline)}　·　${remaining >= 0 ? `剩 ${remaining} 天` : `逾期 ${Math.abs(remaining)} 天`}</p>${stagePips(project)}<div class="progress-meta"><span>${stageStatusLine(project)}</span><strong>整體 ${progress.percent}%</strong></div>${next ? `<div class="next-task-box"><span>下一個子任務</span><strong>${safe(next.name)}${taskIsLate(next) ? `（原定 ${formatShort(next.dueDate)}）` : ""}</strong></div>` : ""}</a>`;
}
function projectsView() {
  const projects = getProjects();
  const active = projects.filter((project) => projectStatus(project) === "active").sort((a, b) => a.finalDeadline.localeCompare(b.finalDeadline));
  const done = projects.filter((project) => projectStatus(project) === "done").sort((a, b) => a.finalDeadline.localeCompare(b.finalDeadline));
  return `<div class="page-head"><div><div class="eyebrow">專題總覽</div><h1>我的專題</h1><p class="subhead">${active.length} 個進行中，${done.length} 個已完成</p></div><a class="btn btn-primary" href="#/new">${icon("plus")}建立專題</a></div>
    <section><div class="section-title"><h2>進行中</h2></div>${active.length ? `<div class="project-grid">${active.map(projectListCard).join("")}</div>` : `<div class="panel empty-state"><div class="empty-mark">${icon("plus")}</div><h3>目前沒有進行中的專題</h3><p>建立專題後，AI 會先產生一份可檢查的草案。</p><a class="btn btn-primary" href="#/new">建立專題</a></div>`}</section>
    <section style="margin-top:26px"><div class="section-title"><h2>已完成 <span class="badge badge-neutral">${done.length}</span></h2><button class="btn btn-quiet btn-small" data-action="toggle-completed">${state.showCompleted ? "收合" : "展開"}</button></div>${state.showCompleted ? (done.length ? `<div class="panel">${done.map((project) => `<div class="completed-row"><span class="badge badge-green">${icon("check")}</span><a href="#/project/${safe(project.id)}"><strong>${safe(project.name)}</strong></a><span class="small text-muted">${formatShort(project.finalDeadline)} 完成　·　${project.stages.length} 個階段</span><button class="icon-btn" data-action="delete-project" data-project="${safe(project.id)}" aria-label="刪除 ${safe(project.name)}">${icon("trash")}</button></div>`).join("")}</div>` : `<div class="panel empty-state"><p>完成所有子任務後，專題會自動移到這裡。</p></div>`) : ""}</section>`;
}
function detailTask(project, stage, task) {
  const late = taskIsLate(task);
  return `<div class="task-detail-row"><input class="task-checkbox" type="checkbox" data-action="toggle-task" data-project="${safe(project.id)}" data-task="${safe(task.id)}" aria-label="標記 ${safe(task.name)} 完成" ${task.done ? "checked" : ""}><details class="task-edit-row"><summary><span class="task-title ${task.done ? "done" : ""}">${safe(task.name)}</span>${task.edited ? `<span class="badge badge-green">已修改</span>` : ""}<span class="small text-muted">${task.hours}h</span><span class="task-date ${late ? "late" : dateDiff(localISODate(), task.dueDate) <= 2 && !task.done ? "soon" : ""}">${task.done ? "已完成" : late ? dateLabel(task.dueDate) : dateLabel(task.dueDate)}</span></summary><form class="task-edit-form" data-form="project-task" data-project="${safe(project.id)}" data-stage="${safe(stage.id)}" data-task="${safe(task.id)}"><div class="task-edit-grid"><input class="input" name="name" maxlength="100" aria-label="子任務名稱" required value="${safe(task.name)}"><input class="input" name="hours" type="number" min="0.01" step="0.01" aria-label="預估時數" required value="${safe(task.hours)}"><input class="input date-field" name="dueDate" type="date" aria-label="到期日" required value="${safe(task.dueDate)}"></div><div class="task-edit-actions"><button type="button" class="btn btn-danger btn-small" data-action="delete-project-task" data-project="${safe(project.id)}" data-task="${safe(task.id)}">刪除任務</button><span class="small text-muted">${task.fromAI ? "AI 產生" : "手動新增"}</span><button class="btn btn-primary btn-small" type="submit">儲存變更</button></div></form></details></div>`;
}
function projectDetailView(id) {
  const project = getProjectById(id);
  if (!project) return `<div class="panel empty-state"><div class="empty-mark">${icon("search")}</div><h2>找不到這個專題</h2><a class="btn btn-primary" href="#/projects">返回我的專題</a></div>`;
  const progress = progressOf(project);
  const late = projectIsLate(project);
  const remaining = dateDiff(localISODate(), project.finalDeadline);
  const openTasks = allTasks(project).filter((task) => !task.done);
  const lateTasks = openTasks.filter((task) => taskIsLate(task));
  return `<div class="breadcrumb"><a href="#/projects">我的專題</a>　/　${safe(project.name)}</div>
    <div class="page-head"><div><div class="eyebrow">專題進度</div><h1>${safe(project.name)} <span class="badge ${projectStatus(project) === "done" ? "badge-green" : late ? "badge-orange" : "badge-green"}">${projectStatus(project) === "done" ? "已完成" : late ? "落後" : "進度正常"}</span></h1><p class="subhead">${safe(project.deliverables.join("、"))}　·　每週 ${safe(project.weeklyHours)} 小時　·　最終 deadline ${formatShort(project.finalDeadline)}</p></div><div class="page-actions"><button class="btn btn-secondary" data-action="edit-project" data-project="${safe(project.id)}">編輯專題資訊</button><button class="btn btn-danger" data-action="delete-project" data-project="${safe(project.id)}">刪除</button></div></div>
    <section class="panel detail-summary"><div class="detail-stat"><strong>${progress.percent}%</strong><span>整體完成度 · ${progress.doneHours} / ${progress.totalHours} 小時</span></div><div class="detail-stat"><strong>${remaining >= 0 ? remaining : `−${Math.abs(remaining)}`} 天</strong><span>距離最終 deadline</span></div><div class="detail-stat"><strong>${progress.doneTasks} / ${progress.totalTasks}</strong><span>已完成子任務</span></div><div class="detail-stat"><strong>${lateTasks.length}</strong><span>超過原定日期</span></div></section>
    ${lateTasks.length ? `<section class="panel overdue-panel" style="margin-bottom:15px"><div class="late-banner"><div><strong>${lateTasks.length} 項任務超過原定日期，可以重新排一下。</strong><p class="small text-muted" style="margin-top:4px">最早的是「${safe(lateTasks[0].name)}」（原定 ${formatShort(lateTasks[0].dueDate)}）。重新排程只會移動這些任務，其他日期不變。</p></div><button type="button" class="btn btn-secondary btn-small" data-action="reschedule-overdue" data-project="${safe(project.id)}">${icon("arrow-right")}重新排進這週</button></div></section>` : ""}
    <div class="detail-layout"><div class="stage-timeline"><div class="plan-done-step"><span class="stage-number done-number">${icon("check")}</span><div><strong>完成專題規劃</strong><span>${project.createdAt ? `${formatShort(localISODate(new Date(project.createdAt)))} 採用 AI 計畫，開始的第一步已經完成` : "採用 AI 計畫，開始的第一步已經完成"}</span></div></div>${project.stages.map((stage, index) => {
      const stageDone = stage.tasks.filter((task) => task.done).length;
      const stageLate = stageIsLate(stage);
      const stagePct = stage.tasks.reduce((sum, task) => sum + (task.done ? task.hours : 0), 0) / Math.max(1, stage.tasks.reduce((sum, task) => sum + task.hours, 0)) * 100;
      return `<details class="panel stage-progress-card ${stageLate ? "late-card" : ""}" ${index < 2 || stageLate ? "open" : ""}><summary><div class="stage-progress-head"><span class="stage-number">${index + 1}</span><div style="flex:1"><div class="project-card-head"><h3>${safe(stage.name)}</h3><span class="badge ${stageLate ? "badge-orange" : stageDone === stage.tasks.length ? "badge-green" : "badge-neutral"}">${stageLate ? "落後" : stageDone === stage.tasks.length ? "已完成" : stageDone ? "進行中" : "未開始"}</span></div><p class="stage-summary">${formatShort(stage.startDate)}–${formatShort(stage.dueDate)}　·　${stageDone} / ${stage.tasks.length} 完成</p><div class="progress-track" style="margin:8px 0 0"><div class="progress-fill ${stageLate ? "late" : ""}" style="width:${stagePct}%"></div></div></div></div></summary><div class="stage-progress-body">${stage.tasks.map((task) => detailTask(project, stage, task)).join("")}<div class="stage-footer"><button class="add-task" data-action="add-project-task" data-project="${safe(project.id)}" data-stage="${safe(stage.id)}" ${stage.tasks.length >= 5 ? "disabled" : ""}>${icon("plus")}新增子任務</button><button class="btn btn-secondary btn-small stage-edit-btn" data-action="edit-stage" data-stage="${safe(stage.id)}">${icon("edit")}編輯階段</button></div></div></details>`;
    }).join("")}</div>
      <aside class="stack"><section class="panel"><div class="section-title"><h3>專題資訊</h3><button class="icon-btn" data-action="edit-project" data-project="${safe(project.id)}" aria-label="編輯專題資訊">${icon("edit")}</button></div><dl class="project-info-list"><div><dt>要交的成品</dt><dd>${safe(project.deliverables.join("、"))}</dd></div><div><dt>每週可投入</dt><dd>${safe(project.weeklyHours)} 小時</dd></div><div><dt>評分標準與老師要求</dt><dd>${safe(project.rubric || "未提供")}</dd></div></dl></section><section class="panel"><h3>成品權重</h3><div class="weight-list" style="margin-top:12px">${project.deliverableWeights.map((item) => `<div class="weight-row"><span>${safe(item.deliverable)}<br><span class="small text-muted">${item.basis === "explicit" ? "評分標準明列" : "AI 推斷"}</span></span><strong>${safe(item.weightPercent)}%</strong><span></span></div>`).join("")}</div></section><section class="panel"><h3>AI 的安排說明</h3><p class="small text-muted" style="margin-top:7px">${safe(project.aiNote)}</p></section></aside>
    </div>`;
}
function showModal(title, content, widthClass = "") {
  const modalRoot = document.querySelector("#modal-root");
  if (!modalRoot) return;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="backdrop"><section class="modal ${widthClass}" role="dialog" aria-modal="true" aria-label="${safe(title)}"><div class="modal-head"><h2>${safe(title)}</h2><button class="icon-btn" data-action="close-modal" aria-label="關閉">${icon("x")}</button></div>${content}</section></div>`;
}
function editProjectModal(project) {
  showModal("編輯專題資訊", `<form data-form="project-info" data-project="${safe(project.id)}" class="form-grid">
    <div class="field full"><label for="edit-project-name">專題名稱</label><input class="input" id="edit-project-name" name="name" maxlength="80" required value="${safe(project.name)}"></div>
    <div class="field"><label for="edit-project-deadline">最終 deadline</label><input class="input" id="edit-project-deadline" type="date" name="finalDeadline" required value="${safe(project.finalDeadline)}"></div>
    <div class="field"><label for="edit-project-hours">每週可投入時數</label><input class="input" id="edit-project-hours" type="number" min="0.01" step="0.01" name="weeklyHours" required value="${safe(project.weeklyHours)}"></div>
    <div class="field full"><label for="edit-project-deliverables">要交的成品（以逗號分隔）</label><input class="input" id="edit-project-deliverables" name="deliverables" required value="${safe(project.deliverables.join("、"))}"><span class="help-text">修改成品清單時，成品權重會平均重設；既有階段與任務不會重排。</span></div>
    <div class="field full"><label for="edit-project-rubric">評分標準與老師的要求</label><textarea class="textarea" id="edit-project-rubric" name="rubric" maxlength="2000">${safe(project.rubric)}</textarea></div>
    <div class="form-actions field full"><button type="button" class="btn btn-quiet" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">儲存資訊</button></div></form>`);
}
function stageModal(stage) {
  showModal("編輯階段", `<form data-form="stage-info" data-stage="${safe(stage.id)}" class="form-grid">
    <div class="field full"><label for="edit-stage-name">階段名稱</label><input class="input" id="edit-stage-name" name="name" maxlength="60" required value="${safe(stage.name)}"></div>
    <div class="field"><label for="edit-stage-start">開始日期</label><input class="input" id="edit-stage-start" type="date" name="startDate" required value="${safe(stage.startDate)}"></div>
    <div class="field"><label for="edit-stage-due">階段 deadline</label><input class="input" id="edit-stage-due" type="date" name="dueDate" required value="${safe(stage.dueDate)}"></div>
    <div class="form-actions field full"><button type="button" class="btn btn-quiet" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">儲存階段</button></div></form>`);
}
function confirmDeleteModal(project) {
  showModal("刪除專題", `<p>確定刪除「<strong>${safe(project.name)}</strong>」嗎？此專題的階段與任務也會一併刪除。</p><div class="modal-actions"><button class="btn btn-quiet" data-action="close-modal">取消</button><button class="btn btn-danger" data-action="confirm-delete-project" data-project="${safe(project.id)}">刪除專題</button></div>`);
}
function render() {
  if (!state.authReady) {
    root.innerHTML = `<main class="page-wrap"><section class="panel empty-state" aria-live="polite"><h2>正在確認登入狀態…</h2></section></main>`;
    return;
  }
  if (!state.user) { loginView(); return; }
  if (state.projectsLoading) {
    root.innerHTML = `<main class="page-wrap"><section class="panel empty-state" aria-live="polite"><h2>正在載入你的專題…</h2></section></main>`;
    return;
  }
  if (state.projectsError) {
    shell(`<section class="panel empty-state"><h2>無法載入專題資料</h2><p>${safe(state.projectsError)}</p><button class="btn btn-primary" data-action="reload-projects">重新載入</button></section>`);
    return;
  }
  const route = currentRoute();
  if (route === "/login") { location.hash = "/home"; return; }
  if (route === "/new") { shell(newProjectView(), "create"); return; }
  if (route === "/plan") { shell(planView(), "create"); return; }
  if (route === "/projects") { shell(projectsView(), "projects"); return; }
  if (route.startsWith("/project/")) { shell(projectDetailView(decodeURIComponent(route.split("/")[2])), "detail"); return; }
  shell(homeView(), "home");
}
async function persistProject(project, successMessage) {
  if (blockedSave(project)) { render(); return null; }
  try {
    const saved = await saveProject(state.user.uid, project);
    render();
    toast(successMessage);
    return saved;
  } catch {
    render();
    toast("雲端儲存失敗，請確認網路、Firestore 資料庫與安全規則設定。", "error");
    return null;
  }
}

let authRevision = 0;
let unsubscribeProjectChanges = () => {};

function watchProjectChanges(uid, revision) {
  unsubscribeProjectChanges();
  unsubscribeProjectChanges = subscribeProjectChanges(uid, () => {
    if (revision === authRevision) render();
  }, (error) => {
    if (revision === authRevision) console.error("Firestore project sync failed", error);
  });
}

async function handleAuthState(firebaseUser) {
  const revision = ++authRevision;
  unsubscribeProjectChanges();
  unsubscribeProjectChanges = () => {};
  state.authReady = true;
  state.user = firebaseUser ? {
    uid: firebaseUser.uid,
    displayName: firebaseUser.displayName || "同學",
    email: firebaseUser.email || "",
    initials: (firebaseUser.displayName || firebaseUser.email || "學").slice(0, 1),
  } : null;
  state.form = null;
  state.plan = null;
  state.projectsError = null;
  state.projectsLoading = Boolean(firebaseUser);

  if (!firebaseUser) {
    clearProjectCache();
    render();
    return;
  }

  render();
  try {
    await loadProjects(firebaseUser.uid);
    if (revision === authRevision) watchProjectChanges(firebaseUser.uid, revision);
  } catch {
    state.projectsError = "讀取雲端專題失敗，請檢查網路與 Firebase Firestore 設定。";
  }
  if (revision !== authRevision) return;
  state.projectsLoading = false;
  render();
}

function saveCreateFormFromDOM() {
  const form = document.querySelector("#create-form");
  if (!form) return;
  const data = new FormData(form);
  state.form = { ...state.form, name: data.get("name") || "", finalDeadline: data.get("finalDeadline") || "", rubric: data.get("rubric") || "", weeklyHours: Number(data.get("weeklyHours")) };
}
function refreshPlanValidation() {
  const node = document.querySelector("#plan-validation");
  const button = document.querySelector('[data-action="adopt-plan"]');
  if (!node || !state.plan) return;
  const errors = validatePlan(state.plan);
  node.innerHTML = validationMarkup(errors);
  if (button) button.disabled = errors.length > 0;
}
// 雲端規則（firestore.rules）會拒絕的日期：先在前端擋下並說明原因
function cloudBlockers(project) {
  const problems = [];
  for (const stage of project.stages || []) {
    if (stage.startDate > stage.dueDate) problems.push(`「${stage.name}」階段的開始日期（${formatShort(stage.startDate)}）不能晚於階段 deadline（${formatShort(stage.dueDate)}）`);
    if (stage.dueDate > project.finalDeadline) problems.push(`「${stage.name}」階段的 deadline（${formatShort(stage.dueDate)}）不能晚於最終 deadline（${formatShort(project.finalDeadline)}）`);
    for (const task of stage.tasks || []) {
      if (task.dueDate < stage.startDate || task.dueDate > stage.dueDate) problems.push(`「${task.name}」的日期必須在「${stage.name}」階段的 ${formatShort(stage.startDate)}–${formatShort(stage.dueDate)} 之間，要改到範圍外請先調整階段日期`);
    }
  }
  return problems;
}
function blockedSave(project) {
  const problems = cloudBlockers(project);
  if (!problems.length) return false;
  toast(`無法儲存：${problems[0]}${problems.length > 1 ? `（另有 ${problems.length - 1} 項日期問題）` : ""}。`, "error");
  return true;
}
function scheduleWarnings(project) {
  const warnings = [];
  const weeks = new Map();
  let previousDue = null;
  for (const stage of project.stages || []) {
    if (stage.dueDate > project.finalDeadline || stage.tasks.some((task) => task.dueDate > project.finalDeadline)) warnings.push("部分階段或任務日期晚於最終 deadline");
    if (previousDue && stage.startDate <= previousDue) warnings.push("階段日期順序重疊");
    previousDue = stage.dueDate;
    if (stage.tasks.some((task) => task.dueDate < stage.startDate || task.dueDate > stage.dueDate)) warnings.push("部分子任務日期超出所屬階段日期");
    for (const task of stage.tasks || []) {
      const week = mondayOf(task.dueDate);
      weeks.set(week, (weeks.get(week) || 0) + Number(task.hours || 0));
    }
  }
  for (const hours of weeks.values()) if (hours > Number(project.weeklyHours) + 0.001) warnings.push("部分週的排入時數超過每週可投入上限");
  return [...new Set(warnings)];
}

function findTask(project, id) {
  for (const stage of project.stages) {
    const task = stage.tasks.find((item) => item.id === id);
    if (task) return { stage, task };
  }
  return null;
}
async function handleSubmit(event) {
  const form = event.target.closest("form");
  if (!form) return;
  if (form.id === "create-form") {
    event.preventDefault();
    saveCreateFormFromDOM();
    const formState = state.form;
    clearFieldErrors(form);
    if (!formState.name.trim()) return showFieldError(form.querySelector("#project-name"), "請輸入專題名稱。");
    if (!formState.finalDeadline || formState.finalDeadline <= localISODate()) return showFieldError(form.querySelector("#final-deadline"), "最終 deadline 必須晚於今天。");
    if (!formState.deliverables.length) return showFieldError(form.querySelector('[data-action="toggle-deliverable"]'), "請至少選擇一項成品。");
    if (!(formState.weeklyHours > 0)) return showFieldError(form.querySelector("#weekly-hours"), "每週可投入時數必須大於 0。");
    await runAIGeneration(form);
    return;
  }
  const kind = form.dataset.form;
  if (kind === "plan-task") {
    event.preventDefault();
    const stage = state.plan?.stages.find((item) => item.id === form.dataset.stage);
    const task = stage?.tasks.find((item) => item.id === form.dataset.task);
    if (!task) return;
    const data = new FormData(form);
    task.name = String(data.get("name")).trim(); task.hours = Number(data.get("hours")); task.dueDate = data.get("dueDate"); task.edited = task.fromAI ? true : task.edited;
    render(); refreshPlanValidation(); toast("草案任務已更新。"); return;
  }
  if (kind === "project-task") {
    event.preventDefault();
    const project = getProjectById(form.dataset.project);
    const found = project && findTask(project, form.dataset.task);
    if (!found) return;
    const data = new FormData(form);
    found.task.name = String(data.get("name")).trim(); found.task.hours = Number(data.get("hours")); found.task.dueDate = data.get("dueDate");
    if (found.task.fromAI) found.task.edited = true;
    if (blockedSave(project)) return;
    const warnings = scheduleWarnings(project);
    if (warnings.length && !window.confirm(`${warnings.join("；")}。儲存後不會自動改動其他日期，仍要儲存嗎？`)) return;
    project.updatedAt = new Date().toISOString(); await persistProject(project, "任務已儲存。"); return;
  }
  if (kind === "project-info") {
    event.preventDefault();
    const project = getProjectById(form.dataset.project);
    if (!project) return;
    const data = new FormData(form);
    const deliverables = [...new Set(String(data.get("deliverables")).split(/[、,，]/).map((item) => item.trim()).filter(Boolean))];
    const next = { ...project, name: String(data.get("name")).trim(), finalDeadline: data.get("finalDeadline"), weeklyHours: Number(data.get("weeklyHours")), deliverables, rubric: String(data.get("rubric") || "").trim(), updatedAt: new Date().toISOString() };
    const warnings = [];
    if (!(next.weeklyHours > 0)) return toast("每週可投入時數必須大於 0。", "error");
    if (JSON.stringify(deliverables) !== JSON.stringify(project.deliverables)) {
      const base = Math.floor(10000 / deliverables.length) / 100;
      let remaining = 100;
      next.deliverableWeights = deliverables.map((deliverable, index) => {
        const weightPercent = index === deliverables.length - 1 ? Math.round(remaining * 100) / 100 : base;
        remaining -= weightPercent;
        return { deliverable, weightPercent, basis: "inferred", rationale: "成品清單變更後平均重設" };
      });
      warnings.push("成品清單已變更，成品權重將平均重設");
    }
    if (blockedSave(next)) return;
    warnings.push(...scheduleWarnings(next));
    if (warnings.length && !window.confirm(`${[...new Set(warnings)].join("；")}。儲存後系統不會自動改期，仍要儲存嗎？`)) return;
    next.status = projectStatus(next); await persistProject(next, "專題資訊已儲存。"); return;
  }
  if (kind === "stage-info") {
    event.preventDefault();
    const route = currentRoute();
    const id = route.split("/")[2];
    const project = getProjectById(id);
    const stage = state.plan?.stages.find((item) => item.id === form.dataset.stage) || project?.stages.find((item) => item.id === form.dataset.stage);
    if (!stage) return;
    const data = new FormData(form); stage.name = String(data.get("name")).trim(); stage.startDate = data.get("startDate"); stage.dueDate = data.get("dueDate");
    if (state.plan) { render(); refreshPlanValidation(); toast("草案階段已更新。"); }
    else if (project) { if (blockedSave(project)) return; const warnings = scheduleWarnings(project); if (warnings.length && !window.confirm(`${warnings.join("；")}。儲存後不會自動改期，仍要儲存嗎？`)) return; project.updatedAt = new Date().toISOString(); await persistProject(project, "階段已儲存。"); }
  }
}
async function handleClick(event) {
  const actionNode = event.target.closest("[data-action]");
  if (!actionNode) return;
  const action = actionNode.dataset.action;
  if (action === "login") {
    actionNode.disabled = true; actionNode.textContent = "正在連線 Google…";
    try {
      await signInWithGoogle();
      state.form = null; state.plan = null;
      toast("Google 登入成功。");
    } catch (error) {
      render();
      toast(authErrorMessage(error), "error");
    }
    return;
  }
  if (action === "toggle-menu") { state.navOpen = !state.navOpen; render(); return; }
  if (action === "toggle-user-menu") { state.userMenu = !state.userMenu; render(); return; }
  if (action === "logout") {
    try { await signOutUser(); state.userMenu = false; location.hash = "/login"; }
    catch { toast("登出暫時無法完成，請重試。", "error"); }
    return;
  }
  if (action === "reload-projects") {
    if (!state.user) return;
    state.projectsLoading = true; state.projectsError = null; render();
    try { await loadProjects(state.user.uid); watchProjectChanges(state.user.uid, authRevision); }
    catch { state.projectsError = "請檢查網路連線與 Firebase Firestore 設定後重試。"; }
    state.projectsLoading = false; render(); return;
  }
  if (action === "cancel-create") { state.form = null; state.plan = null; routeTo("/home"); return; }
  if (action === "toggle-deliverable") {
    saveCreateFormFromDOM(); const value = actionNode.dataset.value;
    state.form.deliverables = state.form.deliverables.includes(value) ? state.form.deliverables.filter((item) => item !== value) : [...state.form.deliverables, value]; render(); return;
  }
  if (action === "remove-deliverable") { saveCreateFormFromDOM(); state.form.deliverables = state.form.deliverables.filter((item) => item !== actionNode.dataset.value); render(); return; }
  if (action === "add-deliverable") {
    saveCreateFormFromDOM(); const input = document.querySelector("#other-deliverable"); const value = input?.value.trim();
    if (!value) return toast("請輸入成品名稱。", "error");
    if (!state.form.deliverables.includes(value)) state.form.deliverables.push(value);
    state.form.otherDeliverable = ""; render(); return;
  }
  if (action === "preset-hours") { saveCreateFormFromDOM(); state.form.weeklyHours = Number(actionNode.dataset.hours); render(); return; }
  if (action === "return-to-form") { state.plan = null; routeTo("/new"); return; }
  if (action === "adopt-plan") {
    if (!state.plan) return;
    const errors = validatePlan(state.plan);
    if (errors.length) { refreshPlanValidation(); return toast("請先修正草案中的排程問題。", "error"); }
    const project = { ...state.plan, id: `project-${Date.now().toString(36)}`, status: "active", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const saved = await persistProject(project, "計畫已採用並開始追蹤。");
    if (!saved) return;
    state.plan = null; state.form = null; routeTo(`/project/${saved.id}`); return;
  }
  if (action === "add-project-task") {
    const project = getProjectById(actionNode.dataset.project); const stage = project?.stages.find((item) => item.id === actionNode.dataset.stage); if (!project || !stage) return;
    if (stage.tasks.length >= 5) return toast("每階段最多 5 個子任務。", "error");
    stage.tasks.push({ id: `manual-${Date.now().toString(36)}`, name: "新增子任務", hours: Math.min(1, Number(project.weeklyHours)), dueDate: stage.dueDate, done: false, edited: false, fromAI: false });
    if (blockedSave(project)) { stage.tasks.pop(); return; }
    const warnings = scheduleWarnings(project);
    if (warnings.length && !window.confirm(`${warnings.join("；")}。新增任務後不會自動調整其他日期，仍要新增嗎？`)) { stage.tasks.pop(); return; }
    project.updatedAt = new Date().toISOString(); await persistProject(project, "已新增子任務，請展開後編輯內容。"); return;
  }
  if (action === "delete-project-task") {
    const project = getProjectById(actionNode.dataset.project); if (!project) return;
    if (allTasks(project).length <= 1) return toast("至少保留一個子任務，才能計算專題完成度。", "error");
    const owner = project.stages.find((stage) => stage.tasks.some((task) => task.id === actionNode.dataset.task));
    if (owner?.tasks.length <= 2) return toast("每個階段需保留至少兩個子任務。", "error");
    for (const stage of project.stages) stage.tasks = stage.tasks.filter((task) => task.id !== actionNode.dataset.task);
    project.status = projectStatus(project); project.updatedAt = new Date().toISOString(); await persistProject(project, "子任務已刪除。"); return;
  }
  if (action === "add-plan-task") {
    const stage = state.plan?.stages.find((item) => item.id === actionNode.dataset.stage); if (!stage || stage.tasks.length >= 5) return;
    stage.tasks.push({ id: `manual-${Date.now().toString(36)}`, name: "新增子任務", hours: Math.min(1, Number(state.plan.weeklyHours)), dueDate: stage.dueDate, done: false, edited: false, fromAI: false }); render(); return;
  }
  if (action === "delete-plan-task") {
    const stage = state.plan?.stages.find((item) => item.id === actionNode.dataset.stage); if (!stage) return;
    stage.tasks = stage.tasks.filter((task) => task.id !== actionNode.dataset.task); render(); return;
  }
  if (action === "edit-stage") {
    const stage = state.plan?.stages.find((item) => item.id === actionNode.dataset.stage) || getProjects().flatMap((project) => project.stages).find((item) => item.id === actionNode.dataset.stage);
    if (stage) { state.editingStageId = stage.id; stageModal(stage); } return;
  }
  if (action === "retry-lite-model") {
    const form = document.querySelector("#create-form");
    if (!form) return;
    saveCreateFormFromDOM();
    await runAIGeneration(form, [LITE_MODEL_NAME]);
    return;
  }
  if (action === "use-late-plan") {
    if (!state.latePlan) return;
    state.plan = state.latePlan; state.latePlan = null; state.planSource = "ai";
    routeTo("/plan");
    return;
  }
  if (action === "use-template-plan") {
    const form = document.querySelector("#create-form");
    if (form) saveCreateFormFromDOM();
    actionNode.disabled = true;
    try {
      const plan = await generateMockPlan({ ...state.form, deliverables: [...state.form.deliverables] });
      for (const stage of plan.stages) for (const task of stage.tasks) task.fromAI = false;
      plan.aiNote = `此草案由內建範本產生（AI 暫時無法使用）。${plan.aiNote.replace(/^此為前端模擬規劃。/, "")}`;
      state.plan = plan; state.planSource = "template";
      routeTo("/plan");
    } catch (error) {
      actionNode.disabled = false;
      toast(error.message || "範本暫時無法產生草案，請調整輸入後再試。", "error");
    }
    return;
  }
  if (action === "reschedule-overdue") {
    const today = localISODate();
    const targets = getProjects().filter((project) => projectStatus(project) === "active" && (!actionNode.dataset.project || project.id === actionNode.dataset.project));
    const plans = targets.map((project) => ({ project, late: project.stages.flatMap((stage) => stage.tasks.filter((task) => taskIsLate(task, today)).map((task) => ({ stage, task }))).sort((a, b) => a.task.dueDate.localeCompare(b.task.dueDate)) })).filter((item) => item.late.length);
    const count = plans.reduce((sum, item) => sum + item.late.length, 0);
    if (!count) return;
    for (const { project, late } of plans) {
      const span = Math.max(1, Math.min(7, dateDiff(today, project.finalDeadline) + 1));
      late.forEach(({ stage, task }, index) => {
        const next = addDays(today, Math.floor((index * span) / late.length));
        task.dueDate = next > project.finalDeadline ? project.finalDeadline : next;
        task.edited = true;
        if (stage.dueDate < task.dueDate) stage.dueDate = task.dueDate;
      });
    }
    const warnings = [...new Set(plans.flatMap(({ project }) => scheduleWarnings(project)))];
    const lastDay = addDays(today, 6);
    if (!window.confirm(`要把 ${count} 項任務重新排到 ${formatShort(today)}–${formatShort(lastDay)} 嗎？必要時會延長所屬階段的期限。${warnings.length ? `\n\n提醒：${warnings.join("；")}。` : ""}`)) { await loadProjects(state.user.uid); render(); return; }
    for (const { project } of plans) { project.updatedAt = new Date().toISOString(); await saveProject(state.user.uid, project); }
    render(); toast(`已重新排好 ${count} 項任務，從今天開始一件一件來。`);
    return;
  }
  if (action === "toggle-task" && actionNode.matches("input")) {
    const project = getProjectById(actionNode.dataset.project); if (!project) return;
    const found = findTask(project, actionNode.dataset.task); if (!found) return;
    found.task.done = actionNode.checked; project.status = projectStatus(project); project.updatedAt = new Date().toISOString(); await persistProject(project, found.task.done ? completionMessage(project, found.stage) : "已取消完成標記。"); return;
  }
  if (action === "edit-project") { const project = getProjectById(actionNode.dataset.project); if (project) editProjectModal(project); return; }
  if (action === "delete-project") { const project = getProjectById(actionNode.dataset.project); if (project) confirmDeleteModal(project); return; }
  if (action === "confirm-delete-project") {
    const id = actionNode.dataset.project;
    try {
      await deleteProject(state.user.uid, id);
      state.plan = null; state.form = null; routeTo("/projects"); render(); toast("專題已刪除。");
    } catch { toast("刪除失敗，專題仍保留在雲端。", "error"); }
    return;
  }
  if (action === "close-modal") { document.querySelector("#modal-root").innerHTML = ""; return; }
  if (action === "backdrop" && event.target === actionNode) { actionNode.remove(); return; }
  if (action === "toggle-completed") { state.showCompleted = !state.showCompleted; render(); return; }
}
function handleInput(event) {
  const errorField = event.target.closest?.(".field.has-error");
  if (errorField) { errorField.classList.remove("has-error"); errorField.querySelector(".field-error")?.remove(); event.target.removeAttribute("aria-invalid"); event.target.removeAttribute("aria-describedby"); }
  const target = event.target;
  if (target.id === "create-form" || target.closest("#create-form")) {
    saveCreateFormFromDOM();
    if (target.id === "other-deliverable") state.form.otherDeliverable = target.value;
    const count = document.querySelector("#rubric-count"); const rubric = document.querySelector("#rubric");
    if (count && rubric) count.textContent = `${rubric.value.length} / 2000 字`;
  }
  if (target.matches("[data-weight-index]")) {
    const index = Number(target.dataset.weightIndex);
    if (state.plan?.deliverableWeights[index]) { state.plan.deliverableWeights[index].weightPercent = Number(target.value); refreshPlanValidation(); }
  }
}
function bindEvents() {
  document.addEventListener("click", handleClick);
  document.addEventListener("submit", handleSubmit);
  document.addEventListener("input", handleInput);
  document.addEventListener("change", (event) => { if (event.target.matches("[data-weight-index]")) handleInput(event); });
  window.addEventListener("hashchange", () => { state.navOpen = false; if (currentRoute() !== "/plan") state.plan = null; render(); });
}
bindEvents();
render();
watchAuthState(handleAuthState, () => {
  unsubscribeProjectChanges();
  unsubscribeProjectChanges = () => {};
  state.authReady = true;
  state.user = null;
  state.projectsLoading = false;
  clearProjectCache();
  render();
  toast("無法確認 Google 登入狀態，請重新載入頁面。", "error");
});
