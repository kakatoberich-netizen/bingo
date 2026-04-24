const fs = require("fs");
const path = require("path");

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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

function createPosterSvg(submission) {
  const report = submission.report;
  const salaryMid = report.salaryMidUsdMonthly || Math.round((report.salaryMinUsdMonthly + report.salaryMaxUsdMonthly) / 2);
  const marketPositionTitle = report.marketPositionTitle || getMarketPositionTitle(report.overallScore);
  const marketPercentile = report.marketPercentile || getMarketPercentile(report.overallScore);
  const highlight = report.strengths[0]?.title || "ចំណុចខ្លាំងរបស់អ្នក";
  const warningBadge =
    report.confidenceLevel === "low"
      ? `<rect x="58" y="628" rx="16" ry="16" width="370" height="44" fill="rgba(255,216,79,0.12)" stroke="rgba(255,216,79,0.16)"/>
         <text x="82" y="656" fill="#FFD84F" font-size="18" font-family="Arial, sans-serif" font-weight="700">CV នេះមានព័ត៌មានតិច លទ្ធផលអាចខុស</text>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="760" height="980" viewBox="0 0 760 980" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="heroBg" x1="0" y1="0" x2="760" y2="980" gradientUnits="userSpaceOnUse">
      <stop stop-color="#1A103C"/>
      <stop offset="1" stop-color="#081223"/>
    </linearGradient>
    <linearGradient id="heroGlow" x1="42" y1="18" x2="620" y2="340" gradientUnits="userSpaceOnUse">
      <stop stop-color="#B43BF2" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#3A36FF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="salaryGrad" x1="0" y1="0" x2="460" y2="0" gradientUnits="userSpaceOnUse">
      <stop stop-color="#9D62FF"/>
      <stop offset="1" stop-color="#FFD84F"/>
    </linearGradient>
  </defs>
  <rect width="760" height="980" rx="42" fill="#F4F4F8"/>
  <rect x="28" y="28" width="704" height="924" rx="40" fill="url(#heroBg)"/>
  <ellipse cx="146" cy="112" rx="210" ry="160" fill="url(#heroGlow)"/>

  <text x="58" y="78" fill="#FFD84F" font-size="22" font-family="Arial, sans-serif" font-weight="700">BingoJob Cambodia · ពិនិត្យតម្លៃ CV</text>

  <rect x="58" y="112" width="136" height="136" rx="30" fill="#FFD84F"/>
  <text x="126" y="198" fill="#111827" font-size="86" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${escapeXml(
    report.grade
  )}</text>

  <text x="224" y="150" fill="rgba(255,255,255,0.62)" font-size="28" font-family="Arial, sans-serif">ការវាយតម្លៃសរុប</text>
  <foreignObject x="224" y="168" width="430" height="78">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Arial, sans-serif; color: #FFFFFF; font-size: 44px; font-weight: 700; line-height: 1.2;">
      ${escapeXml(marketPositionTitle)}
    </div>
  </foreignObject>
  <text x="224" y="262" fill="#FFD84F" font-size="30" font-family="Arial, sans-serif" font-weight="700">ពិន្ទុសរុប ${
    report.overallScore
  } / 100 · លើស ${marketPercentile}% នៃអ្នកស្វែងរកការងារ</text>

  <rect x="58" y="334" width="644" height="332" rx="34" fill="rgba(7,10,22,0.58)" stroke="rgba(255,216,79,0.18)"/>
  <text x="86" y="390" fill="rgba(255,255,255,0.60)" font-size="24" font-family="Arial, sans-serif">ការប៉ាន់ស្មានប្រាក់ខែប្រចាំខែ · ទីផ្សារកម្ពុជា</text>
  <text x="86" y="516" fill="#FFD84F" font-size="122" font-family="Arial, sans-serif" font-weight="700">${escapeXml(
    formatUsd(salaryMid)
  )}</text>
  <text x="86" y="566" fill="rgba(255,255,255,0.66)" font-size="30" font-family="Arial, sans-serif">ដុល្លារ / ខែ · ប្រហែល ${escapeXml(
    formatUsd(report.salaryMinUsdMonthly)
  )} - ${escapeXml(formatUsd(report.salaryMaxUsdMonthly))}</text>
  <line x1="86" y1="598" x2="674" y2="598" stroke="rgba(255,255,255,0.08)"/>
  <text x="86" y="640" fill="rgba(255,255,255,0.34)" font-size="24" font-family="Arial, sans-serif">${escapeXml(
    formatUsd(Math.max(100, Math.floor(report.salaryMinUsdMonthly * 0.7 / 50) * 50))
  )}</text>
  <rect x="182" y="626" width="278" height="12" rx="6" fill="rgba(255,255,255,0.10)"/>
  <rect x="182" y="628" width="190" height="8" rx="4" fill="url(#salaryGrad)"/>
  <circle cx="480" cy="632" r="10" fill="#FFD84F" stroke="#111827" stroke-width="4"/>
  <text x="674" y="640" fill="rgba(255,255,255,0.34)" font-size="24" text-anchor="end" font-family="Arial, sans-serif">${escapeXml(
    `${formatUsd(Math.max(1200, Math.ceil(report.salaryMaxUsdMonthly * 1.35 / 100) * 100))}+`
  )}</text>
  ${warningBadge}

  <rect x="58" y="702" width="644" height="196" rx="30" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.08)"/>
  <text x="86" y="752" fill="#FFFFFF" font-size="34" font-family="Arial, sans-serif" font-weight="700">ចំណុចខ្លាំងបំផុតរបស់អ្នក</text>
  <text x="86" y="808" fill="#FFD84F" font-size="30" font-family="Arial, sans-serif" font-weight="700">${escapeXml(
    highlight
  )}</text>
  <foreignObject x="86" y="832" width="574" height="42">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Arial, sans-serif; color: rgba(255,255,255,0.70); font-size: 22px; line-height: 1.55;">
      ${escapeXml(report.disclaimer)}
    </div>
  </foreignObject>

  <text x="58" y="932" fill="rgba(255,255,255,0.44)" font-size="22" font-family="Arial, sans-serif">BingoJob Cambodia · អាប់ឡូដ CV របស់អ្នក ហើយមើលថា វាមានតម្លៃប៉ុន្មាននៅទីផ្សារ</text>
</svg>`;
}

function createPosterFile(submission, postersDir) {
  const fileName = `${submission.id}-${Date.now()}.svg`;
  const absolutePath = path.join(postersDir, fileName);
  fs.writeFileSync(absolutePath, createPosterSvg(submission), "utf8");
  return {
    fileName,
    absolutePath,
  };
}

module.exports = {
  createPosterFile,
};
