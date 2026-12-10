import {
  createSvgIcon,
  resolveEnvTierLabel,
  resolveProjectProgress,
  resolveProjectStatus,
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
 * 建立原生 <dialog> 專案詳情與歷史更新時間軸控制器。
 * 支援 Esc、關閉鈕、點擊遮罩關閉，以及關閉後焦點回歸至觸發元件。
 * @param {{
 *   dialog: HTMLDialogElement | null,
 *   titleEl: HTMLElement | null,
 *   versionEl: HTMLElement | null,
 *   statusEl: HTMLElement | null,
 *   progressEl: HTMLElement | null,
 *   bodyEl: HTMLElement | null,
 *   closeBtn: HTMLButtonElement | null
 * }} elements
 */
export function createProjectDetailModal(elements) {
  const { dialog, titleEl, versionEl, statusEl, progressEl, bodyEl, closeBtn } = elements;
  /** @type {HTMLElement | null} */
  let lastTriggerEl = null;

  function renderBody(project) {
    if (!bodyEl) {
      return;
    }

    bodyEl.replaceChildren();
    const fragment = document.createDocumentFragment();

    // 1. 完整摘要與專案元資訊
    const overviewSection = document.createElement("section");
    overviewSection.className = "detail-section";

    const summaryEl = document.createElement("p");
    summaryEl.id = "detail-dialog-summary";
    summaryEl.className = "detail-summary";
    summaryEl.textContent = asText(project.summary, "此專案暫無詳細說明。");
    overviewSection.appendChild(summaryEl);

    const metaRow = document.createElement("div");
    metaRow.className = "detail-meta-row";

    const safeUrl = sanitizeHttpUrl(project.url);
    if (safeUrl) {
      const link = document.createElement("a");
      link.className = "project-link mono-num";
      link.href = safeUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      const label = document.createElement("span");
      label.textContent = safeUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
      link.append(label, createSvgIcon("external-link"));
      metaRow.appendChild(link);
    }

    const repoText = asText(project.repo);
    if (repoText) {
      const repoTag = document.createElement("span");
      repoTag.className = "meta-tag mono-num";
      repoTag.setAttribute("translate", "no");
      repoTag.textContent = repoText;
      metaRow.appendChild(repoTag);
    }

    const envTierText = resolveEnvTierLabel(project.envTier);
    if (envTierText) {
      const tierTag = document.createElement("span");
      tierTag.className = "meta-tag";
      tierTag.textContent = envTierText;
      metaRow.appendChild(tierTag);
    }

    if (metaRow.childElementCount > 0) {
      overviewSection.appendChild(metaRow);
    }
    fragment.appendChild(overviewSection);

    // 2. 下一步焦點（nextUp）
    const nextUpText = asText(project.nextUp);
    if (nextUpText) {
      const nextSection = document.createElement("section");
      nextSection.className = "detail-section";

      const heading = document.createElement("h3");
      heading.className = "detail-section__title";
      heading.textContent = "目前推進焦點";

      const box = document.createElement("div");
      box.className = "recessed-box";
      const desc = document.createElement("p");
      desc.className = "recessed-box__desc";
      desc.textContent = nextUpText;
      box.appendChild(desc);

      nextSection.append(heading, box);
      fragment.appendChild(nextSection);
    }

    // 3. 技術棧（techStack）
    const techStack = Array.isArray(project.techStack)
      ? project.techStack.map((item) => asText(item)).filter(Boolean)
      : [];
    if (techStack.length > 0) {
      const stackSection = document.createElement("section");
      stackSection.className = "detail-section";

      const heading = document.createElement("h3");
      heading.className = "detail-section__title";
      heading.textContent = "技術棧";

      const list = document.createElement("ul");
      list.className = "detail-tag-list";
      for (const tech of techStack) {
        const li = document.createElement("li");
        li.className = "meta-tag";
        li.textContent = tech;
        list.appendChild(li);
      }

      stackSection.append(heading, list);
      fragment.appendChild(stackSection);
    }

    // 4. 全部里程碑
    const milestones = Array.isArray(project.milestones) ? project.milestones : [];
    const msSection = document.createElement("section");
    msSection.className = "detail-section";

    const msHeading = document.createElement("h3");
    msHeading.className = "detail-section__title";
    const doneCount = milestones.filter((item) => Boolean(item) && item.done === true).length;
    msHeading.textContent = milestones.length > 0
      ? `全部里程碑（${doneCount} / ${milestones.length}）`
      : "全部里程碑";
    msSection.appendChild(msHeading);

    if (milestones.length === 0) {
      const empty = document.createElement("p");
      empty.className = "role-card__empty";
      empty.textContent = "目前尚未建立公開里程碑。";
      msSection.appendChild(empty);
    } else {
      const msList = document.createElement("ol");
      msList.className = "detail-milestones";
      let currentAssigned = false;

      milestones.forEach((ms, idx) => {
        const isDone = Boolean(ms) && ms.done === true;
        let state = "pending";
        let stateLabel = "待開始";
        if (isDone) {
          state = "done";
          stateLabel = "已完成";
        } else if (!currentAssigned) {
          currentAssigned = true;
          state = "current";
          stateLabel = "目前階段";
        }

        const li = document.createElement("li");
        li.className = `detail-milestone detail-milestone--${state}`;

        const node = document.createElement("span");
        node.className = "detail-milestone__node";
        node.setAttribute("aria-hidden", "true");

        const indexEl = document.createElement("span");
        indexEl.className = "detail-milestone__index mono-num";
        indexEl.textContent = String(idx + 1).padStart(2, "0");

        const title = document.createElement("span");
        title.className = "detail-milestone__title";
        title.textContent = asText(ms?.title, `階段 ${idx + 1}`);

        const badge = document.createElement("span");
        badge.className = "detail-milestone__state";
        badge.textContent = stateLabel;

        li.append(node, indexEl, title, badge);
        msList.appendChild(li);
      });

      msSection.appendChild(msList);
    }
    fragment.appendChild(msSection);

    // 5. 歷史功能更新時間軸（changelog，最新在前）
    const rawChangelog = Array.isArray(project.changelog)
      ? project.changelog.filter((entry) => entry && typeof entry === "object")
      : [];
    const changelog = [...rawChangelog].reverse();

    const clSection = document.createElement("section");
    clSection.className = "detail-section";

    const clHeading = document.createElement("h3");
    clHeading.className = "detail-section__title";
    clHeading.textContent = "歷史功能更新紀錄";
    clSection.appendChild(clHeading);

    if (changelog.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "recessed-box";
      const emptyDesc = document.createElement("p");
      emptyDesc.className = "recessed-box__desc";
      emptyDesc.textContent = "此專案尚無公開版本更新紀錄。";
      emptyBox.appendChild(emptyDesc);
      clSection.appendChild(emptyBox);
    } else {
      const timeline = document.createElement("ol");
      timeline.className = "changelog-timeline";

      changelog.forEach((entry, idx) => {
        const li = document.createElement("li");
        li.className = idx === 0 ? "changelog-entry changelog-entry--latest" : "changelog-entry";

        const marker = document.createElement("span");
        marker.className = "changelog-entry__marker";
        marker.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");
        content.className = "changelog-entry__content";

        const head = document.createElement("div");
        head.className = "changelog-entry__head";

        const ver = asText(entry.version);
        if (ver) {
          const verTag = document.createElement("span");
          verTag.className = "meta-tag mono-num";
          verTag.setAttribute("translate", "no");
          verTag.textContent = ver;
          head.appendChild(verTag);
        }

        const dateText = asText(entry.date);
        if (dateText) {
          const dateEl = document.createElement("time");
          dateEl.className = "changelog-entry__date mono-num";
          dateEl.setAttribute("datetime", dateText);
          dateEl.textContent = dateText;
          head.appendChild(dateEl);
        }

        const entryTitle = document.createElement("h4");
        entryTitle.className = "changelog-entry__title";
        entryTitle.textContent = asText(entry.title, "版本更新");

        content.append(head, entryTitle);

        const items = Array.isArray(entry.items)
          ? entry.items.map((item) => asText(item)).filter(Boolean)
          : [];
        if (items.length > 0) {
          const ul = document.createElement("ul");
          ul.className = "changelog-entry__items";
          for (const itemText of items) {
            const itemLi = document.createElement("li");
            itemLi.className = "changelog-entry__item";
            itemLi.textContent = itemText;
            ul.appendChild(itemLi);
          }
          content.appendChild(ul);
        }

        li.append(marker, content);
        timeline.appendChild(li);
      });

      clSection.appendChild(timeline);
    }

    fragment.appendChild(clSection);
    bodyEl.appendChild(fragment);
  }

  function open(project, triggerEl = null) {
    if (!dialog || !project || typeof project !== "object") {
      return;
    }

    lastTriggerEl = triggerEl instanceof HTMLElement
      ? triggerEl
      : (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    if (titleEl) {
      titleEl.textContent = asText(project.name, "未命名專案");
    }

    const versionText = asText(project.version);
    if (versionEl) {
      if (versionText) {
        versionEl.textContent = versionText;
        versionEl.setAttribute("translate", "no");
        versionEl.hidden = false;
      } else {
        versionEl.textContent = "";
        versionEl.hidden = true;
      }
    }

    const statusInfo = resolveProjectStatus(project.status);
    updateStatusPill(statusEl, statusInfo.label, statusInfo.tone);

    const milestones = Array.isArray(project.milestones) ? project.milestones : [];
    const progress = resolveProjectProgress(project.progress, milestones);
    const doneCount = milestones.filter((item) => Boolean(item) && item.done === true).length;
    if (progressEl) {
      progressEl.textContent = milestones.length > 0
        ? `整體進度 ${progress}% · 已完成 ${doneCount} / ${milestones.length} 里程碑`
        : `整體進度 ${progress}%`;
    }

    renderBody(project);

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
    // 點擊遮罩背景關閉（.detail-dialog 本身無內距，內容在 .detail-dialog__surface 內）
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        close();
      }
    });

    // 原生 Esc cancel 與 closeBtn / backdrop 都會觸發 close 事件，統一歸還焦點
    dialog.addEventListener("close", () => {
      restoreFocus();
    });
  }

  return {
    open,
    close,
  };
}
