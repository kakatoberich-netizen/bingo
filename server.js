const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const { createAssessment } = require("./lib/assessment");
const { extractSubmissionText } = require("./lib/parser");
const { createPosterFile } = require("./lib/poster");
const { createStorage } = require("./lib/storage");

function sanitizeBaseUrl(value) {
  return String(value || "http://localhost:3000").replace(/\/+$/, "");
}

function buildPublicFileUrl(relativeDir, fileName) {
  return `/${relativeDir}/${encodeURIComponent(fileName)}`;
}

function containsChineseText(value) {
  return /[\u4E00-\u9FFF]/.test(String(value || ""));
}

function reportNeedsRefresh(submission) {
  if (submission.status !== "completed" || !submission.report) {
    return false;
  }

  const report = submission.report;
  if (!report.salaryMidUsdMonthly || !report.marketPositionTitle || !report.marketPercentile) {
    return true;
  }

  const textFields = [
    report.roleLabel,
    report.summary,
    report.disclaimer,
    report.warningMessage,
    ...(report.dimensions || []).map((item) => item.label),
    ...(report.strengths || []).flatMap((item) => [item.title, item.body]),
    ...(report.suggestions || []).flatMap((item) => [item.title, item.body]),
  ];

  return textFields.some(containsChineseText);
}

function ensureLocalizedSubmission(storage, submission) {
  if (!reportNeedsRefresh(submission)) {
    return submission;
  }

  const text = submission.extractedText || submission.rawText || "";
  if (!text.trim()) {
    return submission;
  }

  const assessment = createAssessment(text, {
    source: submission.parseSummary?.extractionSource || submission.inputType || "plain_text",
    diagnostics: submission.parseSummary?.extractionDiagnostics || [],
  });

  const updatedSubmission = storage.updateSubmission(submission.id, {
    locale: "km",
    parseSummary: assessment.parseSummary,
    report: {
      ...assessment.report,
      sharePosterReady: Boolean(submission.report?.sharePosterReady || submission.share?.shareToken),
    },
  });

  return updatedSubmission ? { ...submission, ...updatedSubmission } : submission;
}

function detectInputType(file, rawText, explicitInputType) {
  const allowedInputTypes = new Set(["pdf", "image", "word", "plain_text"]);
  if (explicitInputType) {
    return allowedInputTypes.has(explicitInputType) ? explicitInputType : null;
  }

  if (rawText) {
    return "plain_text";
  }

  if (!file) {
    return null;
  }

  const extension = path.extname(file.originalname || "").toLowerCase();
  const mimeType = String(file.mimetype || "").toLowerCase();

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (extension === ".pdf" || mimeType === "application/pdf") {
    return "pdf";
  }

  if (
    extension === ".doc" ||
    extension === ".docx" ||
    mimeType.includes("msword") ||
    mimeType.includes("officedocument")
  ) {
    return "word";
  }

  return null;
}

function createApp(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const publicDir = path.join(rootDir, "public");
  const storage = createStorage({
    storageDir: options.storageDir || path.join(rootDir, "storage"),
  });

  const upload = multer({
    dest: storage.tmpDir,
    limits: {
      fileSize: 10 * 1024 * 1024,
    },
  });

  const app = express();
  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use("/posters", express.static(storage.postersDir));
  app.use("/uploads", express.static(storage.uploadsDir));
  app.use(express.static(publicDir));

  async function processSubmission(submissionId) {
    const submission = storage.getSubmission(submissionId);
    if (!submission) {
      return;
    }

    const extraction = await extractSubmissionText(submission, {
      disableOcr: options.disableOcr,
    });
    const assessment = createAssessment(extraction.text, extraction);

    storage.updateSubmission(submissionId, {
      status: "completed",
      extractedText: extraction.text,
      parseSummary: assessment.parseSummary,
      report: assessment.report,
    });

    storage.addEvent({
      type: assessment.report.confidenceLevel === "low" ? "parse_low_confidence" : "parse_success",
      submissionId,
      telegramUserId: submission.telegramUserId,
      refToken: submission.refToken || undefined,
    });

    storage.addEvent({
      type: "report_generated",
      submissionId,
      telegramUserId: submission.telegramUserId,
      refToken: submission.refToken || undefined,
    });

    if (submission.refToken) {
      storage.addEvent({
        type: "referred_report",
        submissionId,
        telegramUserId: submission.telegramUserId,
        refToken: submission.refToken,
      });
    }
  }

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/events", (req, res) => {
    const { type, telegramUserId, sessionId, refToken, sourceTag } = req.body || {};
    if (!type) {
      res.status(400).json({ error: "type is required" });
      return;
    }

    storage.addEvent({
      type,
      telegramUserId,
      sessionId,
      refToken,
      sourceTag,
    });

    if (type === "open" && refToken) {
      storage.addEvent({
        type: "referred_open",
        telegramUserId,
        sessionId,
        refToken,
        sourceTag,
      });
    }

    res.json({ ok: true });
  });

  app.post("/submissions", upload.single("file"), (req, res) => {
    const inputType = detectInputType(req.file, req.body.rawText, req.body.inputType);

    if (!inputType) {
      res.status(400).json({ error: "ប្រភេទឯកសារនេះមិនទាន់គាំទ្រទេ" });
      return;
    }

    if (inputType === "plain_text" && !req.body.rawText) {
      res.status(400).json({ error: "ត្រូវបញ្ចូលខ្លឹមសារអត្ថបទសិន" });
      return;
    }

    if (inputType !== "plain_text" && !req.file) {
      res.status(400).json({ error: "ត្រូវជ្រើសរើសឯកសារមួយសិន" });
      return;
    }

    let persistedFilePath = null;
    let uploadUrl = null;

    if (req.file) {
      const safeName = `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      persistedFilePath = path.join(storage.uploadsDir, safeName);
      fs.renameSync(req.file.path, persistedFilePath);
      uploadUrl = buildPublicFileUrl("uploads", safeName);
    }

    const refToken = req.body.refToken || undefined;
    const shareRef = refToken ? storage.getShareLink(refToken) : null;

    const submission = storage.createSubmission({
      telegramUserId: req.body.telegramUserId || "preview-user",
      referrerId: req.body.referrerId || undefined,
      sourceTag: req.body.sourceTag || "employee_share",
      locale: req.body.locale || "km",
      inputType,
      fileName: req.file ? req.file.originalname : null,
      filePath: persistedFilePath,
      fileUrl: uploadUrl,
      rawText: req.body.rawText || "",
      refToken,
      referredByTelegramUserId: shareRef ? shareRef.telegramUserId : undefined,
    });

    storage.addEvent({
      type: "upload_success",
      submissionId: submission.id,
      telegramUserId: submission.telegramUserId,
      refToken,
      sourceTag: submission.sourceTag,
    });

    if (refToken) {
      storage.addEvent({
        type: "referred_upload",
        submissionId: submission.id,
        telegramUserId: submission.telegramUserId,
        refToken,
        sourceTag: submission.sourceTag,
      });
    }

    setImmediate(() => {
      processSubmission(submission.id).catch((error) => {
        storage.updateSubmission(submission.id, {
          status: "failed",
          parseSummary: {
            error: error.message,
          },
        });
      });
    });

    res.status(202).json({
      submissionId: submission.id,
      status: submission.status,
    });
  });

  app.get("/submissions/:id/status", (req, res) => {
    const submission = storage.getSubmission(req.params.id);
    if (!submission) {
      res.status(404).json({ error: "រកមិនឃើញលទ្ធផលនេះទេ" });
      return;
    }

    res.json({
      submissionId: submission.id,
      status: submission.status,
    });
  });

  app.get("/submissions/:id/report", (req, res) => {
    const rawSubmission = storage.getSubmission(req.params.id);
    const submission = rawSubmission ? ensureLocalizedSubmission(storage, rawSubmission) : null;
    if (!submission) {
      res.status(404).json({ error: "រកមិនឃើញលទ្ធផលនេះទេ" });
      return;
    }

    if (submission.status !== "completed" || !submission.report) {
      res.status(409).json({ error: "របាយការណ៍មិនទាន់រួចរាល់ទេ" });
      return;
    }

    res.json({
      submissionId: submission.id,
      ...submission.report,
    });
  });

  app.post("/submissions/:id/share-poster", (req, res) => {
    const rawSubmission = storage.getSubmission(req.params.id);
    const submission = rawSubmission ? ensureLocalizedSubmission(storage, rawSubmission) : null;
    if (!submission) {
      res.status(404).json({ error: "រកមិនឃើញលទ្ធផលនេះទេ" });
      return;
    }

    if (submission.status !== "completed" || !submission.report) {
      res.status(409).json({ error: "របាយការណ៍មិនទាន់រួចរាល់ទេ" });
      return;
    }

    if (submission.share?.shareToken) {
      res.json({
        shareToken: submission.share.shareToken,
        posterUrl: submission.share.posterUrl,
        shareUrl: submission.share.shareUrl,
      });
      return;
    }

    const poster = createPosterFile(submission, storage.postersDir);
    const shareLink = storage.createShareLink({
      submissionId: submission.id,
      telegramUserId: submission.telegramUserId,
      sourceTag: submission.sourceTag,
    });

    const baseUrl = sanitizeBaseUrl(req.body.baseUrl || options.baseUrl || "http://localhost:3000");
    const posterUrl = `${baseUrl}${buildPublicFileUrl("posters", poster.fileName)}`;
    const shareUrl = `${baseUrl}/?ref=${shareLink.token}`;

    storage.updateShareLink(shareLink.token, {
      posterUrl,
      shareUrl,
      posterFileName: poster.fileName,
    });

    storage.updateSubmission(submission.id, {
      share: {
        shareToken: shareLink.token,
        posterUrl,
        shareUrl,
        posterFileName: poster.fileName,
      },
      report: {
        ...submission.report,
        sharePosterReady: true,
      },
    });

    storage.addEvent({
      type: "poster_generated",
      submissionId: submission.id,
      telegramUserId: submission.telegramUserId,
      shareToken: shareLink.token,
    });

    res.json({
      shareToken: shareLink.token,
      posterUrl,
      shareUrl,
    });
  });

  app.post("/share-events", (req, res) => {
    const { submissionId, shareToken, telegramUserId } = req.body || {};
    if (!submissionId || !shareToken) {
      res.status(400).json({ error: "submissionId and shareToken are required" });
      return;
    }

    storage.addEvent({
      type: "poster_shared",
      submissionId,
      shareToken,
      telegramUserId,
    });

    res.json({ ok: true });
  });

  app.get("/admin/submissions", (_req, res) => {
    res.json({
      submissions: storage.listSubmissions().map((submission) => ensureLocalizedSubmission(storage, submission)),
    });
  });

  app.get("/admin", (_req, res) => {
    res.sendFile(path.join(publicDir, "admin.html"));
  });

  app.get("/loading", (_req, res) => {
    res.sendFile(path.join(publicDir, "loading.html"));
  });

  app.get("/report/:id", (_req, res) => {
    res.sendFile(path.join(publicDir, "report.html"));
  });

  app.get("/", (_req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.locals.storage = storage;
  return app;
}

function startServer() {
  const port = Number.parseInt(process.env.PORT || "3000", 10);
  const app = createApp({
    baseUrl: process.env.BASE_URL,
    disableOcr: process.env.DISABLE_TESSERACT === "1",
  });
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
};
