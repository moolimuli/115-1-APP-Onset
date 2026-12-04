import { clone, projectStatus } from "../lib/utils.js";

const prefix = "onset.projects.v1:";

const task = (id, name, hours, dueDate, done = false, fromAI = true, edited = false) => ({ id, name, hours, dueDate, done, edited, fromAI });
const stage = (id, name, startDate, dueDate, tasks) => ({ id, name, startDate, dueDate, tasks });

function sampleProjects() {
  const market = {
    id: "market-report",
    name: "行銷學期末報告",
    finalDeadline: "2026-12-22",
    deliverables: ["書面報告", "口頭簡報"],
    deliverableWeights: [
      { deliverable: "書面報告", weightPercent: 60, basis: "explicit", rationale: "評分標準明列 60%" },
      { deliverable: "口頭簡報", weightPercent: 40, basis: "explicit", rationale: "評分標準明列 40%" },
    ],
    rubric: "書面報告 60%（需包含 STP 分析與 4P 策略）、口頭簡報 40%（10 分鐘）。需引用至少三篇產業資料，12/22 上課前繳交。",
    weeklyHours: 10,
    status: "active",
    aiNote: "書面報告佔 60%，因此撰寫報告安排較多時數；簡報練習排在報告完成後，並在最終 deadline 前保留 2 天緩衝。",
    createdAt: "2026-11-28T08:00:00.000Z",
    updatedAt: "2026-12-04T08:00:00.000Z",
    stages: [
      stage("m-s1", "資料蒐集", "2026-11-28", "2026-12-03", [
        task("m-t1", "確認報告品牌與題目", 2, "2026-11-28", true),
        task("m-t2", "蒐集三篇產業資料", 4, "2026-12-01", true),
        task("m-t3", "整理競品資訊", 3, "2026-12-03"),
      ]),
      stage("m-s2", "分析", "2026-12-04", "2026-12-09", [
        task("m-t4", "STP 分析", 3, "2026-12-05"),
        task("m-t5", "4P 策略分析", 5, "2026-12-08"),
        task("m-t6", "對照評分標準檢查", 1, "2026-12-09", false, true, true),
      ]),
      stage("m-s3", "撰寫報告", "2026-12-10", "2026-12-16", [
        task("m-t7", "撰寫報告初稿", 6, "2026-12-14"),
        task("m-t8", "修訂內容與引用格式", 2, "2026-12-16"),
      ]),
      stage("m-s4", "簡報準備", "2026-12-17", "2026-12-20", [
        task("m-t9", "製作 10 分鐘簡報", 3, "2026-12-18"),
        task("m-t10", "練習口頭報告", 2, "2026-12-20"),
      ]),
    ],
  };
  const appProject = {
    id: "app-project-b",
    name: "APP 設計 Project B",
    finalDeadline: "2026-12-16",
    deliverables: ["程式／網站", "簡報"],
    deliverableWeights: [
      { deliverable: "程式／網站", weightPercent: 70, basis: "inferred", rationale: "依專題主要成果推估" },
      { deliverable: "簡報", weightPercent: 30, basis: "inferred", rationale: "依成果展示需求推估" },
    ],
    rubric: "完成網頁應用程式，並於課堂展示。",
    weeklyHours: 8,
    status: "active",
    aiNote: "主要時數安排於功能開發與測試，最後預留時間準備展示。",
    createdAt: "2026-11-20T08:00:00.000Z",
    updatedAt: "2026-12-04T08:00:00.000Z",
    stages: [
      stage("a-s1", "需求與介面", "2026-11-24", "2026-11-30", [
        task("a-t1", "整理功能需求", 3, "2026-11-26", true),
        task("a-t2", "完成主要畫面草稿", 3, "2026-11-29", true),
      ]),
      stage("a-s2", "核心功能", "2026-12-01", "2026-12-08", [
        task("a-t3", "建立專題資料流程", 3, "2026-12-03", true),
        task("a-t4", "完成登入與資料儲存畫面", 4, "2026-12-07", true),
      ]),
      stage("a-s3", "AI 與整合", "2026-12-09", "2026-12-12", [
        task("a-t5", "串接 Gemini 專題拆解", 3, "2026-12-09"),
        task("a-t6", "驗證錯誤情境與回應", 2, "2026-12-11"),
      ]),
      stage("a-s4", "測試與發表", "2026-12-13", "2026-12-14", [
        task("a-t7", "完成操作測試", 2, "2026-12-13"),
        task("a-t8", "整理展示內容", 2, "2026-12-14"),
      ]),
    ],
  };
  const analysis = {
    id: "system-analysis",
    name: "系統分析期末專題",
    finalDeadline: "2027-01-05",
    deliverables: ["書面報告", "口頭簡報"],
    deliverableWeights: [
      { deliverable: "書面報告", weightPercent: 70, basis: "inferred", rationale: "依課程常見評量方式推估" },
      { deliverable: "口頭簡報", weightPercent: 30, basis: "inferred", rationale: "依成果展示需求推估" },
    ],
    rubric: "完成需求分析、使用案例圖與期末報告。",
    weeklyHours: 6,
    status: "active",
    aiNote: "先整理需求與使用情境，再完成分析文件和簡報。",
    createdAt: "2026-11-30T08:00:00.000Z",
    updatedAt: "2026-12-04T08:00:00.000Z",
    stages: [
      stage("s-s1", "需求分析", "2026-12-01", "2026-12-14", [
        task("s-t1", "訪談使用者並整理需求", 4, "2026-12-08", true),
        task("s-t2", "完成使用案例圖初稿", 3, "2026-12-10"),
      ]),
      stage("s-s2", "系統設計", "2026-12-15", "2026-12-24", [
        task("s-t3", "整理系統功能與資料需求", 4, "2026-12-18"),
        task("s-t4", "確認畫面流程與欄位", 3, "2026-12-22"),
      ]),
      stage("s-s3", "成果整理", "2026-12-25", "2027-01-02", [
        task("s-t5", "撰寫分析報告", 5, "2026-12-29"),
        task("s-t6", "檢查格式並準備簡報", 3, "2027-01-02"),
      ]),
    ],
  };
  const finance = {
    id: "finance-case",
    name: "財務管理個案分析",
    finalDeadline: "2026-11-20",
    deliverables: ["個案分析報告"],
    deliverableWeights: [{ deliverable: "個案分析報告", weightPercent: 100, basis: "inferred", rationale: "唯一指定成品" }],
    rubric: "個案分析與課堂報告。",
    weeklyHours: 5,
    status: "done",
    aiNote: "先分析個案資料，再完成報告。",
    createdAt: "2026-10-22T08:00:00.000Z",
    updatedAt: "2026-11-20T08:00:00.000Z",
    stages: [
      stage("f-s1", "資料整理", "2026-10-25", "2026-11-01", [task("f-t1", "整理財務資料", 2, "2026-10-29", true)]),
      stage("f-s2", "分析", "2026-11-02", "2026-11-08", [task("f-t2", "完成指標比較", 3, "2026-11-06", true)]),
      stage("f-s3", "撰寫", "2026-11-09", "2026-11-15", [task("f-t3", "撰寫個案分析", 4, "2026-11-13", true)]),
      stage("f-s4", "檢查與提交", "2026-11-16", "2026-11-18", [task("f-t4", "檢查格式並提交", 1, "2026-11-18", true)]),
    ],
  };
  const org = {
    id: "org-behavior",
    name: "組織行為小組報告",
    finalDeadline: "2026-11-06",
    deliverables: ["書面報告", "口頭簡報"],
    deliverableWeights: [
      { deliverable: "書面報告", weightPercent: 60, basis: "inferred", rationale: "依主要成果推估" },
      { deliverable: "口頭簡報", weightPercent: 40, basis: "inferred", rationale: "依展示需求推估" },
    ],
    rubric: "小組報告與簡報。",
    weeklyHours: 4,
    status: "done",
    aiNote: "完成資料整理、報告撰寫與課堂簡報。",
    createdAt: "2026-10-10T08:00:00.000Z",
    updatedAt: "2026-11-06T08:00:00.000Z",
    stages: [
      stage("o-s1", "資料蒐集", "2026-10-15", "2026-10-22", [task("o-t1", "蒐集案例資料", 2, "2026-10-20", true)]),
      stage("o-s2", "報告製作", "2026-10-23", "2026-10-31", [task("o-t2", "完成報告內容", 4, "2026-10-29", true)]),
      stage("o-s3", "簡報與發表", "2026-11-01", "2026-11-05", [task("o-t3", "製作並練習簡報", 3, "2026-11-04", true)]),
    ],
  };
  return [market, appProject, analysis, finance, org];
}

function storageKey(uid) {
  return `${prefix}${uid}`;
}

export function listProjects(uid) {
  const key = storageKey(uid);
  let stored = localStorage.getItem(key);
  if (!stored) {
    const seeded = sampleProjects();
    localStorage.setItem(key, JSON.stringify(seeded));
    stored = JSON.stringify(seeded);
  }
  try {
    return clone(JSON.parse(stored));
  } catch {
    const seeded = sampleProjects();
    localStorage.setItem(key, JSON.stringify(seeded));
    return clone(seeded);
  }
}

export function getProject(uid, id) {
  return listProjects(uid).find((project) => project.id === id) || null;
}

export function saveProject(uid, project) {
  const projects = listProjects(uid);
  const value = clone(project);
  value.status = projectStatus(value);
  const index = projects.findIndex((item) => item.id === value.id);
  if (index >= 0) projects[index] = value;
  else projects.unshift(value);
  localStorage.setItem(storageKey(uid), JSON.stringify(projects));
  return clone(value);
}

export function deleteProject(uid, id) {
  const projects = listProjects(uid).filter((project) => project.id !== id);
  localStorage.setItem(storageKey(uid), JSON.stringify(projects));
}
