import { createProjectDetailModal } from "./projectDetailModal.js";
import { createQuotaWidget } from "./quotaWidget.js";
import {
  renderActivity,
  renderFooter,
  renderHeader,
  renderProjects,
  renderRoles,
  updateStatusPill,
} from "./renderers.js";

const DASHBOARD_DATA_URL = new URL("../data/dashboard.json", import.meta.url);

const dom = {
  teamName: document.getElementById("team-name"),
  syncedAt: document.getElementById("synced-at"),
  statusBanner: document.getElementById("status-banner"),
  statusBannerMessage: document.getElementById("status-banner-message"),
  retryBtn: document.getElementById("retry-load-btn"),
  projectsCount: document.getElementById("projects-count"),
  projectsContainer: document.getElementById("projects-container"),
  quotaSource: document.getElementById("quota-source"),
  quotaSyncedAt: document.getElementById("quota-synced-at"),
  quotaStatusBadge: document.getElementById("quota-status-badge"),
  quotaBody: document.getElementById("quota-body"),
  rolesCount: document.getElementById("roles-count"),
  rolesGrid: document.getElementById("roles-grid"),
  activityCount: document.getElementById("activity-count"),
  activityList: document.getElementById("activity-list"),
  schemaVersion: document.getElementById("schema-version"),
  detailDialog: document.getElementById("project-detail-dialog"),
  detailTitle: document.getElementById("detail-dialog-title"),
  detailVersion: document.getElementById("detail-dialog-version"),
  detailStatus: document.getElementById("detail-dialog-status"),
  detailProgress: document.getElementById("detail-dialog-progress"),
  detailBody: document.getElementById("detail-dialog-body"),
  detailCloseBtn: document.getElementById("detail-dialog-close"),
};

const quotaWidget = createQuotaWidget({
  container: dom.quotaBody,
  sourceEl: dom.quotaSource,
  syncedAtEl: dom.quotaSyncedAt,
  statusBadgeEl: dom.quotaStatusBadge,
});

const projectDetailModal = createProjectDetailModal({
  dialog: dom.detailDialog,
  titleEl: dom.detailTitle,
  versionEl: dom.detailVersion,
  statusEl: dom.detailStatus,
  progressEl: dom.detailProgress,
  bodyEl: dom.detailBody,
  closeBtn: dom.detailCloseBtn,
});

/**
 * 顯示降級／異常提示橫幅。
 * @param {string} message
 * @param {"warn" | "danger"} severity
 */
function showBanner(message, severity = "warn") {
  if (!dom.statusBanner || !dom.statusBannerMessage) {
    return;
  }

  dom.statusBannerMessage.textContent = message;
  dom.statusBanner.classList.toggle("status-banner--danger", severity === "danger");
  dom.statusBanner.hidden = false;
}

function hideBanner() {
  if (!dom.statusBanner) {
    return;
  }

  dom.statusBanner.hidden = true;
}

/**
 * 建立區塊級降級提示元素。
 * @param {string} titleText
 * @param {string} descText
 * @param {string} extraClass
 * @returns {HTMLDivElement}
 */
function createDegradedBox(titleText, descText, extraClass = "panel state-box") {
  const box = document.createElement("div");
  box.className = extraClass;

  const title = document.createElement("p");
  title.className = extraClass.includes("recessed-box") ? "recessed-box__title" : "state-box__title";
  title.textContent = titleText;

  const desc = document.createElement("p");
  desc.className = extraClass.includes("recessed-box") ? "recessed-box__desc" : "state-box__desc";
  desc.textContent = descText;

  box.append(title, desc);
  return box;
}

/**
 * 載入失敗時呈現一致且安全的降級畫面。
 * @param {string} reason
 */
function renderLoadFailure(reason) {
  showBanner(`無法載入儀表板公開快照（${reason}），請稍後重試。`, "danger");

  if (dom.syncedAt) {
    dom.syncedAt.textContent = "讀取失敗";
  }

  if (dom.projectsCount) {
    dom.projectsCount.textContent = "—";
  }
  if (dom.projectsContainer) {
    dom.projectsContainer.replaceChildren(
      createDegradedBox(
        "暫時無法顯示專案里程碑",
        "請確認 data/dashboard.json 已透過同步腳本產出且網路連線正常。",
      ),
    );
  }

  quotaWidget.clearTimer();
  updateStatusPill(dom.quotaStatusBadge, "無法讀取", "danger");
  if (dom.quotaSyncedAt) {
    dom.quotaSyncedAt.textContent = "—";
  }
  if (dom.quotaBody) {
    dom.quotaBody.replaceChildren(
      createDegradedBox(
        "暫時無法讀取模型配額快照",
        "公開快照載入失敗時，系統不會顯示過時或模擬數字。",
        "recessed-box",
      ),
    );
  }

  if (dom.rolesCount) {
    dom.rolesCount.textContent = "—";
  }
  if (dom.rolesGrid) {
    dom.rolesGrid.replaceChildren(
      createDegradedBox(
        "暫時無法顯示團隊角色分工",
        "請點擊上方「重新讀取」再次向靜態資料檔請求快照。",
        "panel state-box state-box--span",
      ),
    );
  }

  if (dom.activityCount) {
    dom.activityCount.textContent = "—";
  }
  if (dom.activityList) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "activity-empty";
    emptyLi.textContent = "暫時無法讀取近期動態紀錄";
    dom.activityList.replaceChildren(emptyLi);
  }
}

/**
 * 檢查是否為完全空白的快照內容。
 * @param {Record<string, unknown>} data
 * @returns {boolean}
 */
function isSnapshotEmpty(data) {
  const hasProjects = Array.isArray(data.projects) && data.projects.length > 0;
  const hasRoles = Array.isArray(data.roles) && data.roles.length > 0;
  const hasActivity = Array.isArray(data.recentActivity) && data.recentActivity.length > 0;
  const hasQuotaModels = Array.isArray(data.quota?.models) && data.quota.models.length > 0;
  return !hasProjects && !hasRoles && !hasActivity && !hasQuotaModels;
}

/**
 * 讀取並渲染儀表板快照。
 */
async function loadDashboard() {
  if (dom.retryBtn) {
    dom.retryBtn.disabled = true;
  }

  try {
    const response = await fetch(DASHBOARD_DATA_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("快照資料格式不符預期");
    }

    if (isSnapshotEmpty(payload)) {
      showBanner("目前公開快照尚無專案與角色資料，已進入空資料檢視模式。", "warn");
    } else {
      hideBanner();
    }

    renderHeader(payload, {
      teamNameEl: dom.teamName,
      syncedAtEl: dom.syncedAt,
    });
    renderProjects(dom.projectsContainer, payload.projects, dom.projectsCount, {
      onSelectProject: (project, triggerEl) => {
        projectDetailModal.open(project, triggerEl);
      },
    });
    quotaWidget.render(payload.quota);
    renderRoles(dom.rolesGrid, payload.roles, dom.rolesCount);
    renderActivity(dom.activityList, payload.recentActivity, dom.activityCount);
    renderFooter(payload, {
      schemaVersionEl: dom.schemaVersion,
    });
  } catch (error) {
    const detail = error instanceof Error && error.message ? error.message : "網路或資料解析異常";
    renderLoadFailure(detail);
  } finally {
    if (dom.retryBtn) {
      dom.retryBtn.disabled = false;
    }
  }
}

if (dom.retryBtn) {
  dom.retryBtn.addEventListener("click", () => {
    void loadDashboard();
  });
}

void loadDashboard();
