import {
  createSvgIcon,
  resolveActorLabel,
  resolveReportStatus,
  sanitizeHttpUrl,
  updateStatusPill,
} from "./renderers.js";

/**
 * 安全取出字串。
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

/**
 * 建立安全比較表格，依 headers 長度自動補齊或安全裁切列儲存格。
 * @param {{ headers?: unknown, rows?: unknown }} rawTable
 * @returns {HTMLDivElement | null}
 */
function createComparisonTable(rawTable) {
  if (!rawTable || typeof rawTable !== "object") {
    return null;
  }

  const headers = Array.isArray(rawTable.headers)
    ? rawTable.headers.map((cell) => (typeof cell === "string" ? cell.trim() : ""))
    : [];
  if (headers.length === 0) {
    return null;
  }

  const colCount = headers.length;
  const rawRows = Array.isArray(rawTable.rows) ? rawTable.rows : [];

  const wrap = document.createElement("div");
  wrap.className = "report-table-wrap";

  const table = document.createElement("table");
  table.className = "report-table";

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const headerText of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = headerText || "—";
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const rawRow of rawRows) {
    if (!Array.isArray(rawRow)) {
      continue;
    }
    const tr = document.createElement("tr");
    for (let colIdx = 0; colIdx < colCount; colIdx += 1) {
      const td = document.createElement("td");
      const rawCell = colIdx < rawRow.length ? rawRow[colIdx] : "";
      const cellText = typeof rawCell === "string" ? rawCell.trim() : "";
      td.textContent = cellText || "—";
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  if (tbody.childElementCount > 0) {
    table.appendChild(tbody);
  }

  wrap.appendChild(table);
  return wrap;
}

/**
 * 建立原生 <dialog> 研究報告雙欄閱讀彈窗控制器。
 * 支援 Esc、關閉鈕、點擊遮罩關閉、章節目錄跳轉，以及關閉後焦點回歸觸發元件。
 * @param {{
 *   dialog: HTMLDialogElement | null,
 *   titleEl: HTMLElement | null,
 *   categoryEl: HTMLElement | null,
 *   statusEl: HTMLElement | null,
 *   metaEl: HTMLElement | null,
 *   bodyEl: HTMLElement | null,
 *   closeBtn: HTMLButtonElement | null
 * }} elements
 */
export function createReportDetailModal(elements) {
  const { dialog, titleEl, categoryEl, statusEl, metaEl, bodyEl, closeBtn } = elements;
  /** @type {HTMLElement | null} */
  let lastTriggerEl = null;

  /**
   * 建構左側 Sticky 導讀欄（研究緣起、章節目錄、標籤、作者與日期）。
   * @param {Record<string, unknown>} report
   * @param {Array<Record<string, unknown>>} sections
   * @returns {HTMLElement}
   */
  function buildSidebar(report, sections) {
    const sidebar = document.createElement("aside");
    sidebar.className = "report-dialog__sidebar";
    sidebar.setAttribute("aria-label", "研究導讀與章節目錄");

    // 1. 研究緣起
    const questionText = asText(report.question);
    if (questionText) {
      const qBlock = document.createElement("section");
      qBlock.className = "report-sidebar-block";

      const qTitle = document.createElement("h3");
      qTitle.className = "report-sidebar-block__title";
      qTitle.textContent = "研究緣起";

      const qBox = document.createElement("div");
      qBox.className = "report-question-box";

      const qText = document.createElement("p");
      qText.className = "report-question-box__text";
      qText.textContent = questionText;
      qBox.appendChild(qText);

      qBlock.append(qTitle, qBox);
      sidebar.appendChild(qBlock);
    }

    // 2. 章節目錄快速跳轉
    if (sections.length > 0) {
      const tocBlock = document.createElement("nav");
      tocBlock.className = "report-sidebar-block";
      tocBlock.setAttribute("aria-label", "章節目錄");

      const tocTitle = document.createElement("h3");
      tocTitle.className = "report-sidebar-block__title";
      tocTitle.textContent = "章節目錄";

      const tocList = document.createElement("ol");
      tocList.className = "report-toc__list";

      sections.forEach((sec, idx) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "report-toc__btn";
        btn.dataset.targetId = `report-sec-${idx}`;

        const num = document.createElement("span");
        num.className = "report-toc__index mono-num";
        num.textContent = String(idx + 1).padStart(2, "0");

        const label = document.createElement("span");
        label.textContent = asText(sec.heading, `章節 ${idx + 1}`);

        btn.append(num, label);
        btn.addEventListener("click", () => {
          if (!bodyEl) {
            return;
          }
          const targetEl = bodyEl.querySelector(`#report-sec-${idx}`);
          if (targetEl instanceof HTMLElement) {
            const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            targetEl.scrollIntoView({
              behavior: reduced ? "auto" : "smooth",
              block: "start",
            });
          }
        });

        li.appendChild(btn);
        tocList.appendChild(li);
      });

      tocBlock.append(tocTitle, tocList);
      sidebar.appendChild(tocBlock);
    }

    // 3. 標籤
    const tags = asStringList(report.tags);
    if (tags.length > 0) {
      const tagsBlock = document.createElement("section");
      tagsBlock.className = "report-sidebar-block";

      const tagsTitle = document.createElement("h3");
      tagsTitle.className = "report-sidebar-block__title";
      tagsTitle.textContent = "關鍵標籤";

      const tagList = document.createElement("ul");
      tagList.className = "detail-tag-list";
      for (const tag of tags) {
        const li = document.createElement("li");
        li.className = "meta-tag";
        li.textContent = tag;
        tagList.appendChild(li);
      }

      tagsBlock.append(tagsTitle, tagList);
      sidebar.appendChild(tagsBlock);
    }

    // 4. 作者與更新資訊
    const metaBlock = document.createElement("section");
    metaBlock.className = "report-sidebar-block";

    const metaTitle = document.createElement("h3");
    metaTitle.className = "report-sidebar-block__title";
    metaTitle.textContent = "研究資訊";

    const metaCard = document.createElement("dl");
    metaCard.className = "report-meta-card";

    const rows = [
      ["作者角色", resolveActorLabel(report.author)],
      ["建立日期", asText(report.createdAt, "—")],
      ["最後更新", asText(report.updatedAt, "—")],
      ["章節數量", `${sections.length} 個章節`],
    ];

    for (const [labelText, valueText] of rows) {
      const row = document.createElement("div");
      row.className = "report-meta-row";

      const dt = document.createElement("dt");
      dt.className = "report-meta-row__label";
      dt.textContent = labelText;

      const dd = document.createElement("dd");
      dd.className = "report-meta-row__value mono-num";
      dd.style.margin = "0";
      dd.textContent = valueText;

      row.append(dt, dd);
      metaCard.appendChild(row);
    }

    metaBlock.append(metaTitle, metaCard);
    sidebar.appendChild(metaBlock);

    return sidebar;
  }

  /**
   * 建構右側主閱讀區（摘要、核心結論、研究章節與表格、參考來源）。
   * @param {Record<string, unknown>} report
   * @param {Array<Record<string, unknown>>} sections
   * @returns {HTMLDivElement}
   */
  function buildMainColumn(report, sections) {
    const main = document.createElement("div");
    main.className = "report-dialog__main";

    // 1. 報告摘要
    const summarySection = document.createElement("section");
    summarySection.className = "detail-section";

    const summaryEl = document.createElement("p");
    summaryEl.id = "report-dialog-summary";
    summaryEl.className = "report-dialog__summary";
    summaryEl.textContent = asText(report.summary, "此研究報告尚無摘要內容。");
    summarySection.appendChild(summaryEl);
    main.appendChild(summarySection);

    // 2. 核心結論 2 欄卡片
    const takeaways = asStringList(report.keyTakeaways);
    if (takeaways.length > 0) {
      const tkSection = document.createElement("section");
      tkSection.className = "detail-section";

      const tkHeading = document.createElement("h3");
      tkHeading.className = "detail-section__title";
      tkHeading.textContent = `核心結論（${takeaways.length} 項）`;

      const grid = document.createElement("ol");
      grid.className = "report-takeaways-grid";

      takeaways.forEach((itemText, idx) => {
        const card = document.createElement("li");
        card.className = "report-takeaway-card";

        const num = document.createElement("span");
        num.className = "report-takeaway-card__num mono-num";
        num.textContent = `重點 ${String(idx + 1).padStart(2, "0")}`;

        const text = document.createElement("p");
        text.className = "report-takeaway-card__text";
        text.textContent = itemText;

        card.append(num, text);
        grid.appendChild(card);
      });

      tkSection.append(tkHeading, grid);
      main.appendChild(tkSection);
    }

    // 3. 研究章節
    if (sections.length > 0) {
      const sectionsWrap = document.createElement("div");
      sectionsWrap.className = "report-sections";

      sections.forEach((sec, idx) => {
        const secEl = document.createElement("section");
        secEl.id = `report-sec-${idx}`;
        secEl.className = "report-section";

        const secHeader = document.createElement("div");
        secHeader.className = "report-section__header";

        const secNum = document.createElement("span");
        secNum.className = "report-section__index mono-num";
        secNum.textContent = String(idx + 1).padStart(2, "0");

        const secTitle = document.createElement("h3");
        secTitle.className = "report-section__title";
        secTitle.textContent = asText(sec.heading, `章節 ${idx + 1}`);

        secHeader.append(secNum, secTitle);
        secEl.appendChild(secHeader);

        const bodyText = asText(sec.body);
        if (bodyText) {
          const p = document.createElement("p");
          p.className = "report-section__body";
          p.textContent = bodyText;
          secEl.appendChild(p);
        }

        const bullets = asStringList(sec.bullets);
        if (bullets.length > 0) {
          const ul = document.createElement("ul");
          ul.className = "report-section__bullets";
          for (const bulletText of bullets) {
            const li = document.createElement("li");
            li.className = "report-section__bullet";
            li.textContent = bulletText;
            ul.appendChild(li);
          }
          secEl.appendChild(ul);
        }

        const tableEl = createComparisonTable(sec.table);
        if (tableEl) {
          secEl.appendChild(tableEl);
        }

        sectionsWrap.appendChild(secEl);
      });

      main.appendChild(sectionsWrap);
    }

    // 4. 底部參考來源連結區（僅允許 http/https）
    const rawSources = Array.isArray(report.sources) ? report.sources : [];
    const validSources = [];
    for (const src of rawSources) {
      if (!src || typeof src !== "object") {
        continue;
      }
      const safeUrl = sanitizeHttpUrl(src.url);
      if (!safeUrl) {
        continue;
      }
      validSources.push({
        title: asText(src.title, safeUrl),
        url: safeUrl,
      });
    }

    if (validSources.length > 0) {
      const srcSection = document.createElement("section");
      srcSection.className = "detail-section report-sources-section";

      const srcHeading = document.createElement("h3");
      srcHeading.className = "detail-section__title";
      srcHeading.textContent = `參考來源（${validSources.length} 筆）`;

      const ul = document.createElement("ul");
      ul.className = "report-sources-list";

      for (const item of validSources) {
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

      srcSection.append(srcHeading, ul);
      main.appendChild(srcSection);
    }

    return main;
  }

  function renderBody(report) {
    if (!bodyEl) {
      return;
    }

    bodyEl.replaceChildren();
    const sections = Array.isArray(report.sections)
      ? report.sections.filter((sec) => sec && typeof sec === "object")
      : [];

    const layout = document.createElement("div");
    layout.className = "report-dialog__layout";
    layout.append(buildSidebar(report, sections), buildMainColumn(report, sections));
    bodyEl.appendChild(layout);
  }

  function open(report, triggerEl = null) {
    if (!dialog || !report || typeof report !== "object") {
      return;
    }

    lastTriggerEl = triggerEl instanceof HTMLElement
      ? triggerEl
      : (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    if (titleEl) {
      titleEl.textContent = asText(report.title, "未命名研究報告");
    }

    const categoryText = asText(report.category);
    if (categoryEl) {
      if (categoryText) {
        categoryEl.textContent = categoryText;
        categoryEl.hidden = false;
      } else {
        categoryEl.textContent = "";
        categoryEl.hidden = true;
      }
    }

    const statusInfo = resolveReportStatus(report.status);
    updateStatusPill(statusEl, statusInfo.label, statusInfo.tone);

    const sections = Array.isArray(report.sections) ? report.sections : [];
    const takeaways = asStringList(report.keyTakeaways);
    const updatedText = asText(report.updatedAt) || asText(report.createdAt) || "—";
    const authorText = resolveActorLabel(report.author);

    if (metaEl) {
      metaEl.textContent = `作者 ${authorText} · 更新 ${updatedText} · ${sections.length} 個章節 · ${takeaways.length} 項核心結論`;
    }

    renderBody(report);

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute("open", "");
    }

    if (bodyEl) {
      bodyEl.scrollTop = 0;
    }
    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function close() {
    if (!dialog || !dialog.open) {
      return;
    }
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      restoreFocus();
    }
  }

  function restoreFocus() {
    if (lastTriggerEl && lastTriggerEl.isConnected) {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      close();
    });
  }

  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        close();
      }
    });

    dialog.addEventListener("close", () => {
      restoreFocus();
    });
  }

  return {
    open,
    close,
  };
}
