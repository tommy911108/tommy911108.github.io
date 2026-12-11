import { formatTimestamp, updateStatusPill } from "./renderers.js";

const QUOTA_STATUS_MAP = Object.assign(Object.create(null), {
  ok: { label: "已同步", tone: "ok" },
  stale: { label: "沿用前次快照", tone: "warn" },
  unconfigured: { label: "尚未設定", tone: "neutral" },
  error: { label: "同步異常", tone: "danger" },
});

const WINDOW_META_MAP = Object.assign(Object.create(null), {
  "5h": { label: "5 小時", ariaLabel: "5 小時窗口", rank: 0 },
  weekly: { label: "每週", ariaLabel: "每週配額", rank: 1 },
});

const PREFERRED_GROUP_ORDER = ["Gemini Models", "Claude and GPT models"];

/**
 * 安全查表，避免 __proto__ / constructor 命中原型鏈。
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
 * 將百分比夾限於 0–100，非合法數字回傳 null。
 * @param {unknown} rawValue
 * @returns {number | null}
 */
export function clampPct(rawValue) {
  if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) {
    return null;
  }
  const clamped = Math.min(100, Math.max(0, rawValue));
  return Number.isInteger(clamped) ? clamped : Number(clamped.toFixed(1));
}

/**
 * 依剩餘百分比判定語意色階：>=50% ok、20–49% warn、<20% danger。
 * @param {number | null} pct
 * @returns {"ok" | "warn" | "danger" | "neutral"}
 */
export function getQuotaTone(pct) {
  if (pct === null) {
    return "neutral";
  }
  if (pct >= 50) {
    return "ok";
  }
  if (pct >= 20) {
    return "warn";
  }
  return "danger";
}

/**
 * 格式化配額剩餘百分比文字。
 * @param {number | null} pct
 * @returns {string}
 */
function formatPctLabel(pct) {
  if (pct === null) {
    return "—";
  }
  return `${pct}%`;
}

/**
 * 補齊兩位數。
 * @param {number} num
 * @returns {string}
 */
function pad2(num) {
  return String(num).padStart(2, "0");
}

/**
 * 計算單一配額桶的重置時間顯示文字與狀態（絕不產生負數）。
 * @param {unknown} resetAt
 * @param {number | null} remainingPct
 * @param {number} nowMs
 * @returns {{ text: string, expired: boolean, activeCountdown: boolean, title: string | null }}
 */
export function formatCountdown(resetAt, remainingPct, nowMs = Date.now()) {
  if (resetAt === null || resetAt === undefined || (typeof resetAt === "string" && !resetAt.trim())) {
    const emptyText = remainingPct === 100 ? "滿額無需重置" : "未設定重置時間";
    return {
      text: emptyText,
      expired: false,
      activeCountdown: false,
      title: null,
    };
  }

  if (typeof resetAt !== "string") {
    return {
      text: "未設定重置時間",
      expired: false,
      activeCountdown: false,
      title: null,
    };
  }

  const targetMs = Date.parse(resetAt);
  if (Number.isNaN(targetMs)) {
    return {
      text: "重置時間格式異常",
      expired: false,
      activeCountdown: false,
      title: null,
    };
  }

  const formattedLocal = formatTimestamp(resetAt);
  const title = formattedLocal !== "—" ? `預計重置時間：${formattedLocal}` : null;
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) {
    return {
      text: "預估已補滿（待本機同步）",
      expired: true,
      activeCountdown: false,
      title,
    };
  }

  const totalSeconds = Math.max(1, Math.ceil(diffMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const clock = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  const countdownText = days > 0 ? `重置倒數 ${days}天 ${clock}` : `重置倒數 ${clock}`;

  return {
    text: countdownText,
    expired: false,
    activeCountdown: true,
    title,
  };
}

/**
 * 將 models 依群組分組，並排序群組與桶位（上層 5h、下層 weekly）。
 * @param {unknown} rawModels
 * @returns {Array<{ group: string, buckets: Array<Record<string, unknown>> }>}
 */
export function groupQuotaModels(rawModels) {
  if (!Array.isArray(rawModels)) {
    return [];
  }

  const groupMap = Object.create(null);
  const encounteredOrder = [];

  for (const item of rawModels) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const groupName = asText(item.group, "模型群組");
    if (!Object.prototype.hasOwnProperty.call(groupMap, groupName)) {
      groupMap[groupName] = [];
      encounteredOrder.push(groupName);
    }
    groupMap[groupName].push(item);
  }

  encounteredOrder.sort((a, b) => {
    const idxA = PREFERRED_GROUP_ORDER.indexOf(a);
    const idxB = PREFERRED_GROUP_ORDER.indexOf(b);
    const rankA = idxA === -1 ? PREFERRED_GROUP_ORDER.length : idxA;
    const rankB = idxB === -1 ? PREFERRED_GROUP_ORDER.length : idxB;
    return rankA - rankB;
  });

  return encounteredOrder.map((group) => {
    const buckets = [...groupMap[group]].sort((a, b) => {
      const keyA = asText(a.window).toLowerCase();
      const keyB = asText(b.window).toLowerCase();
      const rankA = lookup(WINDOW_META_MAP, keyA, { rank: 99 }).rank;
      const rankB = lookup(WINDOW_META_MAP, keyB, { rank: 99 }).rank;
      return rankA - rankB;
    });

    return { group, buckets };
  });
}

/**
 * 解析配額物件的最終狀態鍵值。
 * @param {Record<string, unknown> | null | undefined} quota
 * @returns {"ok" | "stale" | "unconfigured" | "error"}
 */
function resolveQuotaStatus(quota) {
  if (!quota || typeof quota !== "object") {
    return "unconfigured";
  }

  const rawStatus = asText(quota.status).toLowerCase();
  if (rawStatus === "ok" || rawStatus === "stale" || rawStatus === "unconfigured" || rawStatus === "error") {
    return rawStatus;
  }

  return quota.configured === true ? "ok" : "unconfigured";
}

/**
 * 建立內凹降級狀態提示框（態 B）。
 * @param {string} titleText
 * @param {string} descText
 * @param {string | null} hintText
 * @param {"neutral" | "warn" | "danger"} tone
 * @returns {HTMLDivElement}
 */
function createFallbackBox(titleText, descText, hintText, tone = "neutral") {
  const box = document.createElement("div");
  box.className = tone === "neutral" ? "recessed-box" : `recessed-box recessed-box--${tone}`;

  const title = document.createElement("p");
  title.className = "recessed-box__title";
  title.textContent = titleText;

  const desc = document.createElement("p");
  desc.className = "recessed-box__desc";
  desc.textContent = descText;

  box.append(title, desc);

  if (hintText) {
    const meta = document.createElement("p");
    meta.className = "recessed-box__meta";
    meta.textContent = hintText;
    box.appendChild(meta);
  }

  return box;
}

/**
 * 建立配額上方狀態橫條（用於 stale / error 降級保留快照提示）。
 * @param {string} text
 * @param {"warn" | "danger"} tone
 * @returns {HTMLDivElement}
 */
function createQuotaNotice(text, tone) {
  const notice = document.createElement("div");
  notice.className = `quota-notice quota-notice--${tone}`;
  notice.setAttribute("role", "status");

  const dot = document.createElement("span");
  dot.className = "status-dot";
  dot.setAttribute("aria-hidden", "true");

  const msg = document.createElement("p");
  msg.className = "quota-notice__text";
  msg.textContent = text;

  notice.append(dot, msg);
  return notice;
}

/**
 * 建立配額雙群組四桶與單一計時器倒數控制器。
 * @param {{
 *   container: HTMLElement | null,
 *   sourceEl: HTMLElement | null,
 *   syncedAtEl: HTMLElement | null,
 *   statusBadgeEl: HTMLElement | null
 * }} elements
 */
export function createQuotaWidget(elements) {
  /** @type {number | null} */
  let intervalId = null;
  /**
   * @type {Array<{
   *   el: HTMLElement,
   *   rowEl: HTMLElement,
   *   trackEl: HTMLElement,
   *   fillEl: HTMLElement,
   *   pctEl: HTMLElement,
   *   resetAt: unknown,
   *   remainingPct: number | null
   * }>}
   */
  let trackedCountdowns = [];

  function stopTimer() {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  }

  /**
   * 同步單一配額桶的百分比、進度條、語意色階與無障礙屬性；
   * 當 resetAt 已過期（expired === true）時自動補滿至 100% 並轉為 ok 苔松綠。
   * @param {typeof trackedCountdowns[number]} entry
   * @param {boolean} expired
   */
  function applyBucketVisualState(entry, expired) {
    const effectivePct = expired ? 100 : entry.remainingPct;
    const effectiveTone = expired ? "ok" : getQuotaTone(effectivePct);
    const ratio = effectivePct === null ? 0 : effectivePct / 100;

    entry.rowEl.className = `quota-bucket quota-bucket--${effectiveTone}`;
    entry.fillEl.className = `quota-fill quota-fill--${effectiveTone}`;
    entry.fillEl.style.transform = `scaleX(${ratio})`;
    entry.pctEl.className = `quota-bucket__pct quota-bucket__pct--${effectiveTone} mono-num`;
    entry.pctEl.textContent = effectivePct === null ? "—" : `剩餘 ${formatPctLabel(effectivePct)}`;

    if (expired) {
      entry.trackEl.setAttribute("aria-valuenow", "100");
      entry.trackEl.setAttribute("aria-valuetext", "預估已補滿至 100%（待本機同步）");
    } else if (effectivePct !== null) {
      entry.trackEl.setAttribute("aria-valuenow", String(effectivePct));
      entry.trackEl.setAttribute("aria-valuetext", `剩餘 ${effectivePct}%`);
    } else {
      entry.trackEl.removeAttribute("aria-valuenow");
      entry.trackEl.setAttribute("aria-valuetext", "無效數值");
    }
  }

  function refreshCountdowns() {
    if (trackedCountdowns.length === 0) {
      stopTimer();
      return false;
    }

    const nowMs = Date.now();
    let hasActive = false;

    for (const entry of trackedCountdowns) {
      const result = formatCountdown(entry.resetAt, entry.remainingPct, nowMs);
      applyBucketVisualState(entry, result.expired);
      entry.el.textContent = result.text;
      entry.el.classList.toggle("quota-bucket__reset--expired", result.expired);
      if (result.title) {
        entry.el.setAttribute("title", result.title);
      } else {
        entry.el.removeAttribute("title");
      }
      if (result.activeCountdown) {
        hasActive = true;
      }
    }

    if (!hasActive) {
      stopTimer();
    }

    return hasActive;
  }

  function startTimerIfNeeded() {
    stopTimer();
    const hasActive = refreshCountdowns();
    if (!document.hidden && hasActive) {
      intervalId = window.setInterval(() => {
        refreshCountdowns();
      }, 1000);
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopTimer();
      return;
    }
    startTimerIfNeeded();
  }

  document.addEventListener("visibilitychange", handleVisibilityChange);

  /**
   * 渲染配額模組。
   * @param {Record<string, unknown> | null | undefined} quota
   */
  function render(quota) {
    stopTimer();
    trackedCountdowns = [];

    const sourceText = asText(quota?.source, "agy usage --json");
    if (elements.sourceEl) {
      elements.sourceEl.textContent = sourceText;
    }

    const syncedIso = asText(quota?.lastSyncedAt);
    if (elements.syncedAtEl) {
      elements.syncedAtEl.textContent = syncedIso ? `同步於 ${formatTimestamp(syncedIso)}` : "尚未同步";
      if (syncedIso) {
        elements.syncedAtEl.setAttribute("datetime", syncedIso);
        elements.syncedAtEl.setAttribute("title", syncedIso);
      } else {
        elements.syncedAtEl.removeAttribute("datetime");
        elements.syncedAtEl.removeAttribute("title");
      }
    }

    const status = resolveQuotaStatus(quota);
    const statusInfo = lookup(QUOTA_STATUS_MAP, status, { label: "待確認", tone: "neutral" });
    updateStatusPill(elements.statusBadgeEl, statusInfo.label, statusInfo.tone);

    const container = elements.container;
    if (!container) {
      return;
    }

    container.replaceChildren();

    const groups = groupQuotaModels(quota?.models);
    const noteText = asText(quota?.note);

    // 態 B：未設定或錯誤且無可顯示之模型配額快照
    if (status === "unconfigured" || (quota?.configured === false && status === "ok")) {
      container.appendChild(
        createFallbackBox(
          "尚未取得本機 agy 配額快照",
          noteText || "目前尚未偵測到本機 agy CLI 或尚未執行首次配額同步。",
          "操作指引：於本機確認已登入 agy CLI 後，執行公開安全同步腳本即可更新此區。",
          "neutral",
        ),
      );
      return;
    }

    if (status === "error" && groups.length === 0) {
      container.appendChild(
        createFallbackBox(
          "模型配額同步異常",
          noteText || "無法讀取本機 agy 配額資訊，且尚無前次有效快照可沿用。",
          "系統已自動阻斷無效或模擬數字顯示；請檢查 agy 登入狀態後重新同步。",
          "danger",
        ),
      );
      return;
    }

    if (groups.length === 0) {
      container.appendChild(
        createFallbackBox(
          status === "stale" ? "前次快照無可顯示的模型配額項目" : "目前尚無模型配額資料",
          noteText || "公開快照內的模型配額清單為空，請重新執行本機同步腳本。",
          null,
          status === "stale" ? "warn" : "neutral",
        ),
      );
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.className = "quota-content";

    // stale 或有資料的 error 狀態：在量表上方補上明確降級提示
    if (status === "stale") {
      const staleMsg = noteText
        ? `本次本機同步未成功，目前沿用前次有效快照（${noteText}）。`
        : "本次本機同步未成功，目前沿用前次有效配額快照。";
      wrapper.appendChild(createQuotaNotice(staleMsg, "warn"));
    } else if (status === "error") {
      const errorMsg = noteText
        ? `配額同步發生異常（${noteText}），以下為僅供參考之暫存項目。`
        : "配額同步發生異常，資料可能已過期。";
      wrapper.appendChild(createQuotaNotice(errorMsg, "danger"));
    }

    // 態 A：雙群組等寬網格 + 雙層進度列（5h / weekly）
    const grid = document.createElement("div");
    grid.className = "quota-grid";

    for (const groupEntry of groups) {
      const card = document.createElement("article");
      card.className = "quota-card";
      card.setAttribute("aria-label", `${groupEntry.group} 模型配額`);

      const cardHeader = document.createElement("div");
      cardHeader.className = "quota-card__header";

      const titleEl = document.createElement("h3");
      titleEl.className = "quota-card__title";
      titleEl.textContent = groupEntry.group;

      const countEl = document.createElement("span");
      countEl.className = "quota-card__count mono-num";
      countEl.textContent = `${groupEntry.buckets.length} 窗口`;

      cardHeader.append(titleEl, countEl);
      card.appendChild(cardHeader);

      const bucketList = document.createElement("div");
      bucketList.className = "quota-buckets";

      for (const bucket of groupEntry.buckets) {
        const windowKey = asText(bucket.window).toLowerCase();
        const windowMeta = lookup(WINDOW_META_MAP, windowKey, {
          label: asText(bucket.window, asText(bucket.name, "配額")),
          ariaLabel: asText(bucket.name, "配額窗口"),
          rank: 99,
        });

        const pct = clampPct(bucket.remainingPct);
        const tone = getQuotaTone(pct);
        const ratio = pct === null ? 0 : pct / 100;

        const row = document.createElement("div");
        row.className = `quota-bucket quota-bucket--${tone}`;
        row.dataset.window = windowKey || "custom";

        const labelEl = document.createElement("span");
        labelEl.className = "quota-bucket__window";
        labelEl.textContent = windowMeta.label;
        const rawBucketName = asText(bucket.name);
        if (rawBucketName) {
          labelEl.setAttribute("title", rawBucketName);
        }

        const track = document.createElement("div");
        track.className = "quota-track";
        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-label", `${groupEntry.group} ${windowMeta.ariaLabel}剩餘配額`);
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        if (pct !== null) {
          track.setAttribute("aria-valuenow", String(pct));
          track.setAttribute("aria-valuetext", `剩餘 ${pct}%`);
        } else {
          track.setAttribute("aria-valuetext", "無效數值");
        }

        const fill = document.createElement("div");
        fill.className = `quota-fill quota-fill--${tone}`;
        fill.style.transform = `scaleX(${ratio})`;
        track.appendChild(fill);

        const metrics = document.createElement("div");
        metrics.className = "quota-bucket__metrics";

        const pctEl = document.createElement("span");
        pctEl.className = `quota-bucket__pct quota-bucket__pct--${tone} mono-num`;
        pctEl.textContent = pct === null ? "—" : `剩餘 ${formatPctLabel(pct)}`;

        const resetEl = document.createElement("span");
        resetEl.className = "quota-bucket__reset mono-num";

        trackedCountdowns.push({
          el: resetEl,
          rowEl: row,
          trackEl: track,
          fillEl: fill,
          pctEl,
          resetAt: bucket.resetAt,
          remainingPct: pct,
        });

        metrics.append(pctEl, resetEl);
        row.append(labelEl, track, metrics);
        bucketList.appendChild(row);
      }

      card.appendChild(bucketList);
      grid.appendChild(card);
    }

    wrapper.appendChild(grid);

    if (status === "ok" && noteText) {
      const footnote = document.createElement("p");
      footnote.className = "quota-footnote";
      footnote.textContent = noteText;
      wrapper.appendChild(footnote);
    }

    container.appendChild(wrapper);
    startTimerIfNeeded();
  }

  function clearTimer() {
    stopTimer();
    trackedCountdowns = [];
  }

  function destroy() {
    clearTimer();
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }

  return {
    render,
    clearTimer,
    destroy,
  };
}
