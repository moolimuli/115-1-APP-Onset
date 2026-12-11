import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { firebaseApp } from "../lib/firebase.js";
import { clone, projectStatus } from "../lib/utils.js";

export const db = getFirestore(firebaseApp);

let cacheUid = null;
let projectCache = [];
const createdAtByProject = new Map();
let activeProjectSubscription = null;

function projectsCollection(uid) {
  return collection(db, "users", uid, "projects");
}

function stagesCollection(projectRef) {
  return collection(projectRef, "stages");
}

function tasksCollection(stageRef) {
  return collection(stageRef, "tasks");
}

export function subscribeProjectChanges(uid, onChange, onError = () => {}) {
  activeProjectSubscription?.stop();

  const subscription = {
    uid,
    disposed: false,
    timer: null,
    projectsUnsubscribe: null,
    projectWatchers: new Map(),
    stop: null,
  };

  const reportError = (error) => {
    if (!subscription.disposed) onError(error);
  };

  const scheduleRefresh = () => {
    if (subscription.disposed) return;
    clearTimeout(subscription.timer);
    subscription.timer = setTimeout(async () => {
      if (subscription.disposed) return;
      try {
        await loadProjects(uid);
        if (!subscription.disposed && activeProjectSubscription === subscription) {
          onChange(listProjects(uid));
        }
      } catch (error) {
        reportError(error);
      }
    }, 180);
  };

  const stopProjectWatcher = (watcher) => {
    watcher.stagesUnsubscribe?.();
    for (const stageWatcher of watcher.stageWatchers.values()) {
      stageWatcher.tasksUnsubscribe?.();
    }
  };

  const watchProject = (projectId) => {
    const projectRef = doc(db, "users", uid, "projects", projectId);
    const watcher = { stagesUnsubscribe: null, stageWatchers: new Map(), hasSnapshot: false };

    watcher.stagesUnsubscribe = onSnapshot(stagesCollection(projectRef), (snapshot) => {
      const stageIds = new Set(snapshot.docs.map((stage) => stage.id));
      for (const [stageId, stageWatcher] of watcher.stageWatchers) {
        if (!stageIds.has(stageId)) {
          stageWatcher.tasksUnsubscribe?.();
          watcher.stageWatchers.delete(stageId);
        }
      }

      for (const stageSnapshot of snapshot.docs) {
        if (watcher.stageWatchers.has(stageSnapshot.id)) continue;
        const stageRef = doc(projectRef, "stages", stageSnapshot.id);
        const stageWatcher = { tasksUnsubscribe: null };
        let hasTaskSnapshot = false;
        stageWatcher.tasksUnsubscribe = onSnapshot(tasksCollection(stageRef), () => {
          if (hasTaskSnapshot) scheduleRefresh();
          hasTaskSnapshot = true;
        }, reportError);
        watcher.stageWatchers.set(stageSnapshot.id, stageWatcher);
      }

      if (watcher.hasSnapshot) scheduleRefresh();
      watcher.hasSnapshot = true;
    }, reportError);

    return watcher;
  };

  subscription.stop = () => {
    if (subscription.disposed) return;
    subscription.disposed = true;
    clearTimeout(subscription.timer);
    subscription.projectsUnsubscribe?.();
    for (const watcher of subscription.projectWatchers.values()) stopProjectWatcher(watcher);
    subscription.projectWatchers.clear();
    if (activeProjectSubscription === subscription) activeProjectSubscription = null;
  };

  activeProjectSubscription = subscription;
  subscription.projectsUnsubscribe = onSnapshot(projectsCollection(uid), (snapshot) => {
    const projectIds = new Set(snapshot.docs.map((project) => project.id));
    for (const [projectId, watcher] of subscription.projectWatchers) {
      if (!projectIds.has(projectId)) {
        stopProjectWatcher(watcher);
        subscription.projectWatchers.delete(projectId);
      }
    }

    for (const projectSnapshot of snapshot.docs) {
      if (!subscription.projectWatchers.has(projectSnapshot.id)) {
        subscription.projectWatchers.set(projectSnapshot.id, watchProject(projectSnapshot.id));
      }
    }

    if (subscription.hasProjectsSnapshot) scheduleRefresh();
    subscription.hasProjectsSnapshot = true;
  }, reportError);

  return subscription.stop;
}

async function loadProject(projectSnapshot, uid) {
  const projectRef = doc(db, "users", uid, "projects", projectSnapshot.id);
  const stageSnapshot = await getDocs(stagesCollection(projectRef));
  const stages = await Promise.all(stageSnapshot.docs.map(async (stageSnapshot) => {
    const stageRef = doc(projectRef, "stages", stageSnapshot.id);
    const taskSnapshot = await getDocs(tasksCollection(stageRef));
    return {
      ...stageSnapshot.data(),
      tasks: taskSnapshot.docs.map((taskSnapshot) => taskSnapshot.data())
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id)),
    };
  }));
  stages.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));

  const data = projectSnapshot.data();
  createdAtByProject.set(projectSnapshot.id, data.createdAt);
  const { createdAt, updatedAt, ...project } = data;
  return { ...project, id: projectSnapshot.id, stages };
}

export async function loadProjects(uid) {
  const snapshot = await getDocs(projectsCollection(uid));
  createdAtByProject.clear();
  projectCache = await Promise.all(snapshot.docs.map((projectSnapshot) => loadProject(projectSnapshot, uid)));
  cacheUid = uid;
  return listProjects(uid);
}

export function clearProjectCache() {
  cacheUid = null;
  projectCache = [];
  createdAtByProject.clear();
}

export function listProjects(uid) {
  return cacheUid === uid ? clone(projectCache) : [];
}

export function getProject(uid, id) {
  return listProjects(uid).find((project) => project.id === id) || null;
}

async function deleteProjectDocuments(uid, id) {
  const projectRef = doc(db, "users", uid, "projects", id);
  const batch = writeBatch(db);
  const stages = await getDocs(stagesCollection(projectRef));
  for (const stage of stages.docs) {
    const tasks = await getDocs(tasksCollection(stage.ref));
    for (const task of tasks.docs) batch.delete(task.ref);
    batch.delete(stage.ref);
  }
  batch.delete(projectRef);
  await batch.commit();
}

async function saveStages(projectRef, stages, oldStages) {
  const stageBatch = writeBatch(db);
  for (const stage of stages) {
    const { tasks = [], ...stageData } = stage;
    stageBatch.set(doc(projectRef, "stages", stage.id), stageData);
  }
  if (stages.length) await stageBatch.commit();

  for (const stage of stages) {
    const stageRef = doc(projectRef, "stages", stage.id);
    const oldTasks = await getDocs(tasksCollection(stageRef));
    const stageTasks = Array.isArray(stage.tasks) ? stage.tasks : [];
    const nextTaskIds = new Set(stageTasks.map((task) => task.id));
    const taskBatch = writeBatch(db);

    for (const task of oldTasks.docs) {
      if (!nextTaskIds.has(task.id)) taskBatch.delete(task.ref);
    }
    for (const task of stageTasks) {
      taskBatch.set(doc(stageRef, "tasks", task.id), task);
    }

    if (oldTasks.size || stageTasks.length) await taskBatch.commit();
  }

  const nextStageIds = new Set(stages.map((stage) => stage.id));
  const removedStages = oldStages.docs.filter((stage) => !nextStageIds.has(stage.id));
  if (removedStages.length) {
    const cleanupBatch = writeBatch(db);
    for (const stage of removedStages) {
      const tasks = await getDocs(tasksCollection(stage.ref));
      for (const task of tasks.docs) cleanupBatch.delete(task.ref);
      cleanupBatch.delete(stage.ref);
    }
    await cleanupBatch.commit();
  }
}

export async function saveProject(uid, project) {
  if (cacheUid !== uid) throw new Error("尚未載入目前使用者的專題資料。");
  if (!project?.id) throw new Error("專題缺少識別碼，無法儲存。");

  const existing = projectCache.find((item) => item.id === project.id);
  const value = clone(project);
  value.status = projectStatus(value);
  const { id, createdAt, updatedAt, stages = [], ...data } = value;
  const projectRef = doc(db, "users", uid, "projects", id);
  const oldStages = existing ? await getDocs(stagesCollection(projectRef)) : { docs: [] };
  let projectWritten = false;

  try {
    await setDoc(projectRef, {
      ...data,
      createdAt: existing ? createdAtByProject.get(id) : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    projectWritten = true;
    await saveStages(projectRef, stages, oldStages);
  } catch (error) {
    if (!existing && projectWritten) {
      try { await deleteProjectDocuments(uid, id); } catch { /* Preserve the original save error. */ }
    }
    throw error;
  }

  if (!existing) {
    const savedSnapshot = await getDoc(projectRef);
    if (!savedSnapshot.exists()) throw new Error("專題已送出，但無法重新讀取儲存結果。");
    createdAtByProject.set(id, savedSnapshot.data().createdAt);
  }

  const saved = { ...value, id, stages };
  projectCache = [saved, ...projectCache.filter((item) => item.id !== id)];
  return clone(saved);
}

export async function deleteProject(uid, id) {
  if (cacheUid !== uid) throw new Error("尚未載入目前使用者的專題資料。");
  await deleteProjectDocuments(uid, id);

  createdAtByProject.delete(id);
  projectCache = projectCache.filter((project) => project.id !== id);
}
