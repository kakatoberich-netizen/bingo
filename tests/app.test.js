const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");

const PDFDocument = require("pdfkit");
const { Document, Packer, Paragraph } = require("docx");
const { PNG } = require("pngjs");
const request = require("supertest");

const { createApp } = require("../server");

const tempDirs = [];

function createHarness() {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "cv-salary-mvp-"));
  tempDirs.push(storageDir);
  return request(createApp({ storageDir, disableOcr: true }));
}

async function createPdfBuffer(text) {
  return new Promise((resolve) => {
    const document = new PDFDocument({ margin: 32 });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.fontSize(12).text(text);
    document.end();
  });
}

async function createDocxBuffer(text) {
  const document = new Document({
    sections: [
      {
        children: [new Paragraph(text)],
      },
    ],
  });
  return Packer.toBuffer(document);
}

function createPngBuffer() {
  const png = new PNG({ width: 20, height: 20 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  return PNG.sync.write(png);
}

async function waitForCompletedReport(client, submissionId) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const status = await client.get(`/submissions/${submissionId}/status`);
    assert.equal(status.status, 200);

    if (status.body.status === "completed") {
      const reportResponse = await client.get(`/submissions/${submissionId}/report`);
      assert.equal(reportResponse.status, 200);
      return reportResponse.body;
    }

    if (status.body.status === "failed") {
      throw new Error("Submission failed during test.");
    }

    await new Promise((resolve) => setTimeout(resolve, 40));
  }

  throw new Error("Timed out waiting for report.");
}

test("plain text input returns a full report", async () => {
  const client = createHarness();
  const rawText = `
    Sales executive with 4 years of experience in Cambodia market.
    Managed 120 clients and increased monthly revenue by 35%.
    Khmer and English communication. 2020-2024 Account Executive.
  `;

  const response = await client.post("/submissions").send({
    telegramUserId: "tg-plain-text",
    sourceTag: "employee_share",
    locale: "km",
    inputType: "plain_text",
    rawText,
  });

  assert.equal(response.status, 202);
  const report = await waitForCompletedReport(client, response.body.submissionId);

  assert.equal(typeof report.overallScore, "number");
  assert.equal(report.dimensions.length, 5);
  assert.equal(report.warningCode, undefined);
});

test("pdf upload is accepted and produces a report", async () => {
  const client = createHarness();
  const pdfBuffer = await createPdfBuffer(`
    HR specialist with 5 years experience.
    Recruited 40 hires in 2024 and reduced hiring time by 25%.
    Khmer English Chinese. 2019-2024 Human Resources.
  `);

  const response = await client
    .post("/submissions")
    .field("telegramUserId", "tg-pdf")
    .field("sourceTag", "employee_share")
    .field("locale", "km")
    .field("inputType", "pdf")
    .attach("file", pdfBuffer, "sample.pdf");

  assert.equal(response.status, 202);
  const report = await waitForCompletedReport(client, response.body.submissionId);

  assert.equal(report.grade.length, 1);
  assert.equal(report.confidenceLevel === "medium" || report.confidenceLevel === "high", true);
});

test("file uploads can infer input type without exposing a selector", async () => {
  const client = createHarness();
  const pdfBuffer = await createPdfBuffer(`
    Sales coordinator with 3 years experience.
    Increased client retention by 18% and closed 56 accounts.
    2021-2024 sales and account management.
  `);

  const response = await client
    .post("/submissions")
    .field("telegramUserId", "tg-auto-type")
    .attach("file", pdfBuffer, "auto-detect.pdf");

  assert.equal(response.status, 202);
  const report = await waitForCompletedReport(client, response.body.submissionId);

  assert.ok(report.salaryMinUsdMonthly > 0);
});

test("word upload is accepted and produces a report", async () => {
  const client = createHarness();
  const docxBuffer = await createDocxBuffer(`
    Marketing executive with 3 years of experience.
    Grew social media engagement by 48% and launched 12 campaigns.
    2021-2024 digital marketing and content work.
  `);

  const response = await client
    .post("/submissions")
    .field("telegramUserId", "tg-word")
    .field("sourceTag", "employee_share")
    .field("locale", "km")
    .field("inputType", "word")
    .attach("file", docxBuffer, "sample.docx");

  assert.equal(response.status, 202);
  const report = await waitForCompletedReport(client, response.body.submissionId);

  assert.equal(report.dimensions.some((item) => item.key === "quantifiedImpact"), true);
});

test("image upload still returns a report with low confidence warning when OCR yields little content", async () => {
  const client = createHarness();
  const imageBuffer = createPngBuffer();

  const response = await client
    .post("/submissions")
    .field("telegramUserId", "tg-image")
    .field("sourceTag", "employee_share")
    .field("locale", "km")
    .field("inputType", "image")
    .attach("file", imageBuffer, "sample.png");

  assert.equal(response.status, 202);
  const report = await waitForCompletedReport(client, response.body.submissionId);

  assert.equal(report.confidenceLevel, "low");
  assert.equal(report.warningCode, "LOW_INFO_WARNING");
});

test("share poster and referral metrics appear in admin data", async () => {
  const client = createHarness();
  const submissionResponse = await client.post("/submissions").send({
    telegramUserId: "owner-user",
    sourceTag: "employee_share",
    locale: "km",
    inputType: "plain_text",
    rawText: `
      Operations coordinator with 4 years experience.
      Managed 18 vendors and improved delivery SLA by 22%.
      Khmer English. 2020-2024 operations and logistics.
    `,
  });

  const ownerReport = await waitForCompletedReport(client, submissionResponse.body.submissionId);
  assert.ok(ownerReport.overallScore > 0);

  const shareResponse = await client
    .post(`/submissions/${submissionResponse.body.submissionId}/share-poster`)
    .send({ baseUrl: "http://localhost:3000" });

  assert.equal(shareResponse.status, 200);
  assert.ok(shareResponse.body.shareToken);

  await client.post("/events").send({
    type: "open",
    telegramUserId: "friend-open",
    refToken: shareResponse.body.shareToken,
    sourceTag: "employee_share",
  });

  const referredSubmission = await client.post("/submissions").send({
    telegramUserId: "friend-user",
    sourceTag: "employee_share",
    locale: "km",
    inputType: "plain_text",
    refToken: shareResponse.body.shareToken,
    rawText: `
      Admin assistant with 2 years experience.
      Scheduled meetings and supported 6 departments. 2022-2024 office administration.
    `,
  });

  await waitForCompletedReport(client, referredSubmission.body.submissionId);
  await client.post("/share-events").send({
    submissionId: submissionResponse.body.submissionId,
    shareToken: shareResponse.body.shareToken,
    telegramUserId: "owner-user",
  });

  const adminResponse = await client.get("/admin/submissions");
  assert.equal(adminResponse.status, 200);

  const owner = adminResponse.body.submissions.find((item) => item.id === submissionResponse.body.submissionId);
  assert.ok(owner);
  assert.equal(owner.referralMetrics.referredOpen, 1);
  assert.equal(owner.referralMetrics.referredUpload, 1);
  assert.equal(owner.referralMetrics.referredReport, 1);
});

test.after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
