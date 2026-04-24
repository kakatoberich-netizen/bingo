const loadingElements = {
  loadingMessage: document.getElementById("loadingMessage"),
  retryLink: document.getElementById("retryLink"),
  progressRing: document.getElementById("progressRing"),
  progressValue: document.getElementById("progressValue"),
  steps: Array.from(document.querySelectorAll("[data-step]")),
};

const loadingState = {
  progressTimer: null,
  progressValue: 18,
};

function getSubmissionIdFromQuery() {
  return new URLSearchParams(window.location.search).get("submissionId") || "";
}

function setProgress(nextValue) {
  loadingState.progressValue = Math.max(18, Math.min(96, nextValue));
  loadingElements.progressRing.style.setProperty("--progress", String(loadingState.progressValue));
  loadingElements.progressValue.textContent = `${loadingState.progressValue}%`;
}

function renderSteps() {
  loadingElements.steps.forEach((element, index) => {
    element.classList.remove("is-active", "is-done");

    if (loadingState.progressValue >= 84) {
      if (index <= 1) {
        element.classList.add("is-done");
      } else {
        element.classList.add("is-active");
      }
      return;
    }

    if (loadingState.progressValue >= 58) {
      if (index === 0) {
        element.classList.add("is-done");
      } else if (index === 1) {
        element.classList.add("is-active");
      }
      return;
    }

    if (index === 0) {
      element.classList.add("is-active");
    }
  });
}

function startProgressAnimation() {
  renderSteps();
  loadingState.progressTimer = window.setInterval(() => {
    const delta = loadingState.progressValue < 58 ? 7 : loadingState.progressValue < 84 ? 4 : 2;
    setProgress(loadingState.progressValue + delta);
    renderSteps();
  }, 900);
}

function stopProgressAnimation() {
  if (loadingState.progressTimer) {
    window.clearInterval(loadingState.progressTimer);
    loadingState.progressTimer = null;
  }
}

async function pollSubmission(submissionId) {
  const response = await fetch(`/submissions/${submissionId}/status`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "រកមិនឃើញលទ្ធផលនេះទេ");
  }

  if (data.status === "completed") {
    stopProgressAnimation();
    setProgress(100);
    loadingElements.steps.forEach((element) => {
      element.classList.remove("is-active");
      element.classList.add("is-done");
    });
    loadingElements.loadingMessage.textContent = "វិភាគរួចហើយ កំពុងនាំអ្នកទៅទំព័រលទ្ធផល។";
    window.setTimeout(() => {
      window.location.replace(`/report/${encodeURIComponent(submissionId)}`);
    }, 260);
    return;
  }

  if (data.status === "failed") {
    throw new Error("CV នេះមិនអាចអានបាននៅពេលនេះ សូមសាកល្បងមួយផ្សេងទៀត។");
  }

  window.setTimeout(() => {
    pollSubmission(submissionId).catch(showLoadingError);
  }, 1200);
}

function showLoadingError(error) {
  stopProgressAnimation();
  loadingElements.loadingMessage.textContent = error.message || "មិនអាចបង្កើតលទ្ធផលបាននៅពេលនេះ។";
  loadingElements.retryLink.classList.remove("hidden");
}

function initLoadingPage() {
  const submissionId = getSubmissionIdFromQuery();
  if (!submissionId) {
    showLoadingError(new Error("មិនមានលទ្ធផលសម្រាប់បើកមើលទេ។"));
    return;
  }

  startProgressAnimation();
  pollSubmission(submissionId).catch(showLoadingError);
}

document.addEventListener("DOMContentLoaded", initLoadingPage);
