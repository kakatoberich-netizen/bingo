const summaryGrid = document.getElementById("summaryGrid");
const adminList = document.getElementById("adminList");
const refreshButton = document.getElementById("refreshButton");

function formatDate(value) {
  return new Date(value).toLocaleString("en-GB", {
    hour12: false,
  });
}

function renderSummary(submissions) {
  const total = submissions.length;
  const completed = submissions.filter((item) => item.status === "completed").length;
  const lowConfidence = submissions.filter((item) => item.report?.confidenceLevel === "low").length;
  const shared = submissions.filter((item) => item.share?.shareToken).length;
  const referredReports = submissions.reduce((sum, item) => sum + (item.referralMetrics?.referredReport || 0), 0);

  summaryGrid.innerHTML = [
    { label: "Total Submissions", value: total },
    { label: "Reports Ready", value: completed },
    { label: "Low Confidence", value: lowConfidence },
    { label: "Posters Generated", value: shared },
    { label: "Referral Reports", value: referredReports },
  ]
    .map(
      (item) => `
        <article class="card summary-card">
          <div class="eyebrow">${item.label}</div>
          <div class="summary-value">${item.value}</div>
        </article>
      `
    )
    .join("");
}

function renderSubmissionCard(item) {
  const parseSummary = item.parseSummary || {};
  const eventMarkup = (item.events || [])
    .slice()
    .reverse()
    .map(
      (eventItem) => `
        <li>
          <strong>${eventItem.type}</strong>
          <span>${formatDate(eventItem.timestamp)}</span>
        </li>
      `
    )
    .join("");

  return `
    <article class="card admin-card">
      <div class="admin-card-top">
        <div>
          <div class="eyebrow">${item.telegramUserId}</div>
          <h2>${item.report?.roleLabel || "Pending Analysis"}</h2>
          <p class="meta-line">Created: ${formatDate(item.createdAt)} · Input: ${item.inputType}</p>
        </div>
        <div class="admin-badges">
          <span class="badge">${item.status}</span>
          ${
            item.report?.confidenceLevel === "low"
              ? '<span class="badge badge-warning">LOW CONFIDENCE</span>'
              : ""
          }
        </div>
      </div>

      <div class="admin-columns">
        <div class="admin-column">
          <h3>Submission & Parse Summary</h3>
          <p><strong>File:</strong> ${
            item.fileUrl ? `<a href="${item.fileUrl}" target="_blank" rel="noreferrer">${item.fileName}</a>` : "Text input"
          }</p>
          <p><strong>Role:</strong> ${parseSummary.roleLabel || item.report?.roleLabel || "Unknown"}</p>
          <p><strong>Years:</strong> ${parseSummary.yearsExperience || 0}</p>
          <p><strong>Languages:</strong> ${(parseSummary.languages || []).join(", ") || "Unknown"}</p>
          <p><strong>Missing fields:</strong> ${(parseSummary.missingFields || []).join(", ") || "None"}</p>
          <p><strong>Confidence:</strong> ${parseSummary.confidenceLevel || "n/a"} (${parseSummary.confidenceScore || 0})</p>
          <p><strong>Matched keywords:</strong> ${(parseSummary.matchedKeywords || []).join(", ") || "None"}</p>
        </div>

        <div class="admin-column">
          <h3>Report & Growth</h3>
          <p><strong>Grade:</strong> ${item.report?.grade || "-"}</p>
          <p><strong>Score:</strong> ${item.report?.overallScore || "-"}</p>
          <p><strong>Salary:</strong> ${
            item.report ? `$${item.report.salaryMinUsdMonthly} - $${item.report.salaryMaxUsdMonthly}` : "-"
          }</p>
          <p><strong>Warning:</strong> ${item.report?.warningMessage || "None"}</p>
          <p><strong>Ref Open / Upload / Report:</strong> ${item.referralMetrics.referredOpen} / ${item.referralMetrics.referredUpload} / ${item.referralMetrics.referredReport}</p>
          <p><strong>Share Link:</strong> ${
            item.share?.shareUrl
              ? `<a href="${item.share.shareUrl}" target="_blank" rel="noreferrer">${item.share.shareToken}</a>`
              : "Not generated"
          }</p>
        </div>
      </div>

      <details class="admin-details">
        <summary>View raw CV content and events</summary>
        <pre>${(item.extractedText || item.rawText || "").slice(0, 4000)}</pre>
        <ul class="event-list">${eventMarkup}</ul>
      </details>
    </article>
  `;
}

async function loadSubmissions() {
  const response = await fetch("/admin/submissions");
  const data = await response.json();
  const submissions = data.submissions || [];

  renderSummary(submissions);
  adminList.innerHTML = submissions.length
    ? submissions.map(renderSubmissionCard).join("")
    : '<div class="card empty-card">No submissions yet.</div>';
}

refreshButton.addEventListener("click", () => {
  loadSubmissions().catch(console.error);
});

loadSubmissions().catch(console.error);
