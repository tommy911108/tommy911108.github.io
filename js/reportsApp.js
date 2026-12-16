import {
  createStatusPill,
  createSvgIcon,
  renderFooter,
  renderHeader,
  resolveReportStatus,
} from "./renderers.js";
import { createReportDetailModal } from "./reportDetailModal.js";

const REPORTS_DATA_URL = new URL("../data/reports.json", import.meta.url);
const DASHBOARD_DATA_URL = new URL("../data/dashboard.json", import.meta.url);

const dom = {
  teamName: document.getElementById("team-name"),
  syncedAt: document.getElementById("synced-at"),
  statusBanner: document.getElementById("status-banner"),
  statusBannerMessage: document.getElementById("status-banner-message"),
  retryBtn: document.getElementById("retry-load-btn"),
  summaryReports: document.getElementById("summary-reports-count"),
  summaryCategories: document.getElementById("summary-categories-count"),
  reportsCount: document.getElementById("reports-count"),
  filterBar: document.getElementById("reports-filter-bar"),
  reportsList: document.getElementById("reports-list"),
  schemaVersion: document.getElementById("schema-version"),
  detailDialog: document.getElementById("report-detail-dialog"),
  detailTitle: document.getElementById("report-dialog-title"),
  detailCategory: document.getElementById("report-dialog-category"),
  detailStatus: document.getElementById("report-dialog-status"),
  detailMeta: document.getElementById("report-dialog-meta"),
  detailBody: document.getElementById("report-dialog-body"),
  detailCloseBtn: document.getElementById("report-dialog-close"),
};

const reportDetailModal = createReportDetailModal({
  dialog: dom.detailDialog,
  titleEl: dom.detailTitle,
  categoryEl: dom.detailCategory,
  statusEl: dom.detailStatus,
  metaEl: dom.detailMeta,
  bodyEl: dom.detailBody,
  closeBtn: dom.detailCloseBtn,
});

/** @type {Array<Record<string, unknown>>} */
let allReports = [];
/** @type {string} */
let activeCategory = "all";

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
 * 安全字串陣列提取。
 * @param {unknown} value
 * @returns {string[]}
 */
function asStringList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => asText(item)).filter(Boolean);
}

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
 * 建立空態或降級提示面板。
 * @param {string} titleText
 * @param {string} descText
 * @param {boolean} [quiet]
 * @returns {HTMLDivElement}
 */
function createStatePanel(titleText, descText, quiet = false) {
  const panel = document.createElement("div");
  panel.className = quiet ? "panel proposal-empty-quiet" : "panel state-box";

  const title = document.createElement("p");
  title.className = quiet ? "proposal-empty-quiet__title" : "state-box__title";
  title.textContent = titleText;

  const desc = document.createElement("p");
  desc.className = quiet ? "proposal-empty-quiet__desc" : "state-box__desc";
  desc.textContent = descText;

  panel.append(title, desc);
  return panel;
}

/**
 * 統計所有分類與各分類報告篇數（保持出現順序）。
 * @param {Array<Record<string, unknown>>} reports
 * @returns {Array<{ name: string, count: number }>}
 */
function collectCategories(reports) {
  const counts = Object.create(null);
  const order = [];
  for (const report of reports) {
    const category = asText(report.category);
    if (!category) {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(counts, category)) {
      counts[category] = 0;
      order.push(category);
    }
    counts[category] += 1;
  }
  return order.map((name) => ({ name, count: counts[name] }));
}

/**
 * 渲染分類原地篩選按鈕列。
 * @param {Array<{ name: string, count: number }>} categories
 */
function renderFilterBar(categories) {
  if (!dom.filterBar) {
    return;
  }

  dom.filterBar.replaceChildren();
  const frag = document.createDocumentFragment();

  const entries = [
    { key: "all", label: "全部", count: allReports.length },
    ...categories.map((cat) => ({ key: cat.name, label: cat.name, count: cat.count })),
  ];

  for (const item of entries) {
    const isActive = activeCategory === item.key;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = isActive ? "reports-filter-btn reports-filter-btn--active" : "reports-filter-btn";
    btn.dataset.category = item.key;
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");

    const labelEl = document.createElement("span");
    labelEl.textContent = item.label;

    const countEl = document.createElement("span");
    countEl.className = "reports-filter-btn__count mono-num";
    countEl.textContent = String(item.count);

    btn.append(labelEl, countEl);
    btn.addEventListener("click", () => {
      if (activeCategory === item.key) {
        return;
      }
      activeCategory = item.key;
      renderFilterBar(categories);
      renderReportCards();
    });

    frag.appendChild(btn);
  }

  dom.filterBar.appendChild(frag);
}

/**
 * 建構單張互動式研究報告卡片。
 * @param {Record<string, unknown>} report
 * @returns {HTMLElement}
 */
function createReportCard(report) {
  const statusInfo = resolveReportStatus(report.status);
  const sections = Array.isArray(report.sections) ? report.sections : [];
  const takeaways = asStringList(report.keyTakeaways);
  const tags = asStringList(report.tags);

  const article = document.createElement("article");
  article.className = "panel project-card project-card--interactive report-card";
  article.tabIndex = 0;
  if (asText(report.id)) {
    article.dataset.reportId = asText(report.id);
  }

  // 頂部列：標題、分類標籤、狀態膠囊與更新日期
  const top = document.createElement("div");
  top.className = "report-card__top";

  const headingWrap = document.createElement("div");
  headingWrap.className = "report-card__heading";

  const titleRow = document.createElement("div");
  titleRow.className = "report-card__title-row";

  const titleEl = document.createElement("h3");
  titleEl.className = "report-card__title";
  titleEl.textContent = asText(report.title, "未命名研究報告");
  titleRow.appendChild(titleEl);

  const categoryText = asText(report.category);
  if (categoryText) {
    const catTag = document.createElement("span");
    catTag.className = "meta-tag";
    catTag.textContent = categoryText;
    titleRow.appendChild(catTag);
  }

  titleRow.appendChild(createStatusPill(statusInfo.label, statusInfo.tone));
  headingWrap.appendChild(titleRow);

  const summaryText = asText(report.summary);
  if (summaryText) {
    const summaryEl = document.createElement("p");
    summaryEl.className = "project-card__summary";
    summaryEl.textContent = summaryText;
    headingWrap.appendChild(summaryEl);
  }

  top.appendChild(headingWrap);

  const updatedDate = asText(report.updatedAt) || asText(report.createdAt);
  if (updatedDate) {
    const dateEl = document.createElement("time");
    dateEl.className = "report-card__date mono-num";
    dateEl.setAttribute("datetime", updatedDate);
    dateEl.textContent = `更新 ${updatedDate}`;
    top.appendChild(dateEl);
  }

  article.appendChild(top);

  // 標籤列
  if (tags.length > 0) {
    const tagList = document.createElement("ul");
    tagList.className = "report-card__tags";
    tagList.setAttribute("aria-label", "研究標籤");
    for (const tag of tags) {
      const li = document.createElement("li");
      li.className = "meta-tag";
      li.textContent = tag;
      tagList.appendChild(li);
    }
    article.appendChild(tagList);
  }

  // 頁底提示與開窗按鈕
  const footer = document.createElement("div");
  footer.className = "project-card__footer";

  const hintEl = document.createElement("span");
  hintEl.className = "project-card__hint mono-num";
  hintEl.textContent = `${sections.length} 個章節 · ${takeaways.length} 項核心結論`;

  const detailBtn = document.createElement("button");
  detailBtn.type = "button";
  detailBtn.className = "project-detail-btn";
  detailBtn.setAttribute("aria-haspopup", "dialog");
  const btnLabel = document.createElement("span");
  btnLabel.textContent = "查看完整研究報告";
  detailBtn.append(btnLabel, createSvgIcon("chevron-right"));

  detailBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    reportDetailModal.open(report, detailBtn);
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
    reportDetailModal.open(report, article);
  });

  article.addEventListener("keydown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target !== article && target.closest("a, button")) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      reportDetailModal.open(report, article);
    }
  });

  footer.append(hintEl, detailBtn);
  article.appendChild(footer);

  return article;
}

/**
 * 依目前選中分類渲染研究報告清單（原地篩選）。
 */
function renderReportCards() {
  const filtered = activeCategory === "all"
    ? allReports
    : allReports.filter((item) => asText(item.category) === activeCategory);

  if (dom.reportsCount) {
    dom.reportsCount.textContent = activeCategory === "all"
      ? `共 ${filtered.length} 篇`
      : `篩選 ${filtered.length} / ${allReports.length} 篇`;
  }

  if (!dom.reportsList) {
    return;
  }

  dom.reportsList.replaceChildren();

  if (allReports.length === 0) {
    dom.reportsList.appendChild(
      createStatePanel(
        "目前尚無公開研究報告",
        "待團隊完成專題研究並標記為公開同步後，報告內容將呈現於此。",
        true,
      ),
    );
    return;
  }

  if (filtered.length === 0) {
    dom.reportsList.appendChild(
      createStatePanel(
        "此分類目前無研究報告",
        "請切換其他分類或點選「全部」瀏覽已收錄的公開研究。",
        true,
      ),
    );
    return;
  }

  const frag = document.createDocumentFragment();
  for (const report of filtered) {
    frag.appendChild(createReportCard(report));
  }
  dom.reportsList.appendChild(frag);
}

/**
 * 渲染研究報告頁面。
 * @param {Record<string, unknown>} payload
 */
function renderReportsView(payload) {
  allReports = Array.isArray(payload.reports)
    ? payload.reports.filter((item) => item && typeof item === "object")
    : [];

  const categories = collectCategories(allReports);
  const categoryExists = categories.some((cat) => cat.name === activeCategory);
  if (activeCategory !== "all" && !categoryExists) {
    activeCategory = "all";
  }

  if (dom.summaryReports) {
    dom.summaryReports.textContent = String(allReports.length);
  }
  if (dom.summaryCategories) {
    dom.summaryCategories.textContent = String(categories.length);
  }

  renderFilterBar(categories);
  renderReportCards();
}

function renderLoadFailure(reason) {
  allReports = [];
  activeCategory = "all";
  showBanner(`無法載入公開研究報告快照（${reason}），請稍後重試。`, "danger");

  if (dom.syncedAt) {
    dom.syncedAt.textContent = "讀取失敗";
  }
  if (dom.summaryReports) {
    dom.summaryReports.textContent = "—";
  }
  if (dom.summaryCategories) {
    dom.summaryCategories.textContent = "—";
  }
  if (dom.reportsCount) {
    dom.reportsCount.textContent = "—";
  }
  if (dom.filterBar) {
    dom.filterBar.replaceChildren();
    const fallbackBtn = document.createElement("button");
    fallbackBtn.type = "button";
    fallbackBtn.className = "reports-filter-btn reports-filter-btn--active";
    fallbackBtn.setAttribute("aria-pressed", "true");
    fallbackBtn.disabled = true;
    fallbackBtn.textContent = "全部";
    dom.filterBar.appendChild(fallbackBtn);
  }
  if (dom.reportsList) {
    dom.reportsList.replaceChildren(
      createStatePanel(
        "暫時無法載入研究報告",
        "請確認 data/reports.json 已透過同步腳本產出後點擊「重新讀取」。",
      ),
    );
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("快照資料格式不符預期");
  }
  return data;
}

async function loadReportsPage() {
  if (dom.retryBtn) {
    dom.retryBtn.disabled = true;
  }

  try {
    const [reportsResult, dashboardResult] = await Promise.allSettled([
      fetchJson(REPORTS_DATA_URL),
      fetchJson(DASHBOARD_DATA_URL),
    ]);

    if (reportsResult.status === "rejected") {
      throw reportsResult.reason;
    }

    const reportsPayload = reportsResult.value;
    const dashboardPayload = dashboardResult.status === "fulfilled" ? dashboardResult.value : null;

    hideBanner();

    renderHeader(
      {
        teamName: dashboardPayload?.teamName,
        syncedAt: reportsPayload.syncedAt || dashboardPayload?.syncedAt,
        updatedAt: reportsPayload.updatedAt || dashboardPayload?.updatedAt,
      },
      {
        teamNameEl: dom.teamName,
        syncedAtEl: dom.syncedAt,
      },
    );

    renderReportsView(reportsPayload);

    renderFooter(reportsPayload, {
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
    void loadReportsPage();
  });
}

void loadReportsPage();
