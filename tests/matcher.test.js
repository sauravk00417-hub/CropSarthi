const test = require("node:test");
const assert = require("node:assert/strict");
const { matchProblems } = require("../matcher.js");

function makeProblem(overrides = {}) {
  return {
    id: "sample_problem",
    crop_ids: ["rice"],
    stage_ids: [],
    symptom_ids: ["yellow_leaves"],
    keywords: {},
    urgency: "watch",
    ...overrides
  };
}

function match(problems, overrides = {}) {
  return matchProblems(problems, {
    cropId: "rice",
    symptomIds: new Set(),
    stageId: "",
    transcript: "",
    ...overrides
  });
}

test("matches selected symptoms without transcript keywords", () => {
  const result = match([makeProblem()], { symptomIds: new Set(["yellow_leaves"]) });
  assert.equal(result.candidates[0].problem.id, "sample_problem");
});

test("matches English transcript keywords", () => {
  const result = match([
    makeProblem({ keywords: { en: ["yellow rust"] }, symptom_ids: [] })
  ], { transcript: "yellow rust on leaves" });
  assert.equal(result.candidates[0].problem.id, "sample_problem");
});

test("matches Hindi transcript keywords", () => {
  const result = match([
    makeProblem({ keywords: { hi: ["पीला रतुआ"] }, symptom_ids: [] })
  ], { transcript: "पत्तियों पर पीला रतुआ" });
  assert.equal(result.candidates[0].problem.id, "sample_problem");
});

test("filters candidates to the selected crop", () => {
  const result = match([
    makeProblem({ id: "rice_problem" }),
    makeProblem({ id: "wheat_problem", crop_ids: ["wheat"] })
  ], { symptomIds: new Set(["yellow_leaves"]) });
  assert.deepEqual(result.candidates.map((candidate) => candidate.problem.id), ["rice_problem"]);
});

test("returns no candidates with low confidence when evidence does not match", () => {
  const result = match([makeProblem()], { symptomIds: new Set(["unmatched_symptom"]) });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.confidence, "low");
});

test("uses urgency to order candidates with equal scores", () => {
  const result = match([
    makeProblem({ id: "watch_problem", urgency: "watch" }),
    makeProblem({ id: "today_problem", urgency: "today" }),
    makeProblem({ id: "expert_problem", urgency: "expert" })
  ], { symptomIds: new Set(["yellow_leaves"]) });
  assert.deepEqual(
    result.candidates.map((candidate) => candidate.problem.id),
    ["expert_problem", "today_problem", "watch_problem"]
  );
});
