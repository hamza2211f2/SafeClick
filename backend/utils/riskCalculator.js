/**
 * Combine rule-based signals, SSL findings, and external threat intelligence into a clear risk assessment.
 *
 * Levels returned:
 * - Safe
 * - Suspicious
 * - Malicious
 * - Unknown / Insufficient Evidence
 */
const calculateRiskAssessment = ({ ruleSignals = [], sslSignal = null, threatIntel = null }) => {
  let score = 0;
  const reasons = [];

  for (const signal of ruleSignals) {
    const weight = Number(signal.weight || 0);
    score += weight;
    if (signal.message) reasons.push(signal.message);
  }

  if (sslSignal) {
    score += Number(sslSignal.weight || 0);
    if (sslSignal.message) reasons.push(sslSignal.message);
  }

  let intelAvailable = false;
  let intelMalicious = false;
  let intelSuspicious = false;
  let intelClean = false;

  if (threatIntel && threatIntel.available) {
    intelAvailable = true;
    const sources = Array.isArray(threatIntel.sources) ? threatIntel.sources : [];

    for (const source of sources) {
      if (source.verdict === 'malicious') {
        intelMalicious = true;
        score += 45;
        reasons.push(`${source.source}: flagged as malicious.`);
      } else if (source.verdict === 'suspicious') {
        intelSuspicious = true;
        score += 25;
        reasons.push(`${source.source}: flagged as suspicious.`);
      } else if (source.verdict === 'safe') {
        intelClean = true;
        reasons.push(`${source.source}: no known malicious verdict.`);
      } else if (source.verdict === 'unknown') {
        reasons.push(`${source.source}: no definitive verdict.`);
      } else if (source.verdict === 'error') {
        reasons.push(`${source.source}: lookup failed (${source.message || 'unknown error'}).`);
      }
    }
  }

  score = Math.max(0, Math.min(100, score));

  const hasEvidence = ruleSignals.length > 0 || !!sslSignal || intelAvailable;
  if (!hasEvidence) {
    return {
      level: 'unknown',
      label: 'Unknown / Insufficient Evidence',
      score: 0,
      summary: 'Insufficient evidence to determine risk.',
      reasons,
    };
  }

  const highSeverityRuleCount = ruleSignals.filter((s) => s.severity === 'high' && Number(s.weight || 0) > 0).length;
  const mediumSeverityRuleCount = ruleSignals.filter((s) => s.severity === 'medium' && Number(s.weight || 0) > 0).length;
  const hasMultipleSpamSignals = (highSeverityRuleCount + mediumSeverityRuleCount) >= 2;

  // Strong rule-based evidence should classify as Suspicious/Malicious even without external threat intel.
  if (intelMalicious || score >= 70 || highSeverityRuleCount >= 2) {
    return {
      level: 'malicious',
      label: 'Malicious',
      score,
      summary: 'Multiple high-risk spam/phishing or malicious indicators were detected.',
      reasons,
    };
  }

  if (intelSuspicious || score >= 35 || hasMultipleSpamSignals) {
    return {
      level: 'suspicious',
      label: 'Suspicious',
      score,
      summary: 'Suspicious spam/phishing indicators were detected. Proceed with caution.',
      reasons,
    };
  }

  // If threat intel is unavailable and signals are weak, avoid claiming Safe.
  if (!intelAvailable && score > 10) {
    return {
      level: 'unknown',
      label: 'Unknown / Insufficient Evidence',
      score,
      summary: 'Only limited rule-based evidence is available; external threat intelligence was not configured.',
      reasons,
    };
  }

  // Safe only when we have meaningful evidence and no suspicious findings.
  if (intelClean || score <= 10) {
    return {
      level: 'safe',
      label: 'Safe',
      score,
      summary: 'No strong malicious indicators were detected based on available evidence.',
      reasons,
    };
  }

  return {
    level: 'unknown',
    label: 'Unknown / Insufficient Evidence',
    score,
    summary: 'Evidence is inconclusive.',
    reasons,
  };
};

module.exports = {
  calculateRiskAssessment,
};
