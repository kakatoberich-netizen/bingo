const state = {
  report: null,
  share: null,
  submissionId: null,
  pollingId: null,
  refToken: new URLSearchParams(window.location.search).get("ref") || "",
};

const elements = {
  submissionForm: document.getElementById("submissionForm"),
  telegramUserId: document.getElementById("telegramUserId"),
  sourceTag: document.getElementById("sourceTag"),
  inputType: document.getElementById("inputType"),
  fileField: document.getElementById("fileField"),
  textField: document.getElementById("textField"),
  cvFile: document.getElementById("cvFile"),
  rawText: document.getElementById("rawText"),
  statusMessage: document.getElementById("statusMessage"),
  submitButton: document.getElementById("submitButton"),
  refToken: document.getElementById("refToken"),
  reportSection: document.getElementById("reportSection"),
  warningBanner: document.getElementById("warningBanner"),
  gradeValue: document.getElementById("gradeValue"),
  roleLabel: document.getElementById("roleLabel"),
  scoreLine: document.getElementById("scoreLine"),
  salaryValue: document.getElementById("salaryValue"),
  summaryText: document.getElementById("summaryText"),
  disclaimerText: document.getElementById("disclaimerText"),
  radarChart: document.getElementById("radarChart"),
  dimensionLegend: document.getElementById("dimensionLegend"),
  strengthList: document.getElementById("strengthList"),
  suggestionList: document.getElementById("suggestionList"),
  shareButton: document.getElementById("shareButton"),
  shareResult: document.getElementById("shareResult"),
  posterPreview: document.getElementById("posterPreview"),
  shareLinkAnchor: document.getElementById("shareLinkAnchor"),
  copyLinkButton: document.getElementById("copyLinkButton"),
  shareStatus: document.getElementById("shareStatus"),
};

function makeId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getSessionId() {
  const current = window.localStorage.getItem("cv-gray-session-id");
  if (current) {
    return current;
  }
  const next = makeId();
  window.localStorage.setItem("cv-gray-session-id", next);
  return next;
}

function getStoredTelegramUserId() {
  return window.localStorage.getItem("cv-gray-telegram-user-id") || "";
}

function setStoredTelegramUserId(value) {
  if (value) {
    window.localStorage.setItem("cv-gray-telegram-user-id", value);
  }
}

function applyTelegramContext() {
  const telegram = window.Telegram?.WebApp;
  if (telegram) {
    telegram.ready();
    telegram.expand();
    const telegramUserId = telegram.initDataUnsafe?.user?.id;
    if (telegramUserId) {
      elements.telegramUserId.value = String(telegramUserId);
      elements.telegramUserId.readOnly = true;
      setStoredTelegramUserId(String(telegramUserId));
      return;
    }
  }

  elements.telegramUserId.value = getStoredTelegramUserId();
}

function updateInputVisibility() {
  const value = elements.inputType.value;
  const fileAcceptMap = {
    pdf: ".pdf",
    image: "image/*",
    word: ".doc,.docx",
  };

  if (value === "plain_text") {
    elements.fileField.classList.add("hidden");
    elements.textField.classList.remove("hidden");
  } else {
    elements.fileField.classList.remove("hidden");
    elements.textField.classList.add("hidden");
    elements.cvFile.setAttribute("accept", fileAcceptMap[value] || "*/*");
  }
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error((await response.json()).error || "Request failed");
  }

  return response.json();
}

function renderRadarChart(dimensions) {
  const size = 320;
  const center = size / 2;
  const radius = 104;
  const rings = 5;

  const angleStep = (Math.PI * 2) / dimensions.length;
  const points = dimensions.map((dimension, index) => {
    const angle = -Math.PI / 2 + angleStep * index;
    const scaledRadius = (dimension.score / 100) * radius;
    return [
      center + Math.cos(angle) * scaledRadius,
      center + Math.sin(angle) * scaledRadius,
    ];
  });

  const polygonPoints = points.map((point) => point.join(",")).join(" ");
  const labelPoints = dimensions
    .map((dimension, index) => {
      const angle = -Math.PI / 2 + angleStep * index;
      const labelRadius = radius + 26;
      const x = center + Math.cos(angle) * labelRadius;
      const y = center + Math.sin(angle) * labelRadius;
      return `<text x="${x}" y="${y}" fill="#D7CAE8" font-size="11" text-anchor="middle">${dimension.label}</text>`;
    })
    .join("");

  const ringMarkup = Array.from({ length: rings }, (_, index) => {
    const ringRadius = ((index + 1) / rings) * radius;
    const ringPoints = dimensions
      .map((_dimension, dimensionIndex) => {
        const angle = -Math.PI / 2 + angleStep * dimensionIndex;
        const x = center + Math.cos(angle) * ringRadius;
        const y = center + Math.sin(angle) * ringRadius;
        return `${x},${y}`;
      })
      .join(" ");

    return `<polygon points="${ringPoints}" fill="none" stroke="rgba(255,216,79,0.14)" stroke-width="1" />`;
  }).join("");

  const axisMarkup = dimensions
    .map((_dimension, index) => {
      const angle = -Math.PI / 2 + angleStep * index;
      const x = center + Math.cos(angle) * radius;
      const y = center + Math.sin(angle) * radius;
      return `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" stroke="rgba(255,216,79,0.16)" stroke-width="1" />`;
    })
    .join("");

  elements.radarChart.innerHTML = `
    ${ringMarkup}
    ${axisMarkup}
    <polygon points="${polygonPoints}" fill="rgba(255, 216, 79, 0.22)" stroke="#FFD84F" stroke-width="3" />
    ${points
      .map(
        ([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="5.5" fill="#101010" stroke="#A6F2D0" stroke-width="3" />`
      )
      .join("")}
    ${labelPoints}
  `;
}

function renderDimensionLegend(dimensions) {
  elements.dimensionLegend.innerHTML = dimensions
    .map(
      (dimension) => `
        <div class="legend-row">
          <div class="legend-left">
            <span class="legend-dot"></span>
            <span>${dimension.label}</span>
          </div>
          <strong>${dimension.score}</strong>
        </div>
      `
    )
    .join("");
}

function renderList(container, items, icon) {
  container.innerHTML = items
    .map(
      (item) => `
        <article class="stack-item">
          <div class="stack-icon">${icon}</div>
          <div>
            <h3>${item.title}</h3>
            <p>${item.body}</p>
          </div>
        </article>
      `
    )
    .join("");
}

function renderReport(report) {
  state.report = report;
  elements.reportSection.classList.remove("hidden");
  elements.gradeValue.textContent = report.grade;
  elements.roleLabel.textContent = report.roleLabel;
  elements.scoreLine.textContent = `Score ${report.overallScore} / 100`;
  elements.salaryValue.textContent = `$${report.salaryMinUsdMonthly} - $${report.salaryMaxUsdMonthly}`;
  elements.summaryText.textContent = report.summary;
  elements.disclaimerText.textContent = report.disclaimer;

  if (report.warningMessage) {
    elements.warningBanner.classList.remove("hidden");
    elements.warningBanner.textContent = report.warningMessage;
  } else {
    elements.warningBanner.classList.add("hidden");
    elements.warningBanner.textContent = "";
  }

  renderRadarChart(report.dimensions);
  renderDimensionLegend(report.dimensions);
  renderList(elements.strengthList, report.strengths, "✓");
  renderList(elements.suggestionList, report.suggestions, "!");
}

async function waitForReport(submissionId) {
  const statusResponse = await fetch(`/submissions/${submissionId}/status`);
  const statusData = await statusResponse.json();

  if (statusData.status === "failed") {
    throw new Error("Failed to process this CV. Please try another file.");
  }

  if (statusData.status !== "completed") {
    elements.statusMessage.textContent = "Analyzing your CV...";
    state.pollingId = window.setTimeout(() => {
      waitForReport(submissionId).catch(handleError);
    }, 1500);
    return;
  }

  const reportResponse = await fetch(`/submissions/${submissionId}/report`);
  if (!reportResponse.ok) {
    throw new Error("Report is still unavailable.");
  }

  const report = await reportResponse.json();
  elements.statusMessage.textContent = "Your report is ready.";
  renderReport(report);
}

function setBusy(isBusy) {
  elements.submitButton.disabled = isBusy;
  elements.submitButton.textContent = isBusy ? "Analyzing..." : "Generate My Report";
}

function handleError(error) {
  console.error(error);
  setBusy(false);
  elements.statusMessage.textContent = error.message || "Something went wrong. Please try again.";
}

async function submitForm(event) {
  event.preventDefault();
  if (state.pollingId) {
    window.clearTimeout(state.pollingId);
  }

  const telegramUserId = elements.telegramUserId.value.trim();
  if (!telegramUserId) {
    elements.statusMessage.textContent = "Telegram User ID is required in browser preview mode.";
    return;
  }

  setStoredTelegramUserId(telegramUserId);
  setBusy(true);
  elements.statusMessage.textContent = "Uploading CV...";
  elements.refToken.value = state.refToken;

  const formData = new FormData();
  formData.set("telegramUserId", telegramUserId);
  formData.set("sourceTag", elements.sourceTag.value.trim() || "employee_share");
  formData.set("locale", "km");
  formData.set("inputType", elements.inputType.value);
  formData.set("refToken", state.refToken);

  if (elements.inputType.value === "plain_text") {
    formData.set("rawText", elements.rawText.value);
  } else if (elements.cvFile.files[0]) {
    formData.set("file", elements.cvFile.files[0]);
  }

  try {
    const response = await fetch("/submissions", {
      method: "POST",
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to create submission");
    }

    state.submissionId = data.submissionId;
    await waitForReport(data.submissionId);
  } catch (error) {
    handleError(error);
    return;
  }

  setBusy(false);
}

async function ensureSharePoster() {
  if (!state.submissionId) {
    throw new Error("Generate a report before sharing.");
  }

  if (state.share) {
    return state.share;
  }

  const share = await postJson(`/submissions/${state.submissionId}/share-poster`, {
    baseUrl: window.location.origin,
  });

  state.share = share;
  return share;
}

async function recordShare(share) {
  await postJson("/share-events", {
    submissionId: state.submissionId,
    shareToken: share.shareToken,
    telegramUserId: elements.telegramUserId.value.trim(),
  });
}

async function generateSharePoster() {
  try {
    elements.shareStatus.textContent = "Generating poster...";
    const share = await ensureSharePoster();
    elements.shareResult.classList.remove("hidden");
    elements.posterPreview.src = share.posterUrl;
    elements.shareLinkAnchor.href = share.shareUrl;
    elements.shareLinkAnchor.textContent = "Open Share Link";
    elements.shareStatus.textContent = "Poster is ready. You can open the link or copy it.";
  } catch (error) {
    handleError(error);
  }
}

async function shareViaNative() {
  try {
    const share = await ensureSharePoster();
    const shareText = "Check out my AI CV salary report.";
    const shareLink = `https://t.me/share/url?url=${encodeURIComponent(share.shareUrl)}&text=${encodeURIComponent(
      shareText
    )}`;

    if (window.Telegram?.WebApp?.openTelegramLink) {
      window.Telegram.WebApp.openTelegramLink(shareLink);
    } else if (navigator.share) {
      await navigator.share({
        title: "AI CV Salary Report",
        text: shareText,
        url: share.shareUrl,
      });
    } else {
      await navigator.clipboard.writeText(share.shareUrl);
    }

    await recordShare(share);
    elements.shareStatus.textContent = "Share action recorded successfully.";
  } catch (error) {
    handleError(error);
  }
}

async function copyShareLink() {
  try {
    const share = await ensureSharePoster();
    await navigator.clipboard.writeText(share.shareUrl);
    await recordShare(share);
    elements.shareStatus.textContent = "Share link copied.";
  } catch (error) {
    handleError(error);
  }
}

async function trackOpenEvent() {
  try {
    await postJson("/events", {
      type: "open",
      telegramUserId: elements.telegramUserId.value.trim() || getStoredTelegramUserId() || "preview-user",
      sessionId: getSessionId(),
      refToken: state.refToken || undefined,
      sourceTag: "employee_share",
    });
  } catch (error) {
    console.warn("Failed to track open event", error);
  }
}

function init() {
  applyTelegramContext();
  updateInputVisibility();
  elements.refToken.value = state.refToken;
  elements.inputType.addEventListener("change", updateInputVisibility);
  elements.submissionForm.addEventListener("submit", submitForm);
  elements.shareButton.addEventListener("click", shareViaNative);
  elements.copyLinkButton.addEventListener("click", copyShareLink);
  trackOpenEvent();
}

document.addEventListener("DOMContentLoaded", init);
