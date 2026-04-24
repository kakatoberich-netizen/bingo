const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function createDefaultDb() {
  return {
    submissions: [],
    events: [],
    shareLinks: [],
  };
}

function createStorage(options = {}) {
  const rootDir = options.storageDir || path.join(process.cwd(), "storage");
  const uploadsDir = path.join(rootDir, "uploads");
  const postersDir = path.join(rootDir, "posters");
  const tmpDir = path.join(rootDir, "tmp");
  const dbPath = path.join(rootDir, "db.json");

  ensureDir(rootDir);
  ensureDir(uploadsDir);
  ensureDir(postersDir);
  ensureDir(tmpDir);

  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(createDefaultDb(), null, 2));
  }

  function readDb() {
    return JSON.parse(fs.readFileSync(dbPath, "utf8"));
  }

  function writeDb(data) {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
  }

  function createSubmission(payload) {
    const db = readDb();
    const now = new Date().toISOString();
    const submission = {
      id: randomUUID(),
      status: "processing",
      createdAt: now,
      updatedAt: now,
      ...payload,
      parseSummary: null,
      extractedText: "",
      report: null,
      share: null,
    };
    db.submissions.unshift(submission);
    writeDb(db);
    return submission;
  }

  function updateSubmission(id, patch) {
    const db = readDb();
    const index = db.submissions.findIndex((item) => item.id === id);

    if (index === -1) {
      return null;
    }

    db.submissions[index] = {
      ...db.submissions[index],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    writeDb(db);
    return db.submissions[index];
  }

  function getSubmission(id) {
    const db = readDb();
    return db.submissions.find((item) => item.id === id) || null;
  }

  function addEvent(payload) {
    const db = readDb();
    const event = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      ...payload,
    };
    db.events.push(event);
    writeDb(db);
    return event;
  }

  function createShareLink(payload) {
    const db = readDb();
    const token = payload.token || randomUUID().replace(/-/g, "").slice(0, 16);
    const record = {
      token,
      createdAt: new Date().toISOString(),
      ...payload,
    };
    db.shareLinks.push(record);
    writeDb(db);
    return record;
  }

  function updateShareLink(token, patch) {
    const db = readDb();
    const index = db.shareLinks.findIndex((item) => item.token === token);
    if (index === -1) {
      return null;
    }

    db.shareLinks[index] = {
      ...db.shareLinks[index],
      ...patch,
    };
    writeDb(db);
    return db.shareLinks[index];
  }

  function getShareLink(token) {
    const db = readDb();
    return db.shareLinks.find((item) => item.token === token) || null;
  }

  function listSubmissions() {
    const db = readDb();
    return db.submissions.map((submission) => {
      const events = db.events.filter((event) => event.submissionId === submission.id);
      const share = submission.share
        ? db.shareLinks.find((item) => item.token === submission.share.shareToken) || submission.share
        : null;
      const referralEvents = share
        ? db.events.filter((event) => event.refToken === share.token || event.shareToken === share.token)
        : [];

      return {
        ...submission,
        events,
        share,
        referralMetrics: {
          referredOpen: referralEvents.filter((event) => event.type === "referred_open").length,
          referredUpload: referralEvents.filter((event) => event.type === "referred_upload").length,
          referredReport: referralEvents.filter((event) => event.type === "referred_report").length,
        },
      };
    });
  }

  function reset() {
    writeDb(createDefaultDb());
    for (const dir of [uploadsDir, postersDir, tmpDir]) {
      if (!fs.existsSync(dir)) {
        continue;
      }

      for (const entry of fs.readdirSync(dir)) {
        fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
      }
    }
  }

  return {
    dbPath,
    getSubmission,
    addEvent,
    createShareLink,
    createSubmission,
    getShareLink,
    listSubmissions,
    postersDir,
    reset,
    rootDir,
    tmpDir,
    updateShareLink,
    updateSubmission,
    uploadsDir,
  };
}

module.exports = { createStorage };
