import { SEVERITIES } from '../config/constants.js';

const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

const HIGH_RISK_KEYWORDS = [
  'trapped',
  'submerged',
  'collapse',
  'unconscious',
  'bleeding',
  'critical',
  'urgent',
  'spreading',
  'children',
  'elderly',
  'hospital',
  'power out',
  'chest pain'
];

const ELEVATED_RISK_KEYWORDS = [
  'flood',
  'waterlogging',
  'fire',
  'smoke',
  'shortage',
  'stranded',
  'contamination',
  'fever',
  'injured'
];

async function tryGeminiAnalysis(emergency) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const prompt = `You are an emergency triage classifier for Bengaluru disaster response.
Return ONLY valid JSON with keys: severity ("CRITICAL"|"HIGH"|"MEDIUM"|"LOW"), priority ("CRITICAL"|"HIGH"|"MEDIUM"|"LOW"), recommendedAction (short imperative sentence), rationale (1 concise sentence).
Emergency:
Title: ${emergency.title}
Category: ${emergency.category}
Location: ${emergency.locationName}
Affected People: ${emergency.affectedPeople}
Description: ${emergency.description}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
        })
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (!SEVERITIES.includes(parsed.priority) || !SEVERITIES.includes(parsed.severity)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function runEmergencyDetectionAgent(emergency) {
  const startedAt = Date.now();
  const title = (emergency?.title || '').trim();
  const description = (emergency?.description || '').trim();
  const category = emergency?.category || 'Other Disaster';
  const locationName = emergency?.locationName || 'Bengaluru';
  const affectedPeople = Math.max(1, Number(emergency?.affectedPeople) || 1);
  const reportedSeverity = SEVERITIES.includes(emergency?.severity) ? emergency.severity : 'MEDIUM';
  const requiredSupplies = Array.isArray(emergency?.requiredSupplies) ? emergency.requiredSupplies : [];

  const text = `${title} ${description}`.toLowerCase();

  let score = SEVERITY_RANK[reportedSeverity] || 2;
  const matchedHigh = HIGH_RISK_KEYWORDS.filter((kw) => text.includes(kw));
  const matchedElevated = ELEVATED_RISK_KEYWORDS.filter((kw) => text.includes(kw));

  if (
    category === 'Medical Emergency' ||
    category === 'Fire' ||
    category === 'Road Accident'
  ) {
    score = Math.max(score, 3);
  }
  if (
    (category === 'Flood' || category === 'Infrastructure Emergency') &&
    affectedPeople >= 15
  ) {
    score = Math.max(score, 3);
  }
  if (affectedPeople >= 50 || matchedHigh.length >= 2) {
    score = 4;
  } else if (affectedPeople >= 20 || matchedHigh.length === 1) {
    score = Math.max(score, 3);
  } else if (matchedElevated.length >= 2) {
    score = Math.max(score, 3);
  }

  const rankToLevel = { 1: 'LOW', 2: 'MEDIUM', 3: 'HIGH', 4: 'CRITICAL' };
  let computedSeverity = rankToLevel[score] || 'MEDIUM';
  let computedPriority = computedSeverity;
  let recommendedAction =
    computedPriority === 'CRITICAL'
      ? 'Initiate immediate multi-warehouse emergency relief allocation and priority vehicle dispatch.'
      : computedPriority === 'HIGH'
      ? 'Initiate rapid relief allocation and assign nearest available dispatch vehicle.'
      : 'Queue standard supply allocation and monitor zone updates.';

  const completenessWarnings = [];
  if (title.length < 5) completenessWarnings.push('short/missing title');
  if (description.length < 15) completenessWarnings.push('brief description');
  if (!requiredSupplies.length) completenessWarnings.push('no supply items specified');

  const factors = [];
  factors.push(`Category "${category}"`);
  factors.push(`${affectedPeople} affected person(s)`);
  if (matchedHigh.length) factors.push(`high-risk indicators (${matchedHigh.join(', ')})`);
  if (matchedElevated.length) factors.push(`context signals (${matchedElevated.join(', ')})`);
  if (completenessWarnings.length) {
    factors.push(`completeness flags (${completenessWarnings.join(', ')})`);
  }

  let rationale = `Evaluated ${factors.join('; ')}. Assigned ${computedPriority} priority.`;
  let analysisSource = 'Deterministic Rule Engine';

  const geminiResult = await tryGeminiAnalysis({
    title,
    description,
    category,
    locationName,
    affectedPeople
  });
  if (geminiResult) {
    // Keep deterministic safety floor: never downgrade below deterministic assessment
    const gemPriorityRank = SEVERITY_RANK[geminiResult.priority] || 2;
    const gemSeverityRank = SEVERITY_RANK[geminiResult.severity] || 2;
    computedPriority = rankToLevel[Math.max(score, gemPriorityRank)];
    computedSeverity = rankToLevel[Math.max(score, gemSeverityRank)];
    if (geminiResult.recommendedAction) recommendedAction = geminiResult.recommendedAction;
    if (geminiResult.rationale) rationale = `${geminiResult.rationale} (Verified with deterministic safety floor)`;
    analysisSource = 'Gemini API + Deterministic Safety Engine';
  }

  const executionTimeMs = Math.max(1, Date.now() - startedAt);

  return {
    success: true,
    status: completenessWarnings.length ? 'WARNING' : 'SUCCESS',
    executionTimeMs,
    inputSummary: `${category} at ${locationName} (${affectedPeople} affected, reported ${reportedSeverity})`,
    decision: `Classified as ${computedSeverity} severity / ${computedPriority} priority`,
    output: {
      emergencyType: category,
      location: locationName,
      affectedPeople,
      severity: computedSeverity,
      priority: computedPriority,
      requiredSupplies,
      recommendedAction,
      rationale,
      completenessWarnings,
      analysisSource
    }
  };
}
