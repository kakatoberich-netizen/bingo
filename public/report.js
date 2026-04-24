const DIMENSION_COLORS = ["#3A36FF", "#B43BF2", "#4F86FF", "#F59E0B", "#22C55E"];

const reportState = {
  share: null,
  submissionId: window.location.pathname.split("/").pop() || "",
};

const reportElements = {
  reportLoadingState: document.getElementById("reportLoadingState"),
  reportView: document.getElementById("reportView"),
  warningBanner: document.getElementById("warningBanner"),
  warningText: document.getElementById("warningText"),
  gradeValue: document.getElementById("gradeValue"),
  roleLabel: document.getElementById("roleLabel"),
  marketPositionTitle: document.getElementById("marketPositionTitle"),
  scoreLine: document.getElementById("scoreLine"),
  salaryValue: document.getElementById("salaryValue"),
  salaryMeta: document.getElementById("salaryMeta"),
  salaryFill: document.getElementById("salaryFill"),
  salaryMarker: document.getElementById("salaryMarker"),
  salaryFloor: document.getElementById("salaryFloor"),
  salaryCeiling: document.getElementById("salaryCeiling"),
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

function formatUsd(value) {
  return `$${Number(value).toLocaleString("en-US")}`;
}

function getMarketPositionTitle(score) {
  if (score >= 85) {
    return "CV ដែលទីផ្សារចង់បាន";
  }
  if (score >= 70) {
    return "CV មានតម្លៃប្រកួតប្រជែង";
  }
  if (score >= 55) {
    return "CV នេះអាចឡើងថ្លៃបាន";
  }
  return "CV នេះត្រូវកែលម្អ";
}

function getMarketPercentile(score) {
  return Math.max(12, Math.min(96, Math.round(score * 0.88 + 7)));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSalaryScale(report) {
  const midpoint = report.salaryMidUsdMonthly || Math.round((report.salaryMinUsdMonthly + report.salaryMaxUsdMonthly) / 2);
  const floor = Math.max(100, Math.floor((report.salaryMinUsdMonthly * 0.7) / 50) * 50);
  const ceiling = Math.max(floor + 400, Math.ceil((report.salaryMaxUsdMonthly * 1.35) / 100) * 100);
  const markerPercent = Math.max(
    8,
    Math.min(92, Math.round(((midpoint - floor) / Math.max(1, ceiling - floor)) * 100))
  );
  const fillPercent = Math.max(10, Math.min(88, markerPercent - 8));

  return {
    midpoint,
    floor,
    ceiling,
    markerPercent,
    fillPercent,
  };
}

function renderRadarChart(dimensions) {
  const size = 360;
  const center = size / 2;
  const radius = 108;
  const rings = 5;
  const angleStep = (Math.PI * 2) / dimensions.length;

  const points = dimensions.map((dimension, index) => {
    const angle = -Math.PI / 2 + angleStep * index;
    const scaledRadius = (dimension.score / 100) * radius;
    return {
      x: center + Math.cos(angle) * scaledRadius,
      y: center + Math.sin(angle) * scaledRadius,
      color: DIMENSION_COLORS[index % DIMENSION_COLORS.length],
      label: dimension.label,
      score: dimension.score,
      angle,
    };
  });

  const polygonPoints = points.map((point) => `${point.x},${point.y}`).join(" ");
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

    return `<polygon points="${ringPoints}" fill="none" stroke="rgba(17,24,39,0.08)" stroke-width="${
      index === rings - 1 ? 1.4 : 1
    }" />`;
  }).join("");

  const axisMarkup = dimensions
    .map((_dimension, index) => {
      const angle = -Math.PI / 2 + angleStep * index;
      const x = center + Math.cos(angle) * radius;
      const y = center + Math.sin(angle) * radius;
      return `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" stroke="rgba(17,24,39,0.06)" stroke-width="1" />`;
    })
    .join("");

  const pointMarkup = points
    .map(
      (point) => `
        <g>
          <circle cx="${point.x}" cy="${point.y}" r="11" fill="${point.color}" opacity="0.12" />
          <circle cx="${point.x}" cy="${point.y}" r="5.5" fill="#ffffff" stroke="${point.color}" stroke-width="3" />
        </g>
      `
    )
    .join("");

  reportElements.radarChart.innerHTML = `
    <defs>
      <linearGradient id="radar-fill" x1="40" y1="30" x2="320" y2="320" gradientUnits="userSpaceOnUse">
        <stop stop-color="#3A36FF" stop-opacity="0.18" />
        <stop offset="1" stop-color="#B43BF2" stop-opacity="0.08" />
      </linearGradient>
      <linearGradient id="radar-stroke" x1="50" y1="40" x2="310" y2="310" gradientUnits="userSpaceOnUse">
        <stop stop-color="#3A36FF" />
        <stop offset="1" stop-color="#B43BF2" />
      </linearGradient>
      <filter id="radar-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="16" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <circle cx="${center}" cy="${center}" r="${radius + 18}" fill="rgba(58,54,255,0.02)" />
    ${ringMarkup}
    ${axisMarkup}
    <polygon points="${polygonPoints}" fill="url(#radar-fill)" stroke="url(#radar-stroke)" stroke-width="3.2" stroke-linejoin="round" filter="url(#radar-glow)" />
    <circle cx="${center}" cy="${center}" r="18" fill="rgba(58,54,255,0.06)" stroke="rgba(58,54,255,0.1)" />
    ${pointMarkup}
  `;
}

function renderLegend(dimensions) {
  reportElements.dimensionLegend.innerHTML = dimensions
    .map(
      (dimension, index) => `
        <div class="dimension-chip">
          <div class="dimension-chip__meta">
            <span class="dimension-dot" style="background:${DIMENSION_COLORS[index % DIMENSION_COLORS.length]}"></span>
            <span class="dimension-chip__label">${escapeHtml(dimension.label)}</span>
          </div>
          <strong class="dimension-score">${dimension.score}</strong>
        </div>
      `
    )
    .join("");
}

function renderList(container, items, variant) {
  container.innerHTML = items
    .map(
      (item, index) => `
        <article class="stack-item">
          <div class="stack-badge ${variant === "suggestion" ? "stack-badge--suggestion" : ""}">
            ${variant === "suggestion" ? index + 1 : "✓"}
          </div>
          <div>
            <h3>${escapeHtml(item.title)}</h3>
            <p>${escapeHtml(item.body)}</p>
          </div>
        </article>
      `
    )
    .join("");
}

function renderReport(report) {
  const salaryScale = getSalaryScale(report);
  const marketPositionTitle = report.marketPositionTitle || getMarketPositionTitle(report.overallScore);
  const marketPercentile = report.marketPercentile || getMarketPercentile(report.overallScore);

  reportElements.reportLoadingState.classList.add("hidden");
  reportElements.reportView.classList.remove("hidden");

  reportElements.gradeValue.textContent = report.grade;
  reportElements.roleLabel.textContent = report.roleLabel;
  reportElements.marketPositionTitle.textContent = marketPositionTitle;
  reportElements.scoreLine.textContent = `ពិន្ទុសរុប ${report.overallScore} / 100 · លើស ${marketPercentile}% នៃអ្នកស្វែងរកការងារ`;
  reportElements.salaryValue.textContent = formatUsd(salaryScale.midpoint);
  reportElements.salaryMeta.textContent = `ដុល្លារ / ខែ · ប្រហែល ${formatUsd(
    report.salaryMinUsdMonthly
  )} - ${formatUsd(report.salaryMaxUsdMonthly)}`;
  reportElements.salaryFill.style.width = `${salaryScale.fillPercent}%`;
  reportElements.salaryMarker.style.left = `${salaryScale.markerPercent}%`;
  reportElements.salaryFloor.textContent = formatUsd(salaryScale.floor);
  reportElements.salaryCeiling.textContent = `${formatUsd(salaryScale.ceiling)}+`;
  reportElements.summaryText.textContent = report.summary;
  reportElements.disclaimerText.textContent = report.disclaimer;

  if (report.warningMessage) {
    reportElements.warningText.textContent = report.warningMessage;
    reportElements.warningBanner.classList.remove("hidden");
  } else {
    reportElements.warningBanner.classList.add("hidden");
  }

  renderRadarChart(report.dimensions);
  renderLegend(report.dimensions);
  renderList(reportElements.strengthList, report.strengths, "strength");
  renderList(reportElements.suggestionList, report.suggestions, "suggestion");
}

async function loadReport() {
  const response = await fetch(`/submissions/${reportState.submissionId}/report`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "លទ្ធផលមិនទាន់អាចបើកបានទេ");
  }

  renderReport(data);
}

async function ensureSharePoster() {
  if (reportState.share) {
    return reportState.share;
  }

  const share = await window.CVApp.postJson(`/submissions/${reportState.submissionId}/share-poster`, {
    baseUrl: window.location.origin,
  });
  reportState.share = share;
  return share;
}

async function renderSharePoster() {
  reportElements.shareStatus.textContent = "កំពុងបង្កើតរូបភាពសម្រាប់ចែករំលែក...";
  const share = await ensureSharePoster();
  reportElements.shareResult.classList.remove("hidden");
  reportElements.posterPreview.src = share.posterUrl;
  reportElements.shareLinkAnchor.href = share.shareUrl;
  reportElements.shareStatus.textContent = "រូបភាពសម្រាប់ចែករំលែករួចរាល់ហើយ។";
}

async function copyShareLink() {
  const share = await ensureSharePoster();
  await navigator.clipboard.writeText(share.shareUrl);
  await window.CVApp.postJson("/share-events", {
    submissionId: reportState.submissionId,
    shareToken: share.shareToken,
    telegramUserId: window.CVApp.resolveTelegramUserId(),
  });
  reportElements.shareStatus.textContent = "បានចម្លងតំណចែករំលែករួចហើយ។";
}

function initReportPage() {
  if (!reportState.submissionId) {
    reportElements.reportLoadingState.innerHTML = `
      <div class="hero-kicker">លទ្ធផលមិនអាចប្រើបាន</div>
      <h1 class="state-title">មិនមានលទ្ធផលសម្រាប់បើកមើលទេ</h1>
      <a class="secondary-button" href="/">ត្រឡប់ទៅទំព័រដើម</a>
    `;
    return;
  }

  loadReport().catch((error) => {
    reportElements.reportLoadingState.innerHTML = `
      <div class="hero-kicker">លទ្ធផលមិនអាចប្រើបាន</div>
      <h1 class="state-title">${escapeHtml(error.message)}</h1>
      <a class="secondary-button" href="/">អាប់ឡូដម្តងទៀត</a>
    `;
  });

  reportElements.shareButton.addEventListener("click", () => {
    renderSharePoster().catch((error) => {
      reportElements.shareStatus.textContent = error.message || "បង្កើតរូបភាពមិនបានទេ។";
    });
  });

  reportElements.copyLinkButton.addEventListener("click", () => {
    copyShareLink().catch((error) => {
      reportElements.shareStatus.textContent = error.message || "ចម្លងតំណមិនបានទេ។";
    });
  });
}

document.addEventListener("DOMContentLoaded", initReportPage);
