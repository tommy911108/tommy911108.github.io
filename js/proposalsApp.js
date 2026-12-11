import {
  createStatusPill,
  createSvgIcon,
  renderFooter,
  renderHeader,
  resolveEnvTierLabel,
  sanitizeHttpUrl,
} from "./renderers.js";

const PROPOSALS_DATA_URL = new URL("../data/proposals.json", import.meta.url);
const DASHBOARD_DATA_URL = new URL("../data/dashboard.json", import.meta.url);

const STAGE_META_MAP = Object.assign(Object.create(null), {
  proposed: { label: "正式提案", tone: "ready" },
  incubating: { label: "孵化中", tone: "warn" },
  approved: { label: "已核准", tone: "ok" },
  parked: { label: "暫緩備案", tone: "neutral" },
  rejected: { label: "已否決", tone: "danger" },
});

const PARKED_STAGE_RANK = Object.assign(Object.create(null), {
  approved: 0,
  parked: 1,
});

const dom = {
  teamName: document.getElementById("team-name"),
  syncedAt: document.getElementById("synced-at"),
  statusBanner: document.getElementById("status-banner"),
  statusBannerMessage: document.getElementById("status-banner-message"),
  retryBtn: document.getElementById("retry-load-btn"),
  maxActiveProposals: document.getElementById("max-active-proposals"),
  summaryProposed: document.getElementById("summary-proposed-count"),
  summaryIncubating: document.getElementById("summary-incubating-count"),
  summaryArchive: document.getElementById("summary-archive-count"),
  proposedCount: document.getElementById("proposed-count"),
  proposedList: document.getElementById("proposed-list"),
  incubatingCount: document.getElementById("incubating-count"),
  incubatingList: document.getElementById("incubating-list"),
  archiveTabParked: document.getElementById("archive-tab-parked"),
  archiveTabRejected: document.getElementById("archive-tab-rejected"),
  archiveParkedCount: document.getElementById("archive-parked-count"),
  archiveRejectedCount: document.getElementById("archive-rejected-count"),
  archiveCount: document.getElementById("archive-count"),
  archiveList: document.getElementById("archive-list"),
  schemaVersion: document.getElementById("schema-version"),
};

/** @type {"parked" | "rejected"} */
let activeArchiveTab = "parked";
/** @type {{ parked: Array<Record<string, unknown>>, rejected: Array<Record<string, unknown>> }} */
let archiveBuckets = { parked: [], rejected: [] };
let hasLoadedProposals = false;

/**
 * 安全查表，避免原型鏈命中。
 * @template T
 * @param {Record<string, T>} map
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
function lookup(map, key, fallback) {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : fallback;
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
 * 建立區塊空態或降級提示面板。
 * @param {string} titleText
 * @param {string} descText
 * @param {boolean} [quiet]
 * @returns {HTMLDivElement}
 */
function createEmptyPanel(titleText, descText, quiet = false) {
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
 * 建立詳情中的文字區塊。
 * @param {string} headingText
 * @param {string} bodyText
 * @returns {HTMLDivElement}
 */
function createDetailParagraphBlock(headingText, bodyText) {
  const block = document.createElement("div");
  block.className = "proposal-detail-block";

  const heading = document.createElement("h4");
  heading.className = "proposal-detail-block__title";
  heading.textContent = headingText;

  const para = document.createElement("p");
  para.className = "proposal-detail-block__text";
  para.textContent = bodyText;

  block.append(heading, para);
  return block;
}

/**
 * 建立詳情中的條列清單區塊。
 * @param {string} headingText
 * @param {string[]} items
 * @returns {HTMLDivElement}
 */
function createDetailListBlock(headingText, items) {
  const block = document.createElement("div");
  block.className = "proposal-detail-block";

  const heading = document.createElement("h4");
  heading.className = "proposal-detail-block__title";
  heading.textContent = headingText;

  const ul = document.createElement("ul");
  ul.className = "proposal-bullet-list";
  for (const itemText of items) {
    const li = document.createElement("li");
    li.className = "proposal-bullet-list__item";
    li.textContent = itemText;
    ul.appendChild(li);
  }

  block.append(heading, ul);
  return block;
}

/**
 * 建立查證來源連結清單（嚴格驗證 http/https）。
 * @param {unknown} rawSources
 * @returns {HTMLDivElement | null}
 */
function createSourcesBlock(rawSources) {
  if (!Array.isArray(rawSources) || rawSources.length === 0) {
    return null;
  }

  const validItems = [];
  for (const src of rawSources) {
    if (!src || typeof src !== "object") {
      continue;
    }
    const safeUrl = sanitizeHttpUrl(src.url);
    if (!safeUrl) {
      continue;
    }
    const title = asText(src.title, safeUrl);
    validItems.push({ title, url: safeUrl });
  }

  if (validItems.length === 0) {
    return null;
  }

  const block = document.createElement("div");
  block.className = "proposal-detail-block";

  const heading = document.createElement("h4");
  heading.className = "proposal-detail-block__title";
  heading.textContent = "查證來源";

  const ul = document.createElement("ul");
  ul.className = "proposal-sources-list";

  for (const item of validItems) {
    const li = document.createElement("li");
    const anchor = document.createElement("a");
    anchor.className = "project-link proposal-source-link";
    anchor.href = item.url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";

    const label = document.createElement("span");
    label.textContent = item.title;

    anchor.append(label, createSvgIcon("external-link"));
    li.appendChild(anchor);
    ul.appendChild(li);
  }

  block.append(heading, ul);
  return block;
}

/**
 * 建立可展開的詳細提案評估區塊。
 * @param {Record<string, unknown>} proposal
 * @param {string} summaryLabel
 * @returns {HTMLDetailsElement | null}
 */
function createExpandableDetails(proposal, summaryLabel) {
  const problem = asText(proposal.problem);
  const teamFit = asText(proposal.teamFit);
  const mvpScope = asStringList(proposal.mvpScope);
  const risks = asStringList(proposal.risks);
  const sourcesBlock = createSourcesBlock(proposal.sources);

  if (!problem && !teamFit && mvpScope.length === 0 && risks.length === 0 && !sourcesBlock) {
    return null;
  }

  const details = document.createElement("details");
  details.className = "proposal-details";

  const summary = document.createElement("summary");
  summary.className = "proposal-details__summary";

  const summaryText = document.createElement("span");
  summaryText.textContent = summaryLabel;

  const iconWrap = document.createElement("span");
  iconWrap.className = "proposal-details__chevron";
  iconWrap.setAttribute("aria-hidden", "true");
  iconWrap.appendChild(createSvgIcon("chevron-down"));

  summary.append(summaryText, iconWrap);
  details.appendChild(summary);

  const body = document.createElement("div");
  body.className = "proposal-details__body";

  if (problem) {
    body.appendChild(createDetailParagraphBlock("市場痛點與現有缺口", problem));
  }
  if (teamFit) {
    body.appendChild(createDetailParagraphBlock("團隊契合與優勢", teamFit));
  }
  if (mvpScope.length > 0) {
    body.appendChild(createDetailListBlock("MVP 範圍", mvpScope));
  }
  if (risks.length > 0) {
    body.appendChild(createDetailListBlock("主要風險與緩解做法", risks));
  }
  if (sourcesBlock) {
    body.appendChild(sourcesBlock);
  }

  details.appendChild(body);
  return details;
}

/**
 * 建構提案卡片共用頭部（標題、階段膠囊、元資訊標籤與定位）。
 * @param {Record<string, unknown>} proposal
 * @param {"proposed" | "incubating" | "archive"} sectionType
 * @returns {HTMLElement}
 */
function createProposalCard(proposal, sectionType) {
  const stageKey = asText(proposal.stage).toLowerCase();
  const stageInfo = lookup(STAGE_META_MAP, stageKey, { label: "待確認", tone: "neutral" });

  const article = document.createElement("article");
  article.className = `panel proposal-card proposal-card--${sectionType}`;
  if (asText(proposal.id)) {
    article.dataset.proposalId = asText(proposal.id);
  }

  const header = document.createElement("div");
  header.className = "proposal-card__header";

  const titleGroup = document.createElement("div");
  titleGroup.className = "proposal-card__title-group";

  const titleEl = document.createElement("h3");
  titleEl.className = "proposal-card__title";
  titleEl.textContent = asText(proposal.title, "未命名提案");

  titleGroup.append(titleEl, createStatusPill(stageInfo.label, stageInfo.tone));
  header.appendChild(titleGroup);

  const updatedDate = asText(proposal.updatedAt) || asText(proposal.createdAt);
  if (updatedDate) {
    const dateEl = document.createElement("time");
    dateEl.className = "proposal-card__date mono-num";
    dateEl.setAttribute("datetime", updatedDate);
    dateEl.textContent = `更新 ${updatedDate}`;
    header.appendChild(dateEl);
  }

  article.appendChild(header);

  // 分類 / 規模 / 環境隔離等級標籤列
  const metaRow = document.createElement("div");
  metaRow.className = "proposal-meta";

  const categoryText = asText(proposal.category);
  if (categoryText) {
    const tag = document.createElement("span");
    tag.className = "meta-tag";
    tag.textContent = categoryText;
    metaRow.appendChild(tag);
  }

  const scaleText = asText(proposal.scale);
  if (scaleText) {
    const tag = document.createElement("span");
    tag.className = "meta-tag";
    tag.textContent = scaleText;
    metaRow.appendChild(tag);
  }

  const envTierText = resolveEnvTierLabel(proposal.envTier);
  if (envTierText) {
    const tag = document.createElement("span");
    tag.className = "meta-tag";
    tag.textContent = envTierText;
    metaRow.appendChild(tag);
  }

  if (metaRow.childElementCount > 0) {
    article.appendChild(metaRow);
  }

  const oneLinerText = asText(proposal.oneLiner);
  if (oneLinerText) {
    const oneLiner = document.createElement("p");
    oneLiner.className = "proposal-card__oneliner";
    oneLiner.textContent = oneLinerText;
    article.appendChild(oneLiner);
  }

  // 孵化中區塊：直接顯示待驗證疑問
  if (sectionType === "incubating") {
    const questions = asStringList(proposal.openQuestions);
    const qBox = document.createElement("div");
    qBox.className = "recessed-box proposal-questions";

    const qTitle = document.createElement("h4");
    qTitle.className = "recessed-box__title";
    qTitle.textContent = "待下一輪驗證疑問";
    qBox.appendChild(qTitle);

    if (questions.length === 0) {
      const qEmpty = document.createElement("p");
      qEmpty.className = "recessed-box__desc";
      qEmpty.textContent = "目前尚未列出待驗證問題，待提案策劃補充。";
      qBox.appendChild(qEmpty);
    } else {
      const qList = document.createElement("ol");
      qList.className = "proposal-question-list";
      questions.forEach((questionText, idx) => {
        const li = document.createElement("li");
        li.className = "proposal-question-list__item";

        const num = document.createElement("span");
        num.className = "proposal-question-list__num mono-num";
        num.textContent = String(idx + 1).padStart(2, "0");

        const txt = document.createElement("span");
        txt.textContent = questionText;

        li.append(num, txt);
        qList.appendChild(li);
      });
      qBox.appendChild(qList);
    }

    article.appendChild(qBox);
  }

  // 備案與否決區：顯示決策備註
  if (sectionType === "archive") {
    const decisionNote = asText(proposal.decisionNote);
    const noteBox = document.createElement("div");
    noteBox.className = "recessed-box";

    const noteTitle = document.createElement("h4");
    noteTitle.className = "recessed-box__title";
    noteTitle.textContent = "決策備註";

    const noteDesc = document.createElement("p");
    noteDesc.className = "recessed-box__desc";
    noteDesc.textContent = decisionNote || "尚未補充決策備註。";

    noteBox.append(noteTitle, noteDesc);
    article.appendChild(noteBox);
  }

  // 可展開完整評估
  const expandLabel = sectionType === "proposed"
    ? "展開完整提案評估（痛點、團隊契合、MVP、風險與查證來源）"
    : "展開初步調研脈絡與查證來源";
  const detailsEl = createExpandableDetails(proposal, expandLabel);
  if (detailsEl) {
    article.appendChild(detailsEl);
  }

  return article;
}

/**
 * 同步備案／否決雙按鈕的無障礙與視覺選中狀態。
 */
function syncArchiveTabButtons() {
  const isParked = activeArchiveTab === "parked";
  if (dom.archiveTabParked) {
    dom.archiveTabParked.setAttribute("aria-pressed", isParked ? "true" : "false");
    dom.archiveTabParked.classList.toggle("archive-tabs__btn--active", isParked);
  }
  if (dom.archiveTabRejected) {
    dom.archiveTabRejected.setAttribute("aria-pressed", isParked ? "false" : "true");
    dom.archiveTabRejected.classList.toggle("archive-tabs__btn--active", !isParked);
  }
}

/**
 * 依目前選中之備案／否決按鈕原地重繪歸檔列表（不開彈窗、不改網址）。
 */
function renderArchiveSection() {
  syncArchiveTabButtons();

  const currentItems = activeArchiveTab === "rejected"
    ? archiveBuckets.rejected
    : archiveBuckets.parked;

  if (dom.archiveCount) {
    dom.archiveCount.textContent = `目前顯示 ${currentItems.length} 筆`;
  }

  if (!dom.archiveList) {
    return;
  }

  dom.archiveList.replaceChildren();

  if (currentItems.length === 0) {
    if (activeArchiveTab === "rejected") {
      dom.archiveList.appendChild(
        createEmptyPanel(
          "目前尚無已否決提案",
          "經評估不予推進的提案與否決原因將留存於此供後續選題參考。",
          true,
        ),
      );
    } else {
      dom.archiveList.appendChild(
        createEmptyPanel(
          "目前尚無暫緩備案",
          "先保留觀察、待合適時機啟動的備案提案與決策備註將收錄於此。",
          true,
        ),
      );
    }
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of currentItems) {
    frag.appendChild(createProposalCard(item, "archive"));
  }
  dom.archiveList.appendChild(frag);
}

/**
 * 原地切換歸檔檢視分頁。
 * @param {"parked" | "rejected"} nextTab
 */
function setArchiveTab(nextTab) {
  const normalized = nextTab === "rejected" ? "rejected" : "parked";
  if (activeArchiveTab === normalized && hasLoadedProposals) {
    syncArchiveTabButtons();
    return;
  }
  activeArchiveTab = normalized;
  syncArchiveTabButtons();
  if (hasLoadedProposals) {
    renderArchiveSection();
  }
}

/**
 * 渲染三區提案內容。
 * @param {Record<string, unknown>} payload
 */
function renderProposalsView(payload) {
  const rawMax = payload.maxActiveProposals;
  const maxActive = typeof rawMax === "number" && Number.isInteger(rawMax) && rawMax >= 0 ? rawMax : 3;
  if (dom.maxActiveProposals) {
    dom.maxActiveProposals.textContent = String(maxActive);
  }

  const list = Array.isArray(payload.proposals)
    ? payload.proposals.filter((item) => item && typeof item === "object")
    : [];

  const proposed = [];
  const incubating = [];
  const parked = [];
  const rejected = [];

  for (const item of list) {
    const stage = asText(item.stage).toLowerCase();
    if (stage === "proposed") {
      proposed.push(item);
    } else if (stage === "incubating") {
      incubating.push(item);
    } else if (Object.prototype.hasOwnProperty.call(PARKED_STAGE_RANK, stage)) {
      parked.push(item);
    } else if (stage === "rejected") {
      rejected.push(item);
    }
  }

  parked.sort((a, b) => {
    const rankA = lookup(PARKED_STAGE_RANK, asText(a.stage).toLowerCase(), 99);
    const rankB = lookup(PARKED_STAGE_RANK, asText(b.stage).toLowerCase(), 99);
    return rankA - rankB;
  });

  archiveBuckets = { parked, rejected };
  hasLoadedProposals = true;

  const archiveTotal = parked.length + rejected.length;

  if (dom.summaryProposed) {
    dom.summaryProposed.textContent = `${proposed.length} / ${maxActive}`;
  }
  if (dom.summaryIncubating) {
    dom.summaryIncubating.textContent = String(incubating.length);
  }
  if (dom.summaryArchive) {
    dom.summaryArchive.textContent = String(archiveTotal);
  }
  if (dom.archiveParkedCount) {
    dom.archiveParkedCount.textContent = String(parked.length);
  }
  if (dom.archiveRejectedCount) {
    dom.archiveRejectedCount.textContent = String(rejected.length);
  }

  // 1. 正式提案區
  if (dom.proposedCount) {
    dom.proposedCount.textContent = `${proposed.length} / ${maxActive} 筆`;
  }
  if (dom.proposedList) {
    dom.proposedList.replaceChildren();
    if (proposed.length === 0) {
      dom.proposedList.appendChild(
        createEmptyPanel(
          "目前尚無公開正式提案",
          "提案策劃完成市場痛點查證與競品分析後，成熟提案將顯示於此區供審核。",
          true,
        ),
      );
    } else {
      const frag = document.createDocumentFragment();
      for (const item of proposed) {
        frag.appendChild(createProposalCard(item, "proposed"));
      }
      dom.proposedList.appendChild(frag);
    }
  }

  // 2. 孵化中區
  if (dom.incubatingCount) {
    dom.incubatingCount.textContent = `${incubating.length} 筆`;
  }
  if (dom.incubatingList) {
    dom.incubatingList.replaceChildren();
    if (incubating.length === 0) {
      dom.incubatingList.appendChild(
        createEmptyPanel(
          "目前沒有孵化中的提案種子",
          "尚在探索階段的構想方向與待驗證問題將記錄於此。",
          true,
        ),
      );
    } else {
      const frag = document.createDocumentFragment();
      for (const item of incubating) {
        frag.appendChild(createProposalCard(item, "incubating"));
      }
      dom.incubatingList.appendChild(frag);
    }
  }

  // 3. 備案與否決區（依 activeArchiveTab 原地呈現）
  renderArchiveSection();
}

function renderLoadFailure(reason) {
  hasLoadedProposals = false;
  archiveBuckets = { parked: [], rejected: [] };
  syncArchiveTabButtons();
  showBanner(`無法載入公開提案快照（${reason}），請稍後重試。`, "danger");

  if (dom.syncedAt) {
    dom.syncedAt.textContent = "讀取失敗";
  }
  if (dom.summaryProposed) {
    dom.summaryProposed.textContent = "—";
  }
  if (dom.summaryIncubating) {
    dom.summaryIncubating.textContent = "—";
  }
  if (dom.summaryArchive) {
    dom.summaryArchive.textContent = "—";
  }
  if (dom.archiveParkedCount) {
    dom.archiveParkedCount.textContent = "—";
  }
  if (dom.archiveRejectedCount) {
    dom.archiveRejectedCount.textContent = "—";
  }

  const sections = [
    [dom.proposedCount, dom.proposedList, "暫時無法載入正式提案"],
    [dom.incubatingCount, dom.incubatingList, "暫時無法載入孵化中提案"],
    [dom.archiveCount, dom.archiveList, "暫時無法載入備案與否決紀錄"],
  ];

  for (const [countEl, listEl, title] of sections) {
    if (countEl) {
      countEl.textContent = "—";
    }
    if (listEl) {
      listEl.replaceChildren(
        createEmptyPanel(title, "請確認 data/proposals.json 已透過同步腳本產出後重試。"),
      );
    }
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

async function loadProposalsPage() {
  if (dom.retryBtn) {
    dom.retryBtn.disabled = true;
  }

  try {
    const [proposalsResult, dashboardResult] = await Promise.allSettled([
      fetchJson(PROPOSALS_DATA_URL),
      fetchJson(DASHBOARD_DATA_URL),
    ]);

    if (proposalsResult.status === "rejected") {
      throw proposalsResult.reason;
    }

    const proposalsPayload = proposalsResult.value;
    const dashboardPayload = dashboardResult.status === "fulfilled" ? dashboardResult.value : null;

    hideBanner();

    renderHeader(
      {
        teamName: dashboardPayload?.teamName,
        syncedAt: proposalsPayload.syncedAt || dashboardPayload?.syncedAt,
        updatedAt: proposalsPayload.updatedAt || dashboardPayload?.updatedAt,
      },
      {
        teamNameEl: dom.teamName,
        syncedAtEl: dom.syncedAt,
      },
    );

    renderProposalsView(proposalsPayload);

    renderFooter(proposalsPayload, {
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

if (dom.archiveTabParked) {
  dom.archiveTabParked.addEventListener("click", () => {
    setArchiveTab("parked");
  });
}

if (dom.archiveTabRejected) {
  dom.archiveTabRejected.addEventListener("click", () => {
    setArchiveTab("rejected");
  });
}

if (dom.retryBtn) {
  dom.retryBtn.addEventListener("click", () => {
    void loadProposalsPage();
  });
}

syncArchiveTabButtons();
void loadProposalsPage();
