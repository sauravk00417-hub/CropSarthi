function normalizeText(value) {
  return value.toLocaleLowerCase("en").replace(/\s+/g, " ").trim();
}

function getKeywords(record) {
  return Object.values(record.keywords || {})
    .flat()
    .filter((keyword) => typeof keyword === "string");
}

function getMatchedSymptomIds(symptoms, selectedIds, transcript) {
  const matchedIds = new Set(selectedIds);
  const normalizedTranscript = normalizeText(transcript);
  if (!normalizedTranscript) {
    return matchedIds;
  }

  for (const symptom of symptoms) {
    if (getKeywords(symptom).some((keyword) =>
      normalizedTranscript.includes(normalizeText(keyword))
    )) {
      matchedIds.add(symptom.id);
    }
  }
  return matchedIds;
}

function getUrgencyRank(problem) {
  return {
    expert: 3,
    call_expert: 3,
    today: 2,
    act_today: 2,
    watch: 1
  }[problem.urgency] || 0;
}

function matchProblems(problems, { cropId, symptomIds, stageId, transcript, limit = 3 } = {}) {
  const selectedIds = symptomIds instanceof Set ? symptomIds : new Set(symptomIds || []);
  const normalizedTranscript = normalizeText(transcript || "");
  const scored = problems.map((problem) => {
    const cropMatch = problem.crop_ids.includes(cropId);
    const stageMatch = Boolean(stageId && problem.stage_ids.includes(stageId));
    const symptomHits = problem.symptom_ids.filter((id) => selectedIds.has(id)).length;
    const keywordHits = normalizedTranscript
      ? getKeywords(problem).filter((keyword) =>
          normalizedTranscript.includes(normalizeText(keyword))
        ).length
      : 0;
    const score = symptomHits * 4 + keywordHits * 3 + (cropMatch ? 5 : 0) + (stageMatch ? 2 : 0);
    const evidence = symptomHits * 3 + keywordHits * 2 + (stageMatch ? 1 : 0);
    const confidence = evidence >= 6 ? "high" : evidence >= 3 ? "medium" : "low";

    return { problem, cropMatch, score, confidence, evidence };
  });

  const candidates = scored
    .filter((candidate) => candidate.cropMatch && candidate.evidence > 0)
    .sort((left, right) =>
      right.score - left.score ||
      getUrgencyRank(right.problem) - getUrgencyRank(left.problem) ||
      left.problem.id.localeCompare(right.problem.id)
    )
    .slice(0, limit);

  return {
    candidates,
    confidence: candidates[0]?.confidence || "low"
  };
}

const matcher = { getMatchedSymptomIds, matchProblems };

if (typeof module !== "undefined" && module.exports) {
  module.exports = matcher;
}
if (typeof window !== "undefined") {
  window.CropMatcher = matcher;
}
