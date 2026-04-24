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

function resolveTelegramUserId() {
  const telegram = window.Telegram?.WebApp;
  if (telegram) {
    telegram.ready();
    telegram.expand();
    const telegramUserId = telegram.initDataUnsafe?.user?.id;
    if (telegramUserId) {
      const resolved = String(telegramUserId);
      setStoredTelegramUserId(resolved);
      return resolved;
    }
  }

  const stored = getStoredTelegramUserId();
  if (stored) {
    return stored;
  }

  const previewId = "preview-user";
  setStoredTelegramUserId(previewId);
  return previewId;
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

async function trackOpen(refToken) {
  try {
    await postJson("/events", {
      type: "open",
      telegramUserId: resolveTelegramUserId(),
      sessionId: getSessionId(),
      refToken: refToken || undefined,
      sourceTag: "employee_share",
    });
  } catch (error) {
    console.warn("Failed to track open", error);
  }
}

window.CVApp = {
  getSessionId,
  postJson,
  resolveTelegramUserId,
  trackOpen,
};
