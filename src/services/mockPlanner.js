import { addDays, bufferDays, dateDiff, localISODate, mondayOf } from "../lib/utils.js";

const roundQuarter = (n) => Math.round(n * 4) / 4;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isValidISODate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function inferWeights(deliverables, rubric) {
  const explicit = deliverables.map((deliverable) => {
    const regex = new RegExp(`${escapeRegex(deliverable)}[^\\d%]{0,24}(\\d{1,3}(?:\\.\\d{1,2})?)\\s*%`);
    const match = rubric.match(regex);
    return match ? Number(match[1]) : null;
  });
  const explicitSum = explicit.reduce((sum, weight) => sum + (weight ?? 0), 0);
  if (explicit.every((weight) => weight !== null)) {
    return deliverables.map((deliverable, index) => ({ deliverable, weightPercent: explicit[index], basis: "explicit", rationale: `評分標準明列 ${explicit[index]}%` }));
  }
  const missingIndexes = explicit.map((weight, index) => weight === null ? index : -1).filter((index) => index >= 0);
  if (explicit.some((weight) => weight !== null)) {
    const remaining = Math.max(0, 100 - explicitSum);
    const share = remaining / missingIndexes.length;
    let assigned = 0;
    return deliverables.map((deliverable, index) => {
      if (explicit[index] !== null) return { deliverable, weightPercent: explicit[index], basis: "explicit", rationale: `評分標準明列 ${explicit[index]}%` };
      const weightPercent = index === missingIndexes.at(-1) ? Math.round((remaining - assigned) * 100) / 100 : Math.round(share * 100) / 100;
      assigned += weightPercent;
      return { deliverable, weightPercent, basis: "inferred", rationale: `保留評分標準明列的 ${explicitSum}%，推估其餘比重` };
    });
  }
  const inferenceTerms = [
    { applies: /書面|報告|論文|分析|文件/, terms: /書面|報告|論文|分析|文件/g },
    { applies: /簡報|口頭|演講|發表|展示/, terms: /簡報|口頭|演講|發表|展示/g },
    { applies: /程式|網站|系統|應用|app/i, terms: /程式|網站|系統|功能|開發|應用|app/gi },
    { applies: /影片|影音|影像/, terms: /影片|影音|影像|拍攝|剪輯/g },
    { applies: /海報|圖片|設計/, terms: /海報|圖片|設計|視覺/g },
  ];
  const scores = deliverables.map((deliverable) => {
    const category = inferenceTerms.find((item) => item.applies.test(deliverable));
    const matches = category && rubric.trim() ? rubric.match(category.terms) || [] : [];
    const directMentions = rubric.trim() ? rubric.match(new RegExp(escapeRegex(deliverable), "g")) || [] : [];
    return 1 + matches.length + directMentions.length;
  });
  const totalScore = scores.reduce((sum, score) => sum + score, 0);
  let assigned = 0;
  return deliverables.map((deliverable, index) => {
    const weightPercent = index === deliverables.length - 1 ? Math.round((100 - assigned) * 100) / 100 : Math.round((scores[index] / totalScore * 100) * 100) / 100;
    assigned += weightPercent;
    const rationale = rubric.trim() ? (scores[index] > 1 ? "依評分標準中與成品相關的描述推估" : "評分標準未提供可辨識的成品比重線索，依成品分配推估") : "未提供評分標準，依成品重要性平均推估";
    return { deliverable, weightPercent, basis: "inferred", rationale };
  });
}

function stageDefinitions(primaryDeliverable, count = 4) {
  const base = [
    { name: "資料與需求盤點", tasks: ["整理作業要求與評分標準", "蒐集並整理必要資料"] },
    { name: "分析與規劃", tasks: ["整理資料並形成核心分析", "確認成果大綱與工作順序"] },
    { name: "主要成果製作", tasks: [`製作${primaryDeliverable}初稿`, "完成其他交付內容"] },
    { name: "檢查與交付", tasks: ["依評分標準檢查並修正", "整理格式並準備提交"] },
  ];
  return base.slice(0, count);
}

export function validatePlan(plan, today = localISODate()) {
  const errors = [];
  const stages = Array.isArray(plan.stages) ? plan.stages : [];
  const weights = Array.isArray(plan.deliverableWeights) ? plan.deliverableWeights : [];
  const deliverables = Array.isArray(plan.deliverables) ? plan.deliverables : [];
  if (!stages.length || stages.length < 3 || stages.length > 6) errors.push("階段數需介於 3 到 6 個。");
  if (typeof plan.name !== "string" || !plan.name.trim()) errors.push("專題名稱不可空白。");
  if (deliverables.some((item) => typeof item !== "string" || !item.trim())) errors.push("成品名稱不可空白。");
  if (!isValidISODate(plan.finalDeadline) || plan.finalDeadline <= today) errors.push("最終 deadline 必須是有效日期且晚於今天。");
  if (!(Number.isFinite(Number(plan.weeklyHours)) && Number(plan.weeklyHours) > 0)) errors.push("每週可投入時數必須是大於 0 的數字。");
  if (!deliverables.length || weights.length !== deliverables.length || weights.some((item, index) => item?.deliverable !== deliverables[index])) errors.push("成品權重必須逐項對應所有成品。");
  if (!weights.length) errors.push("至少需要一項成品權重。");
  const validWeights = weights.every((item) => Number.isFinite(Number(item?.weightPercent)) && Number(item.weightPercent) >= 0 && Number(item.weightPercent) <= 100);
  if (!validWeights) errors.push("每項成品權重必須介於 0% 至 100%。");
  const weightSum = weights.reduce((sum, item) => sum + Number(item?.weightPercent), 0);
  if (!Number.isFinite(weightSum) || Math.abs(weightSum - 100) > 0.01) errors.push(`成品權重目前合計 ${Number.isFinite(weightSum) ? weightSum : "無效"}%，需調整為 100%。`);
  const lastAllowed = isValidISODate(plan.finalDeadline) ? addDays(plan.finalDeadline, -bufferDays(plan.finalDeadline, today)) : "";
  let previousDue = null;
  for (const [index, stage] of stages.entries()) {
    const stageName = stage?.name || `第 ${index + 1} 階段`;
    const tasks = Array.isArray(stage?.tasks) ? stage.tasks : [];
    if (tasks.length < 2 || tasks.length > 5) errors.push(`「${stageName}」子任務需介於 2 到 5 個。`);
    const validStageDates = isValidISODate(stage?.startDate) && isValidISODate(stage?.dueDate);
    if (typeof stage?.name !== "string" || !stage.name.trim()) errors.push(`第 ${index + 1} 階段名稱不可空白。`);
    if (!validStageDates || stage.startDate > stage.dueDate) errors.push(`「${stageName}」階段日期格式或順序錯誤。`);
    if (isValidISODate(stage?.startDate) && stage.startDate < today) errors.push(`「${stageName}」開始日不可早於今天。`);
    if (previousDue && validStageDates && stage.startDate <= previousDue) errors.push(`「${stageName}」與前一階段日期重疊或順序錯誤。`);
    if (validStageDates && lastAllowed && stage.dueDate > lastAllowed) errors.push(`「${stageName}」需在緩衝截止日 ${lastAllowed} 前結束。`);
    if (validStageDates) previousDue = stage.dueDate;
    for (const task of tasks) {
      if (!task || typeof task !== "object") { errors.push(`「${stageName}」有子任務資料格式錯誤。`); continue; }
      if (typeof task?.name !== "string" || !task.name.trim()) errors.push("子任務名稱不可空白。");
      if (!(Number.isFinite(Number(task?.hours)) && Number(task.hours) > 0)) errors.push(`「${task?.name || "未命名任務"}」估時必須是大於 0 的數字。`);
      if (!isValidISODate(task?.dueDate) || !validStageDates || task.dueDate < stage.startDate || task.dueDate > stage.dueDate || task.dueDate > plan.finalDeadline) errors.push(`「${task?.name || "未命名任務"}」日期須為有效日期，並落在所屬階段及最終期限內。`);
    }
  }
  const byWeek = new Map();
  for (const stage of stages) {
    for (const task of Array.isArray(stage?.tasks) ? stage.tasks : []) {
      if (!task || !isValidISODate(task.dueDate) || !Number.isFinite(Number(task.hours))) continue;
      const week = mondayOf(task.dueDate);
      byWeek.set(week, (byWeek.get(week) || 0) + Number(task.hours || 0));
    }
  }
  for (const [week, hours] of byWeek) {
    if (hours > Number(plan.weeklyHours) + 0.001) errors.push(`${week} 起的當週排入 ${roundQuarter(hours)} 小時，超過每週 ${plan.weeklyHours} 小時上限。`);
  }
  return [...new Set(errors)];
}

export async function generateMockPlan(input) {
  await new Promise((resolve) => setTimeout(resolve, 650));
  const today = localISODate();
  if (!isValidISODate(input.finalDeadline) || input.finalDeadline <= today) throw new Error("最終 deadline 必須是有效日期且晚於今天。請調整後再試。");
  if (!(Number.isFinite(Number(input.weeklyHours)) && Number(input.weeklyHours) > 0)) throw new Error("每週可投入時數必須大於 0，請調整後再試。");
  if (!Array.isArray(input.deliverables) || !input.deliverables.length) throw new Error("請至少選擇一項成品，再產生計畫。");
  const daysLeft = dateDiff(today, input.finalDeadline);
  const margin = bufferDays(input.finalDeadline, today);
  const lastAllowed = addDays(input.finalDeadline, -margin);
  if (daysLeft < 1 || lastAllowed < today) {
    throw new Error("最終 deadline 太近，無法在預留緩衝後安排階段。請延後 deadline 再試。");
  }
  const deliverables = input.deliverables.length ? input.deliverables : ["課程成果"];
  const definitions = stageDefinitions(deliverables[0], 4);
  const weeklyHours = Number(input.weeklyHours);
  const hoursPerTask = Math.max(0.01, roundQuarter(clamp(weeklyHours / 4, 0.01, 4)));
  const stages = [];
  let cursor = today;
  let currentWeek = mondayOf(cursor);
  let usedThisWeek = 0;
  let id = 0;
  for (const definition of definitions) {
    const tasks = [];
    for (const name of definition.tasks) {
      let guard = 0;
      while (usedThisWeek + hoursPerTask > weeklyHours + 0.001) {
        currentWeek = addDays(currentWeek, 7);
        cursor = currentWeek;
        usedThisWeek = 0;
        guard += 1;
        if (guard > 20) throw new Error("每週可投入時數太少，無法完成最低數量的子任務；請增加可投入時數或延後 deadline。");
      }
      if (cursor > lastAllowed) throw new Error("目前期限不足以安排所有階段並保留緩衝；請延後 deadline 或增加每週可投入時數。");
      if (mondayOf(cursor) !== currentWeek) {
        currentWeek = mondayOf(cursor);
        usedThisWeek = 0;
      }
      tasks.push({ id: `draft-task-${++id}`, name, hours: hoursPerTask, dueDate: cursor, done: false, edited: false, fromAI: true });
      usedThisWeek += hoursPerTask;
      const next = addDays(cursor, 1);
      cursor = mondayOf(next) === currentWeek ? next : addDays(currentWeek, 7);
      if (cursor <= lastAllowed && cursor > addDays(currentWeek, 6)) {
        currentWeek = addDays(currentWeek, 7);
        cursor = currentWeek;
        usedThisWeek = 0;
      }
    }
    const startDate = tasks[0].dueDate;
    const dueDate = tasks[tasks.length - 1].dueDate;
    stages.push({ id: `draft-stage-${stages.length + 1}`, name: definition.name, startDate, dueDate, tasks });
    cursor = addDays(dueDate, 1);
    if (mondayOf(cursor) !== currentWeek) {
      currentWeek = mondayOf(cursor);
      usedThisWeek = 0;
    }
  }
  const plan = {
    id: "",
    name: input.name.trim(),
    finalDeadline: input.finalDeadline,
    deliverables,
    deliverableWeights: inferWeights(deliverables, input.rubric),
    rubric: input.rubric.trim(),
    weeklyHours,
    status: "active",
    stages,
    aiNote: input.rubric.trim()
      ? "此為前端模擬規劃。已優先參考你貼上的評分標準；每項成品比重可編修，任務估時或日期調整後不會自動重排。"
      : "此為前端模擬規劃。你未提供評分標準，成品比重先平均推估；採用前可自行編修。",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const errors = validatePlan(plan, today);
  if (errors.length) throw new Error(errors[0]);
  return plan;
}
