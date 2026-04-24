const {
  DEFAULT_DISCLAIMER_KM,
  DIMENSION_DEFINITIONS,
  LOW_INFO_WARNING_KM,
  ROLE_FAMILIES,
  STRENGTH_TEMPLATES,
  SUGGESTION_TEMPLATES,
  WARNING_CODE_LOW_INFO,
} = require("./constants");

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundToNearestFive(value) {
  return Math.round(value / 5) * 5;
}

function getUniqueMatches(text, keywords) {
  const lower = text.toLowerCase();
  const matches = new Set();

  for (const keyword of keywords) {
    if (lower.includes(keyword.toLowerCase())) {
      matches.add(keyword);
    }
  }

  return Array.from(matches);
}

function detectLanguages(text) {
  const languages = [];
  if (/[A-Za-z]/.test(text)) {
    languages.push("english");
  }
  if (/[\u1780-\u17FF]/.test(text)) {
    languages.push("khmer");
  }
  if (/[\u4E00-\u9FFF]/.test(text)) {
    languages.push("chinese");
  }
  return languages;
}

function detectRoleFamily(text) {
  let winner = {
    key: "general",
    score: 0,
    matchedKeywords: [],
  };

  for (const [key, role] of Object.entries(ROLE_FAMILIES)) {
    if (!role.keywords.length) {
      continue;
    }

    const matchedKeywords = getUniqueMatches(text, role.keywords);
    if (matchedKeywords.length > winner.score) {
      winner = {
        key,
        score: matchedKeywords.length,
        matchedKeywords,
      };
    }
  }

  const confidence = winner.key === "general" ? 0.2 : clamp(0.35 + winner.score * 0.12, 0.35, 0.95);
  return {
    key: winner.key,
    confidence,
    matchedKeywords: winner.matchedKeywords,
  };
}

function extractYearRanges(text) {
  const matches = text.match(
    /\b(20\d{2}|19\d{2})\s*(?:-|–|to|until|—)\s*(20\d{2}|present|current|now|至今|目前|បច្ចុប្បន្ន)\b/gi
  );

  if (!matches) {
    return [];
  }

  return matches
    .map((item) => item.match(/(20\d{2}|19\d{2}|present|current|now|បច្ចុប្បន្ន)/gi))
    .map((parts) => parts && parts.map((part) => (part === "至今" || part === "目前" ? "present" : part)))
    .filter(Boolean)
    .map(([start, end]) => {
      const startYear = Number.parseInt(start, 10);
      const endYear =
        ["present", "current", "now", "បច្ចុប្បន្ន"].includes(String(end).toLowerCase())
          ? new Date().getFullYear()
          : Number.parseInt(end, 10);

      if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || endYear < startYear) {
        return null;
      }

      return {
        startYear,
        endYear,
      };
    })
    .filter(Boolean);
}

function extractYearsExperience(text) {
  const directMatch = text.match(/(\d{1,2})\s*\+?\s*(years?|yrs?|year|年|ឆ្នាំ)/i);
  if (directMatch) {
    return clamp(Number.parseInt(directMatch[1], 10), 0, 20);
  }

  const ranges = extractYearRanges(text);
  if (!ranges.length) {
    return 0;
  }

  const totalYears = ranges.reduce((sum, range) => sum + Math.max(1, range.endYear - range.startYear), 0);
  return clamp(totalYears, 0, 20);
}

function countQuantifiedAchievements(text) {
  const matches = text.match(
    /(?:^|[\s,，:：])\d+(?:\.\d+)?\s*(?:%|percent|k|m|usd|\$|x|times|people|clients|customers|projects|years?|年|个|人|单|万|千|万元|亿美元|ឆ្នាំ)/gi
  );
  return matches ? matches.length : 0;
}

function buildJobHistory(text) {
  const ranges = extractYearRanges(text);
  if (!ranges.length) {
    return {
      entries: 0,
      averageTenure: 0,
      longestTenure: 0,
    };
  }

  const tenures = ranges.map((range) => Math.max(1, range.endYear - range.startYear));
  const total = tenures.reduce((sum, value) => sum + value, 0);
  return {
    entries: ranges.length,
    averageTenure: Number((total / tenures.length).toFixed(1)),
    longestTenure: Math.max(...tenures),
  };
}

function deriveSeniority(yearsExperience) {
  if (yearsExperience >= 8) {
    return "senior";
  }
  if (yearsExperience >= 4) {
    return "mid";
  }
  if (yearsExperience >= 1) {
    return "junior";
  }
  return "entry";
}

function analyzeProfile(text, extraction) {
  const normalized = text || "";
  const languages = detectLanguages(normalized);
  const roleFamily = detectRoleFamily(normalized);
  const yearsExperience = extractYearsExperience(normalized);
  const jobHistory = buildJobHistory(normalized);
  const quantifiedAchievements = countQuantifiedAchievements(normalized);

  const missingFields = [];
  if (!normalized || normalized.length < 120) {
    missingFields.push("content_length");
  }
  if (roleFamily.key === "general") {
    missingFields.push("role_family");
  }
  if (!yearsExperience) {
    missingFields.push("years_experience");
  }
  if (!languages.length) {
    missingFields.push("languages");
  }
  if (!quantifiedAchievements) {
    missingFields.push("quantified_impact");
  }

  let confidenceScore = 100;
  if (normalized.length < 300) {
    confidenceScore -= 18;
  }
  if (normalized.length < 150) {
    confidenceScore -= 20;
  }
  if (roleFamily.key === "general") {
    confidenceScore -= 15;
  }
  if (!yearsExperience) {
    confidenceScore -= 12;
  }
  if (!languages.length) {
    confidenceScore -= 10;
  }
  if (!quantifiedAchievements) {
    confidenceScore -= 8;
  }
  if ((extraction.diagnostics || []).length) {
    confidenceScore -= 15;
  }

  confidenceScore = clamp(confidenceScore, 15, 98);
  const confidenceLevel = confidenceScore < 60 ? "low" : confidenceScore < 80 ? "medium" : "high";

  return {
    textLength: normalized.length,
    languages,
    roleFamily,
    yearsExperience,
    jobHistory,
    quantifiedAchievements,
    seniority: deriveSeniority(yearsExperience),
    confidenceScore,
    confidenceLevel,
    missingFields,
    extraction,
  };
}

function buildDimensionScores(profile) {
  const roleFit = clamp(
    48 + profile.roleFamily.confidence * 38 + profile.roleFamily.matchedKeywords.length * 4,
    38,
    95
  );
  const experienceDepth = clamp(35 + profile.yearsExperience * 7 + (profile.seniority === "senior" ? 8 : 0), 40, 95);
  const languageAbility = clamp(45 + profile.languages.length * 16 + (profile.languages.includes("chinese") ? 8 : 0), 42, 96);

  let stability = 58;
  if (profile.jobHistory.entries >= 2) {
    stability = 52 + profile.jobHistory.averageTenure * 12;
  } else if (profile.jobHistory.entries === 1) {
    stability = 64 + profile.jobHistory.longestTenure * 4;
  }
  stability = clamp(stability, 45, 94);

  const quantifiedImpact = clamp(44 + profile.quantifiedAchievements * 12, 40, 96);

  return {
    roleFit: Math.round(roleFit),
    experienceDepth: Math.round(experienceDepth),
    languageAbility: Math.round(languageAbility),
    stability: Math.round(stability),
    quantifiedImpact: Math.round(quantifiedImpact),
  };
}

function buildStrengths(dimensions) {
  return DIMENSION_DEFINITIONS.map((dimension) => ({
    key: dimension.key,
    label: dimension.label,
    score: dimensions[dimension.key],
  }))
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map((item, index) => ({
      key: item.key,
      title: item.label,
      body: STRENGTH_TEMPLATES[item.key][index % STRENGTH_TEMPLATES[item.key].length],
    }));
}

function buildSuggestions(dimensions) {
  return DIMENSION_DEFINITIONS.map((dimension) => ({
    key: dimension.key,
    label: dimension.label,
    score: dimensions[dimension.key],
  }))
    .sort((left, right) => left.score - right.score)
    .slice(0, 2)
    .map((item) => ({
      key: item.key,
      title: item.label,
      body: SUGGESTION_TEMPLATES[item.key],
    }));
}

function calculateOverallScore(dimensions) {
  return Math.round(
    DIMENSION_DEFINITIONS.reduce((sum, dimension) => sum + dimensions[dimension.key] * dimension.weight, 0)
  );
}

function calculateGrade(score) {
  if (score >= 85) {
    return "A";
  }
  if (score >= 70) {
    return "B";
  }
  if (score >= 55) {
    return "C";
  }
  return "D";
}

function calculateSalary(profile, overallScore) {
  const family = ROLE_FAMILIES[profile.roleFamily.key] || ROLE_FAMILIES.general;
  const baseBand = family.salaries;
  const experienceFactor = 1 + Math.min(profile.yearsExperience, 8) * 0.045;
  const performanceMin = 0.82 + overallScore * 0.0042;
  const performanceMax = 0.9 + overallScore * 0.0049;

  let minSalary = baseBand.min * experienceFactor * performanceMin;
  let maxSalary = baseBand.max * experienceFactor * performanceMax;

  if (profile.confidenceLevel === "low") {
    minSalary *= 0.9;
    maxSalary *= 1.15;
  }

  minSalary = roundToNearestFive(minSalary);
  maxSalary = roundToNearestFive(Math.max(maxSalary, minSalary + 120));

  return {
    min: minSalary,
    max: maxSalary,
    midpoint: roundToNearestFive((minSalary + maxSalary) / 2),
    roleLabel: family.khLabel,
  };
}

function buildSummary(profile, overallScore, salary) {
  if (overallScore >= 85) {
    return "CV នេះបង្ហាញច្បាស់ថាអ្នកមានតម្លៃខ្ពស់នៅទីផ្សារ ហើយមានឱកាសទទួលបានការផ្តល់ប្រាក់ខែលើសមធ្យម។";
  }
  if (overallScore >= 70) {
    return "CV នេះមានមូលដ្ឋានល្អ ហើយនៅទីផ្សារការងារ អ្នកស្ថិតក្នុងក្រុមដែលងាយទទួលបានសម្ភាស និងការផ្តល់តម្លៃល្អ។";
  }
  if (overallScore >= 55) {
    return "អ្នកមានសក្តានុពល ប៉ុន្តែ CV នេះមិនទាន់បង្ហាញចំណុចដែលលក់បានរបស់អ្នកឱ្យច្បាស់នៅឡើយ។";
  }
  return "CV នេះនៅស្តើងពេកសម្រាប់បង្ហាញតម្លៃពិតរបស់អ្នក ដូច្នេះការប៉ាន់ស្មានអាចទាបជាងសមត្ថភាពពិត។";
}

function buildMarketPosition(overallScore) {
  if (overallScore >= 85) {
    return "CV ដែលទីផ្សារចង់បាន";
  }
  if (overallScore >= 70) {
    return "CV មានតម្លៃប្រកួតប្រជែង";
  }
  if (overallScore >= 55) {
    return "CV នេះអាចឡើងថ្លៃបាន";
  }
  return "CV នេះត្រូវកែលម្អ";
}

function estimatePercentile(overallScore) {
  return clamp(Math.round(overallScore * 0.88 + 7), 12, 96);
}

function createAssessment(text, extraction) {
  const profile = analyzeProfile(text, extraction);
  const dimensionScores = buildDimensionScores(profile);
  const overallScore = calculateOverallScore(dimensionScores);
  const grade = calculateGrade(overallScore);
  const salary = calculateSalary(profile, overallScore);
  const strengths = buildStrengths(dimensionScores);
  const suggestions = buildSuggestions(dimensionScores);
  const marketPositionTitle = buildMarketPosition(overallScore);
  const marketPercentile = estimatePercentile(overallScore);

  const dimensions = DIMENSION_DEFINITIONS.map((dimension) => ({
    key: dimension.key,
    label: dimension.label,
    score: dimensionScores[dimension.key],
    weight: dimension.weight,
  }));

  const warning =
    profile.confidenceLevel === "low"
      ? {
          warningCode: WARNING_CODE_LOW_INFO,
          warningMessage: LOW_INFO_WARNING_KM,
        }
      : null;

  const parseSummary = {
    roleFamily: profile.roleFamily.key,
    roleLabel: salary.roleLabel,
    roleConfidence: profile.roleFamily.confidence,
    matchedKeywords: profile.roleFamily.matchedKeywords,
    yearsExperience: profile.yearsExperience,
    seniority: profile.seniority,
    languages: profile.languages,
    jobHistory: profile.jobHistory,
    quantifiedAchievements: profile.quantifiedAchievements,
    confidenceScore: profile.confidenceScore,
    confidenceLevel: profile.confidenceLevel,
    missingFields: profile.missingFields,
    extractionSource: extraction.source,
    extractionDiagnostics: extraction.diagnostics,
  };

  return {
    parseSummary,
    report: {
      grade,
      overallScore,
      salaryMinUsdMonthly: salary.min,
      salaryMaxUsdMonthly: salary.max,
      dimensions,
      strengths,
      suggestions,
      confidenceLevel: profile.confidenceLevel,
      warningCode: warning ? warning.warningCode : undefined,
      warningMessage: warning ? warning.warningMessage : undefined,
      disclaimer:
        profile.confidenceLevel === "low"
          ? `${LOW_INFO_WARNING_KM} ${DEFAULT_DISCLAIMER_KM}`
          : DEFAULT_DISCLAIMER_KM,
      sharePosterReady: false,
      summary: buildSummary(profile, overallScore, salary),
      roleLabel: salary.roleLabel,
      salaryMidUsdMonthly: salary.midpoint,
      marketPositionTitle,
      marketPercentile,
    },
  };
}

module.exports = {
  createAssessment,
};
