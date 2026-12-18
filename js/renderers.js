const SVG_NS = "http://www.w3.org/2000/svg";

const PROJECT_STATUS_MAP = Object.assign(Object.create(null), {
  in_progress: { label: "進行中", tone: "ready" },
  active: { label: "進行中", tone: "ready" },
  completed: { label: "已完成", tone: "ok" },
  done: { label: "已完成", tone: "ok" },
  planning: { label: "規劃中", tone: "ready" },
  planned: { label: "規劃中", tone: "ready" },
  paused: { label: "暫停", tone: "warn" },
  blocked: { label: "受阻", tone: "danger" },
});

const ROLE_STATUS_MAP = Object.assign(Object.create(null), {
  active: { label: "進行中", tone: "ok" },
  ready: { label: "待命", tone: "ready" },
  blocked: { label: "受阻", tone: "danger" },
  warning: { label: "留意", tone: "warn" },
});

const ENV_TIER_MAP = Object.assign(Object.create(null), {
  "tier-1-static": "Tier 1 靜態網站",
  "tier-2-python": "Tier 2 Python 隔離",
  "tier-2-conda": "Tier 2 Conda 隔離",
  "tier-3-docker": "Tier 3 容器隔離",
  "godot-4-portable": "Godot 4 可攜隔離",
});

const REPORT_STATUS_MAP = Object.assign(Object.create(null), {
  completed: { label: "已完成", tone: "ok" },
  in_progress: { label: "研究中", tone: "ready" },
  active: { label: "研究中", tone: "ready" },
  draft: { label: "草稿", tone: "warn" },
  archived: { label: "已歸檔", tone: "neutral" },
});

const ACTOR_LABEL_MAP = Object.assign(Object.create(null), {
  "tech-lead": "Tech Lead",
  builder: "Builder",
  qa: "QA",
  designer: "Designer",
  "product-scout": "Product Scout",
  "sound-designer": "Sound Designer",
});

/**
 * 安全查詢無原型鏈字典，避免 __proto__ / constructor 等鍵值命中原型方法。
 * @template T
 * @param {Record<string, T>} map
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
function lookupMap(map, key, fallback) {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : fallback;
}

const ROLE_ORDER = [
  "tech-lead",
  "builder",
  "qa",
  "designer",
  "product-scout",
  "sound-designer",
];

/**
 * 將 ISO 時間字串格式化為固定寬度的 YYYY-MM-DD HH:mm（本地時區）。
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function formatTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "—";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }

  const year = String(parsed.getFullYear());
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  const hours = String(parsed.getHours()).padStart(2, "0");
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

/**
 * 僅允許 http 或 https 協定的安全網址驗證。
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
export function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 採 createElementNS 安全建立 16px 單線 SVG 圖示。
 * @param {"external-link" | "chevron-right" | "chevron-down"} name
 * @returns {SVGSVGElement}
 */
export function createSvgIcon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  if (name === "external-link") {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M6.5 3.5H4a1 1 0 0 0-1 1V12a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1V9.5");
    svg.appendChild(path);

    const arrow = document.createElementNS(SVG_NS, "path");
    arrow.setAttribute("d", "M9.5 3h3.5v3.5");
    svg.appendChild(arrow);

    const diag = document.createElementNS(SVG_NS, "path");
    diag.setAttribute("d", "M13 3L7.5 8.5");
    svg.appendChild(diag);
  } else if (name === "chevron-right") {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M6 3.75L10.25 8L6 12.25");
    svg.appendChild(path);
  } else if (name === "chevron-down") {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M3.75 6L8 10.25L12.25 6");
    svg.appendChild(path);
  }

  return svg;
}

/**
 * 建立靜態狀態膠囊（8px 圓點 + 狀態文字）。
 * @param {string} label
 * @param {"ok" | "ready" | "warn" | "danger" | "neutral"} tone
 * @returns {HTMLSpanElement}
 */
export function createStatusPill(label, tone = "neutral") {
  const pill = document.createElement("span");
  pill.className = `status-pill status-pill--${tone}`;

  const dot = document.createElement("span");
  dot.className = "status-dot";
  dot.setAttribute("aria-hidden", "true");

  const text = document.createElement("span");
  text.className = "status-pill__text";
  text.textContent = label;

  pill.append(dot, text);
  return pill;
}

/**
 * 更新既有狀態膠囊元素的文字與色調。
 * @param {HTMLElement | null} element
 * @param {string} label
 * @param {"ok" | "ready" | "warn" | "danger" | "neutral"} tone
 */
export function updateStatusPill(element, label, tone = "neutral") {
  if (!element) {
    return;
  }

  element.className = `status-pill status-pill--${tone}`;
  const textNode = element.querySelector(".status-pill__text");
  if (textNode) {
    textNode.textContent = label;
    return;
  }

  element.replaceChildren();
  const dot = document.createElement("span");
  dot.className = "status-dot";
  dot.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.className = "status-pill__text";
  text.textContent = label;
  element.append(dot, text);
}

/**
 * 安全文字取出。
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
function asText(value, fallback = "") {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  return fallback;
}

/**
 * 查詢專案狀態顯示標籤與語意色調。
 * @param {unknown} rawStatus
 * @returns {{ label: string, tone: "ok" | "ready" | "warn" | "danger" | "neutral" }}
 */
export function resolveProjectStatus(rawStatus) {
  const statusKey = asText(rawStatus).toLowerCase();
  return lookupMap(PROJECT_STATUS_MAP, statusKey, { label: "狀態待確認", tone: "neutral" });
}

/**
 * 查詢研究報告狀態顯示標籤與語意色調。
 * @param {unknown} rawStatus
 * @returns {{ label: string, tone: "ok" | "ready" | "warn" | "danger" | "neutral" }}
 */
export function resolveReportStatus(rawStatus) {
  const statusKey = asText(rawStatus).toLowerCase();
  return lookupMap(REPORT_STATUS_MAP, statusKey, { label: "已收錄", tone: "neutral" });
}

/**
 * 查詢團隊角色或動態發起者的公開顯示名稱。
 * @param {unknown} rawActor
 * @returns {string}
 */
export function resolveActorLabel(rawActor) {
  const actorKey = asText(rawActor, "team");
  return lookupMap(ACTOR_LABEL_MAP, actorKey, actorKey);
}

/**
 * 查詢環境隔離等級顯示文字。
 * @param {unknown} rawEnvTier
 * @returns {string}
 */
export function resolveEnvTierLabel(rawEnvTier) {
  const envTierKey = asText(rawEnvTier);
  if (!envTierKey) {
    return "";
  }
  return lookupMap(ENV_TIER_MAP, envTierKey, envTierKey);
}

/**
 * 夾限進度百分比至 0–100 整數。
 * @param {unknown} progress
 * @param {Array<{done?: boolean}>} milestones
 * @returns {number}
 */
export function resolveProjectProgress(progress, milestones) {
  if (typeof progress === "number" && Number.isFinite(progress)) {
    return Math.min(100, Math.max(0, Math.round(progress)));
  }

  if (Array.isArray(milestones) && milestones.length > 0) {
    const doneCount = milestones.filter((item) => Boolean(item) && item.done === true).length;
    return Math.round((doneCount / milestones.length) * 100);
  }

  return 0;
}

/**
 * 渲染頂部遙測狀態列。
 * @param {Record<string, unknown>} data
 * @param {{ teamNameEl: HTMLElement | null, syncedAtEl: HTMLElement | null }} elements
 */
export function renderHeader(data, elements) {
  const teamName = asText(data?.teamName, "Antigravity AI 開發團隊");
  if (elements.teamNameEl) {
    elements.teamNameEl.textContent = teamName;
  }

  const syncIso = asText(data?.syncedAt) || asText(data?.updatedAt);
  if (elements.syncedAtEl) {
    elements.syncedAtEl.textContent = formatTimestamp(syncIso);
    if (syncIso) {
      elements.syncedAtEl.setAttribute("datetime", syncIso);
      elements.syncedAtEl.setAttribute("title", syncIso);
    } else {
      elements.syncedAtEl.removeAttribute("datetime");
      elements.syncedAtEl.removeAttribute("title");
    }
  }
}

/**
 * 渲染專案與分段里程碑進度軌，支援點擊開啟專案詳情彈窗。
 * @param {HTMLElement | null} container
 * @param {unknown} projects
 * @param {HTMLElement | null} countEl
 * @param {{ onSelectProject?: (project: Record<string, unknown>, triggerEl: HTMLElement | null) => void }} [options]
 */
export function renderProjects(container, projects, countEl, options = {}) {
  if (!container) {
    return;
  }

  const onSelectProject = typeof options.onSelectProject === "function" ? options.onSelectProject : null;
  const list = Array.isArray(projects) ? projects : [];
  if (countEl) {
    countEl.textContent = `${list.length} 項專案`;
  }

  container.replaceChildren();

  if (list.length === 0) {
    const emptyPanel = document.createElement("div");
    emptyPanel.className = "panel state-box";
    const title = document.createElement("p");
    title.className = "state-box__title";
    title.textContent = "目前沒有公開進行中的專案";
    const desc = document.createElement("p");
    desc.className = "state-box__desc";
    desc.textContent = "待團隊建立新專案並執行公開同步後，里程碑進度會顯示於此。";
    emptyPanel.append(title, desc);
    container.appendChild(emptyPanel);
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const project of list) {
    if (!project || typeof project !== "object") {
      continue;
    }

    const milestones = Array.isArray(project.milestones) ? project.milestones : [];
    const progress = resolveProjectProgress(project.progress, milestones);
    const doneCount = milestones.filter((item) => Boolean(item) && item.done === true).length;
    const statusInfo = resolveProjectStatus(project.status);

    const article = document.createElement("article");
    article.className = onSelectProject ? "panel project-card project-card--interactive" : "panel project-card";
    if (asText(project.id)) {
      article.dataset.projectId = asText(project.id);
    }

    // 頂部列
    const top = document.createElement("div");
    top.className = "project-card__top";

    const info = document.createElement("div");
    info.className = "project-card__info";

    const headingRow = document.createElement("div");
    headingRow.className = "project-card__heading-row";

    const nameEl = document.createElement("h3");
    nameEl.className = "project-card__name";
    nameEl.textContent = asText(project.name, "未命名專案");
    headingRow.appendChild(nameEl);

    const versionText = asText(project.version);
    if (versionText) {
      const versionTag = document.createElement("span");
      versionTag.className = "meta-tag mono-num";
      versionTag.setAttribute("translate", "no");
      versionTag.textContent = versionText;
      headingRow.appendChild(versionTag);
    }

    headingRow.appendChild(createStatusPill(statusInfo.label, statusInfo.tone));
    info.appendChild(headingRow);

    const summaryText = asText(project.summary);
    if (summaryText) {
      const summaryEl = document.createElement("p");
      summaryEl.className = "project-card__summary";
      summaryEl.textContent = summaryText;
      info.appendChild(summaryEl);
    }

    const linksRow = document.createElement("div");
    linksRow.className = "project-card__links";

    const safeUrl = sanitizeHttpUrl(project.url);
    if (safeUrl) {
      const anchor = document.createElement("a");
      anchor.className = "project-link mono-num";
      anchor.href = safeUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";

      const labelSpan = document.createElement("span");
      labelSpan.textContent = safeUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
      anchor.append(labelSpan, createSvgIcon("external-link"));
      linksRow.appendChild(anchor);
    }

    const envTierLabel = resolveEnvTierLabel(project.envTier);
    if (envTierLabel) {
      const tierTag = document.createElement("span");
      tierTag.className = "meta-tag";
      tierTag.textContent = envTierLabel;
      linksRow.appendChild(tierTag);
    }

    if (linksRow.childElementCount > 0) {
      info.appendChild(linksRow);
    }

    const stat = document.createElement("div");
    stat.className = "project-card__stat";

    const percentEl = document.createElement("span");
    percentEl.className = "project-card__percent mono-num";
    percentEl.textContent = `${progress}%`;
    percentEl.setAttribute("aria-label", `整體進度 ${progress}%`);

    const ratioEl = document.createElement("span");
    ratioEl.className = "project-card__milestone-ratio mono-num";
    ratioEl.textContent = milestones.length > 0
      ? `${doneCount} / ${milestones.length} 里程碑`
      : "尚無里程碑";

    stat.append(percentEl, ratioEl);
    top.append(info, stat);
    article.appendChild(top);

    // 分段里程碑進度軌
    const railWrap = document.createElement("div");
    railWrap.className = "milestone-rail-wrap";

    if (milestones.length === 0) {
      const emptyNote = document.createElement("p");
      emptyNote.className = "role-card__empty";
      emptyNote.textContent = "此專案尚未設定公開里程碑。";
      railWrap.appendChild(emptyNote);
    } else {
      const rail = document.createElement("ol");
      rail.className = milestones.length > 5
        ? "milestone-rail milestone-rail--wrapped"
        : "milestone-rail";
      rail.style.setProperty("--milestone-count", String(milestones.length));
      rail.setAttribute("aria-label", "專案里程碑進度軌");

      let currentAssigned = false;

      milestones.forEach((milestone, index) => {
        const isDone = Boolean(milestone) && milestone.done === true;
        let stateClass = "milestone-item--pending";
        let stateLabel = "待開始";

        if (isDone) {
          stateClass = "milestone-item--done";
          stateLabel = "已完成";
        } else if (!currentAssigned) {
          currentAssigned = true;
          stateClass = "milestone-item--current";
          stateLabel = "目前階段";
        }

        const li = document.createElement("li");
        li.className = `milestone-item ${stateClass}`;

        const track = document.createElement("div");
        track.className = "milestone-item__track";
        track.setAttribute("aria-hidden", "true");

        const node = document.createElement("span");
        node.className = "milestone-item__node";
        const line = document.createElement("span");
        line.className = "milestone-item__line";
        track.append(node, line);

        const body = document.createElement("div");
        body.className = "milestone-item__body";

        const stepEl = document.createElement("span");
        stepEl.className = "milestone-item__step mono-num";
        stepEl.textContent = `${String(index + 1).padStart(2, "0")} · ${stateLabel}`;

        const titleEl = document.createElement("span");
        titleEl.className = "milestone-item__title";
        titleEl.textContent = asText(milestone?.title, `階段 ${index + 1}`);

        body.append(stepEl, titleEl);
        li.append(track, body);
        rail.appendChild(li);
      });

      railWrap.appendChild(rail);
    }

    article.appendChild(railWrap);

    // 底部互動提示與詳情觸發鈕
    if (onSelectProject) {
      const footer = document.createElement("div");
      footer.className = "project-card__footer";

      const changelogCount = Array.isArray(project.changelog) ? project.changelog.length : 0;
      const hintEl = document.createElement("span");
      hintEl.className = "project-card__hint";
      const nextUpText = asText(project.nextUp);
      if (nextUpText) {
        hintEl.textContent = `焦點：${nextUpText}`;
      } else if (changelogCount > 0) {
        hintEl.textContent = `收錄 ${changelogCount} 筆版本更新紀錄`;
      } else {
        hintEl.textContent = "點擊查看完整技術棧與專案履歷";
      }

      const detailBtn = document.createElement("button");
      detailBtn.type = "button";
      detailBtn.className = "project-detail-btn";
      detailBtn.setAttribute("aria-haspopup", "dialog");
      const btnText = document.createElement("span");
      btnText.textContent = "檢視詳情與更新紀錄";
      detailBtn.append(btnText, createSvgIcon("chevron-right"));

      detailBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelectProject(project, detailBtn);
      });

      article.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target && target.closest("a, button")) {
          return;
        }
        const selected = window.getSelection ? window.getSelection().toString() : "";
        if (selected) {
          return;
        }
        onSelectProject(project, detailBtn);
      });

      footer.append(hintEl, detailBtn);
      article.appendChild(footer);
    }

    fragment.appendChild(article);
  }

  container.appendChild(fragment);
}

/**
 * 渲染 2×2 四角色矩陣。
 * @param {HTMLElement | null} container
 * @param {unknown} roles
 * @param {HTMLElement | null} countEl
 */
export function renderRoles(container, roles, countEl) {
  if (!container) {
    return;
  }

  const rawList = Array.isArray(roles) ? roles.filter((item) => item && typeof item === "object") : [];
  const sortedList = [...rawList].sort((a, b) => {
    const idxA = ROLE_ORDER.indexOf(asText(a.id));
    const idxB = ROLE_ORDER.indexOf(asText(b.id));
    const rankA = idxA === -1 ? ROLE_ORDER.length : idxA;
    const rankB = idxB === -1 ? ROLE_ORDER.length : idxB;
    return rankA - rankB;
  });

  if (countEl) {
    countEl.textContent = `${sortedList.length} 位成員`;
  }

  container.classList.toggle("roles-grid--five", sortedList.length === 5);
  container.classList.toggle("roles-grid--six", sortedList.length === 6);
  container.replaceChildren();

  if (sortedList.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "panel state-box state-box--span";
    const title = document.createElement("p");
    title.className = "state-box__title";
    title.textContent = "目前沒有可顯示的團隊角色資料";
    const desc = document.createElement("p");
    desc.className = "state-box__desc";
    desc.textContent = "請確認同步快照內包含角色分工列表。";
    emptyBox.append(title, desc);
    container.appendChild(emptyBox);
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const role of sortedList) {
    const statusKey = asText(role.status).toLowerCase();
    const statusInfo = lookupMap(ROLE_STATUS_MAP, statusKey, { label: "待命", tone: "ready" });

    const card = document.createElement("article");
    card.className = "role-card";

    const header = document.createElement("div");
    header.className = "role-card__header";

    const nameEl = document.createElement("h3");
    nameEl.className = "role-card__name";
    nameEl.textContent = asText(role.name, asText(role.id, "團隊角色"));

    header.append(nameEl, createStatusPill(statusInfo.label, statusInfo.tone));

    const focusEl = document.createElement("p");
    focusEl.className = "role-card__focus";
    focusEl.textContent = asText(role.currentFocus, "目前無指定焦點");

    const tasksWrap = document.createElement("div");
    tasksWrap.className = "role-card__tasks-wrap";

    const tasks = Array.isArray(role.upcomingTasks)
      ? role.upcomingTasks.map((item) => asText(item)).filter(Boolean)
      : [];

    if (tasks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "role-card__empty";
      empty.textContent = "目前無待辦事項";
      tasksWrap.appendChild(empty);
    } else {
      const ul = document.createElement("ul");
      ul.className = "role-card__tasks";
      ul.setAttribute("aria-label", `${nameEl.textContent} 待辦清單`);

      for (const taskText of tasks) {
        const li = document.createElement("li");
        li.className = "role-card__task";
        li.textContent = taskText;
        ul.appendChild(li);
      }
      tasksWrap.appendChild(ul);
    }

    card.append(header, focusEl, tasksWrap);
    fragment.appendChild(card);
  }

  container.appendChild(fragment);
}

/**
 * 渲染近期動態流。
 * @param {HTMLElement | null} container
 * @param {unknown} activities
 * @param {HTMLElement | null} countEl
 */
export function renderActivity(container, activities, countEl) {
  if (!container) {
    return;
  }

  const list = Array.isArray(activities)
    ? activities.filter((item) => item && typeof item === "object")
    : [];

  if (countEl) {
    countEl.textContent = `${list.length} 筆紀錄`;
  }

  container.replaceChildren();

  if (list.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "activity-empty";
    emptyLi.textContent = "目前尚無公開動態紀錄";
    container.appendChild(emptyLi);
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const entry of list) {
    const li = document.createElement("li");
    li.className = "activity-item";

    const timeEl = document.createElement("time");
    timeEl.className = "activity-item__time mono-num";
    const rawTime = asText(entry.timestamp);
    timeEl.textContent = formatTimestamp(rawTime);
    if (rawTime) {
      timeEl.setAttribute("datetime", rawTime);
      timeEl.setAttribute("title", rawTime);
    }

    const actorEl = document.createElement("span");
    actorEl.className = "activity-item__actor";
    actorEl.textContent = resolveActorLabel(entry.actor);

    const summaryEl = document.createElement("p");
    summaryEl.className = "activity-item__summary";
    summaryEl.textContent = asText(entry.summary, "（無摘要內容）");

    li.append(timeEl, actorEl, summaryEl);
    fragment.appendChild(li);
  }

  container.appendChild(fragment);
}

/**
 * 渲染頁尾資訊。
 * @param {Record<string, unknown>} data
 * @param {{ schemaVersionEl: HTMLElement | null }} elements
 */
export function renderFooter(data, elements) {
  if (elements.schemaVersionEl) {
    elements.schemaVersionEl.textContent = asText(data?.schemaVersion, "—");
  }
}
