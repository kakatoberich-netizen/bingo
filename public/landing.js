const landingElements = {
  uploadTrigger: document.getElementById("uploadTrigger"),
  filePicker: document.getElementById("filePicker"),
  statusMessage: document.getElementById("statusMessage"),
};

const landingState = {
  refToken: new URLSearchParams(window.location.search).get("ref") || "",
};

function setLandingBusy(isBusy) {
  landingElements.uploadTrigger.disabled = isBusy;
  landingElements.uploadTrigger.innerHTML = isBusy
    ? '<span>កំពុងអាប់ឡូដ</span><span class="button-arrow">...</span>'
    : '<span>អាប់ឡូដ CV របស់ខ្ញុំ</span><span class="button-arrow">→</span>';
}

async function handleSelectedFile() {
  const selectedFile = landingElements.filePicker.files[0];
  if (!selectedFile) {
    return;
  }

  setLandingBusy(true);
  landingElements.statusMessage.textContent = "បានទទួលហើយ កំពុងមើល CV នេះឱ្យអ្នក...";

  const formData = new FormData();
  formData.set("telegramUserId", window.CVApp.resolveTelegramUserId());
  formData.set("sourceTag", "employee_share");
  formData.set("locale", "km");
  formData.set("refToken", landingState.refToken);
  formData.set("file", selectedFile);

  try {
    const response = await fetch("/submissions", {
      method: "POST",
      body: formData,
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "អាប់ឡូដមិនជោគជ័យ");
    }

    window.location.href = `/loading?submissionId=${encodeURIComponent(data.submissionId)}`;
  } catch (error) {
    setLandingBusy(false);
    landingElements.statusMessage.textContent = error.message || "ឯកសារនេះមិនអាចបើកបានឥឡូវនេះ សូមសាកល្បងឯកសារផ្សេង។";
  }
}

function initLanding() {
  window.CVApp.resolveTelegramUserId();
  window.CVApp.trackOpen(landingState.refToken);

  landingElements.uploadTrigger.addEventListener("click", () => {
    landingElements.filePicker.click();
  });

  landingElements.filePicker.addEventListener("change", () => {
    handleSelectedFile().catch((error) => {
      console.error(error);
      setLandingBusy(false);
      landingElements.statusMessage.textContent = "អាប់ឡូដមិនជោគជ័យ សូមសាកល្បងម្តងទៀត។";
    });
  });
}

document.addEventListener("DOMContentLoaded", initLanding);
