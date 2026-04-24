const fs = require("fs");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const WordExtractor = require("word-extractor");
const Tesseract = require("tesseract.js");

function normalizeText(input) {
  return (input || "")
    .replace(/\u0000/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractTextFromPdf(filePath) {
  const buffer = fs.readFileSync(filePath);
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return normalizeText(result.text || "");
  } finally {
    await parser.destroy();
  }
}

async function extractTextFromWord(filePath, fileName) {
  const extension = path.extname(fileName || filePath).toLowerCase();

  if (extension === ".docx") {
    const result = await mammoth.extractRawText({ path: filePath });
    return normalizeText(result.value || "");
  }

  if (extension === ".doc") {
    const extractor = new WordExtractor();
    const document = await extractor.extract(filePath);
    return normalizeText(document.getBody());
  }

  return "";
}

async function extractTextFromImage(filePath, options = {}) {
  if (options.disableOcr) {
    return "";
  }

  try {
    const result = await Tesseract.recognize(filePath, "khm+eng", {
      logger: () => {},
    });
    return normalizeText(result.data.text || "");
  } catch (error) {
    const fallback = await Tesseract.recognize(filePath, "eng", {
      logger: () => {},
    });
    return normalizeText(fallback.data.text || "");
  }
}

async function extractSubmissionText(submission, options = {}) {
  const diagnostics = [];
  let text = "";
  let source = submission.inputType;

  try {
    if (submission.inputType === "plain_text") {
      text = normalizeText(submission.rawText || "");
      source = "plain_text";
    } else if (submission.inputType === "pdf") {
      text = await extractTextFromPdf(submission.filePath);
      source = "pdf_text";
      if (!text) {
        diagnostics.push("PDF text extraction returned empty content.");
      }
    } else if (submission.inputType === "word") {
      text = await extractTextFromWord(submission.filePath, submission.fileName);
      source = "word_text";
      if (!text) {
        diagnostics.push("Word extraction returned empty content.");
      }
    } else if (submission.inputType === "image") {
      text = await extractTextFromImage(submission.filePath, options);
      source = options.disableOcr ? "image_ocr_disabled" : "image_ocr";
      if (!text) {
        diagnostics.push("Image OCR returned empty content.");
      }
    }
  } catch (error) {
    diagnostics.push(error.message);
  }

  return {
    source,
    text: normalizeText(text),
    diagnostics,
  };
}

module.exports = {
  extractSubmissionText,
  normalizeText,
};
