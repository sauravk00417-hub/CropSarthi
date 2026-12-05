const networkStatus = document.querySelector("#network-status");
const cropPicker = document.querySelector("#crop-picker");
const symptomGrid = document.querySelector("#symptom-grid");
const selectionCount = document.querySelector("#selection-count");
const clearSelection = document.querySelector("#clear-selection");
const appMessage = document.querySelector("#app-message");
const resultContent = document.querySelector("#result-content");
const speechLanguage = document.querySelector("#speech-language");
const micButton = document.querySelector("#mic-button");
const micLabel = document.querySelector("#mic-label");
const transcriptInput = document.querySelector("#transcript");
const voiceMessage = document.querySelector("#voice-message");
const tabSymptoms = document.querySelector("#tab-symptoms");
const tabWatch = document.querySelector("#tab-watch");
const diagnosePanel = document.querySelector("#diagnose-panel");
const watchPanel = document.querySelector("#watch-panel");
const watchStagePicker = document.querySelector("#watch-stage");
const daysSinceSowing = document.querySelector("#days-since-sowing");
const watchResult = document.querySelector("#watch-result");
const photoOfflineNote = document.querySelector("#photo-offline-note");
const photoControls = document.querySelector("#photo-controls");
const photoInput = document.querySelector("#photo-input");
const photoPreview = document.querySelector("#photo-preview");
const photoAnalyze = document.querySelector("#photo-analyze");
const photoMessage = document.querySelector("#photo-message");
const photoConfirm = document.querySelector("#photo-confirm");
const photoFindings = document.querySelector("#photo-findings");
const photoDetails = document.querySelector("#photo-details");
const storageKey = "bihar-crop-helper:last-check";

const state = {
  crops: [],
  symptoms: [],
  problems: [],
  stages: [],
  escalation: null,
  selectedSymptoms: new Set(),
  selectedCropId: "",
  selectedStageId: "",
  transcript: "",
  requestId: 0,
  onlineTimer: null,
  enhancementController: null,
  recognition: null,
  activeTab: "symptoms",
  photoBlob: null,
  photoPreviewUrl: "",
  photoResult: null,
  photoController: null,
  photoBusy: false,
  photoRequestId: 0
};

function updateNetworkStatus() {
  const online = navigator.onLine;
  networkStatus.textContent = online ? "Online" : "Offline";
  networkStatus.dataset.state = online ? "online" : "offline";
  updatePhotoAvailability(online);
  if (!online) {
    clearTimeout(state.onlineTimer);
    state.enhancementController?.abort();
    state.requestId += 1;
    state.photoRequestId += 1;
    state.photoController?.abort();
    if (state.recognition) {
      state.recognition.stop();
      voiceMessage.textContent = "Voice input stopped because internet is unavailable. Tap symptoms instead.";
    }
  } else if (state.crops.length && state.selectedCropId && state.activeTab === "symptoms") {
    updateResult();
  }
}

function setMessage(message, type = "") {
  appMessage.textContent = message;
  appMessage.dataset.state = type;
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  element.textContent = text;
  return element;
}

function englishNameFromId(id) {
  return id.replace(/_/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function normalizeTextItems(items) {
  return Array.isArray(items)
    ? items.filter((item) => typeof item === "string").map((en) => ({ en }))
    : [];
}

function normalizeStage(stage) {
  const dayRange = typeof stage.days_after_sowing_range === "string"
    ? stage.days_after_sowing_range.match(/^(\d+)\s*-\s*(\d+)$/)
    : null;
  return {
    ...stage,
    id: `${stage.crop}_${stage.stage}`,
    name: { en: englishNameFromId(stage.stage) },
    crop_ids: [stage.crop],
    days_since_sowing: dayRange
      ? { min: Number(dayRange[1]), max: Number(dayRange[2]) }
      : { min: 1, max: 0 },
    checklist: normalizeTextItems(stage.tasks),
    inspect_problem_ids: Array.isArray(stage.watch_problem_ids) ? stage.watch_problem_ids : []
  };
}

function stagesOverlap(problemStage, guidanceStage) {
  const guidanceParts = guidanceStage.split("_");
  return problemStage.split("_").some((part) =>
    part.length > 2 && part !== "and" && guidanceParts.includes(part)
  );
}

function normalizeProblem(problem, crops, stages) {
  const cropIds = problem.crop === "multiple_crops"
    ? crops.map((crop) => crop.id)
    : [problem.crop];
  const stageIds = stages
    .filter((stage) =>
      cropIds.includes(stage.crop) &&
      problem.stages.some((problemStage) => stagesOverlap(problemStage, stage.stage))
    )
    .map((stage) => stage.id);
  const urgency = {
    call_expert: "expert",
    act_today: "today",
    watch: "watch"
  };

  return {
    ...problem,
    crop_ids: cropIds,
    stage_ids: stageIds,
    symptom_ids: problem.symptom_ids,
    keywords: {
      en: Array.isArray(problem.keywords_en) ? problem.keywords_en : [],
      hi: Array.isArray(problem.keywords_hi) ? problem.keywords_hi : []
    },
    name: { en: problem.name_en },
    field_look_for: { en: problem.look_for },
    check_today: normalizeTextItems(problem.check_today),
    safe_steps: normalizeTextItems(problem.safe_actions),
    do_not: normalizeTextItems(problem.avoid),
    urgency: urgency[problem.urgency] || "watch"
  };
}

function normalizeCropOptions(crops, problems, stages) {
  const options = new Map(
    crops.map((crop) => [crop.id, crop])
  );
  const referencedCropIds = [
    ...problems.map((problem) => problem.crop),
    ...stages.map((stage) => stage.crop)
  ];
  for (const id of referencedCropIds) {
    if (typeof id === "string" && id !== "multiple_crops" && !options.has(id)) {
      options.set(id, { id, name: { en: englishNameFromId(id) } });
    }
  }
  return [...options.values()];
}

function normalizeEscalation(escalation) {
  const phone = typeof escalation.kisan_call_centre === "string"
    ? escalation.kisan_call_centre
    : escalation.kisan_call_centre?.phone;
  if (typeof phone !== "string" || !phone.trim()) {
    throw new Error("Kisan Call Centre details are missing from the crop data.");
  }
  return {
    ...escalation,
    kisan_call_centre: { phone: phone.trim() }
  };
}

function renderCropOptions() {
  cropPicker.replaceChildren(new Option("Choose a crop", ""));
  for (const crop of state.crops) {
    cropPicker.add(new Option(crop.name.en, crop.id));
  }
  cropPicker.disabled = false;
}

function renderWatchStageOptions() {
  const stages = state.stages.filter((stage) => stage.crop_ids.includes(state.selectedCropId));
  if (!stages.some((stage) => stage.id === state.selectedStageId)) {
    state.selectedStageId = "";
  }
  watchStagePicker.replaceChildren(new Option("Choose a stage", ""));
  for (const stage of stages) {
    watchStagePicker.add(new Option(stage.name.en, stage.id));
  }
  watchStagePicker.value = state.selectedStageId;
  watchStagePicker.disabled = !state.selectedCropId;
  daysSinceSowing.disabled = !state.selectedCropId;
}

function renderSymptomCards() {
  symptomGrid.replaceChildren();
  for (const symptom of state.symptoms) {
    const button = document.createElement("button");
    button.className = "symptom-card";
    button.type = "button";
    button.dataset.symptomId = symptom.id;
    button.setAttribute("aria-pressed", String(state.selectedSymptoms.has(symptom.id)));

    const emoji = createTextElement("span", "symptom-emoji", symptom.emoji);
    emoji.setAttribute("aria-hidden", "true");
    button.append(emoji, createTextElement("span", "", symptom.name.en));
    button.addEventListener("click", () => {
      if (state.selectedSymptoms.has(symptom.id)) {
        state.selectedSymptoms.delete(symptom.id);
      } else {
        state.selectedSymptoms.add(symptom.id);
      }
      updateSelection();
    });
    symptomGrid.append(button);
  }
  updateSelection();
}

function updateSelection() {
  for (const button of symptomGrid.querySelectorAll(".symptom-card")) {
    button.setAttribute("aria-pressed", String(state.selectedSymptoms.has(button.dataset.symptomId)));
  }
  const count = state.selectedSymptoms.size;
  selectionCount.textContent = `${count} ${count === 1 ? "symptom" : "symptoms"} selected`;
  clearSelection.disabled = count === 0;
  updateResult();
}

function updatePhotoAvailability(online = navigator.onLine) {
  photoOfflineNote.hidden = online;
  photoControls.hidden = !online;
  photoInput.disabled = !online || state.photoBusy;
  photoAnalyze.disabled = !online || state.photoBusy || !state.photoBlob;
}

function revokePhotoPreview() {
  if (state.photoPreviewUrl) {
    URL.revokeObjectURL(state.photoPreviewUrl);
    state.photoPreviewUrl = "";
  }
  photoPreview.removeAttribute("src");
  photoPreview.hidden = true;
}

function decodePhoto(file) {
  if ("createImageBitmap" in window) {
    return window.createImageBitmap(file);
  }
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This photo could not be opened."));
    };
    image.src = url;
  });
}

async function compressPhoto(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > 20000000) {
    throw new Error("This photo is too large. Choose one under 20 MB.");
  }

  const image = await decodePhoto(file);
  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  if (!width || !height) {
    throw new Error("This photo could not be opened.");
  }
  const scale = Math.min(1, 1024 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Photo compression is not available in this browser.");
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (typeof image.close === "function") {
    image.close();
  }

  const compressed = await new Promise((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", 0.7);
  });
  if (!compressed) {
    throw new Error("This photo could not be compressed.");
  }
  return compressed;
}

function fileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const separator = dataUrl.indexOf(",");
      if (separator < 0) {
        reject(new Error("This photo could not be prepared for checking."));
        return;
      }
      resolve(dataUrl.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error("This photo could not be prepared for checking."));
    reader.readAsDataURL(file);
  });
}

async function preparePhoto(file) {
  const requestId = ++state.photoRequestId;
  state.photoController?.abort();
  state.photoResult = null;
  photoConfirm.hidden = true;
  photoMessage.textContent = "";
  revokePhotoPreview();
  state.photoBlob = null;
  updatePhotoAvailability();
  if (!file) {
    return;
  }

  try {
    const compressed = await compressPhoto(file);
    if (requestId !== state.photoRequestId) {
      return;
    }
    if (!navigator.onLine) {
      throw new Error("Photo check needs internet. Tap symptoms to check offline.");
    }
    state.photoBlob = compressed;
    state.photoPreviewUrl = URL.createObjectURL(compressed);
    photoPreview.src = state.photoPreviewUrl;
    photoPreview.hidden = false;
    photoMessage.textContent = `Photo ready (${canvasSizeLabel(compressed)}).`;
  } catch (error) {
    if (requestId === state.photoRequestId) {
      photoMessage.textContent = error.message || "This photo could not be prepared.";
    }
  }
  updatePhotoAvailability();
}

function canvasSizeLabel(blob) {
  const megabytes = blob.size / 1000000;
  return `${megabytes.toFixed(2)} MB compressed`;
}

async function inspectPhoto() {
  if (!navigator.onLine || !state.photoBlob || state.photoBusy) {
    return;
  }
  const requestId = ++state.photoRequestId;
  const controller = new AbortController();
  state.photoController = controller;
  state.photoBusy = true;
  photoConfirm.hidden = true;
  photoMessage.textContent = "Checking the photo. This may take a moment.";
  updatePhotoAvailability();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  try {
    const data = await fileAsBase64(state.photoBlob);
    if (data.length > 1800000) {
      throw new Error("Compressed photo is too large to send. Choose another photo.");
    }
    const response = await fetch("/.netlify/functions/diagnose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "photo-inspect",
        image: { mimeType: "image/jpeg", data },
        crops: state.crops.map((crop) => ({ id: crop.id, name: crop.name.en })),
        symptoms: state.symptoms.map((symptom) => ({
          id: symptom.id,
          label: symptom.name.en
        }))
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error("Photo check is unavailable. Try again or tap symptoms.");
    }
    const result = await response.json();
    if (
      requestId !== state.photoRequestId ||
      !result ||
      typeof result !== "object" ||
      !["leaf", "stem", "fruit", "flower", "whole plant", "other", "unclear"].includes(result.plantPart) ||
      !["good", "fair", "poor"].includes(result.imageQuality) ||
      !["high", "medium", "low"].includes(result.confidence) ||
      !Array.isArray(result.symptomIds)
    ) {
      if (requestId === state.photoRequestId) {
        throw new Error("Photo check returned an unclear result. Try again or tap symptoms.");
      }
      return;
    }

    const crop = state.crops.find((item) => item.id === result.cropId);
    const symptomLabels = result.symptomIds
      .map((id) => state.symptoms.find((item) => item.id === id)?.name.en)
      .filter(Boolean);
    const observations = [
      crop?.name.en || "crop unclear",
      result.plantPart,
      symptomLabels.length ? symptomLabels.join(", ") : "no clear symptoms"
    ];
    state.photoResult = {
      cropId: crop?.id || "",
      symptomIds: result.symptomIds.filter((id) =>
        state.symptoms.some((symptom) => symptom.id === id)
      )
    };
    photoFindings.textContent = `I see: ${observations.join(" · ")}`;
    photoDetails.textContent =
      `Image quality: ${result.imageQuality}. Confidence: ${result.confidence}. Confirm before using.`;
    photoConfirm.hidden = false;
    photoMessage.textContent = "";
  } catch (error) {
    if (requestId === state.photoRequestId) {
      photoMessage.textContent = controller.signal.aborted && !navigator.onLine
        ? "Photo check needs internet. Tap symptoms to check offline."
        : error.message || "Photo check failed. Try again or tap symptoms.";
    }
  } finally {
    clearTimeout(timeoutId);
    if (state.photoController === controller) {
      state.photoController = null;
      state.photoBusy = false;
      updatePhotoAvailability();
    }
  }
}

function appendListSection(parent, heading, items, className = "result-section") {
  if (!items?.length) {
    return;
  }
  const section = document.createElement("section");
  section.className = className;
  section.append(createTextElement("h3", "", heading));

  const list = document.createElement("ul");
  list.className = "result-list";
  for (const item of items.slice(0, 3)) {
    list.append(createTextElement("li", "", item.en));
  }
  section.append(list);
  parent.append(section);
}

function renderWatchGuidance() {
  watchResult.replaceChildren();
  const crop = state.crops.find((item) => item.id === state.selectedCropId);
  if (!crop) {
    watchResult.append(
      createTextElement("div", "result-icon", "📅"),
      createTextElement("h2", "", "Choose a crop"),
      createTextElement("p", "", "Choose your crop to see its field checklist.")
    );
    return;
  }

  const enteredDays = daysSinceSowing.value.trim();
  let guidance;
  if (enteredDays) {
    const days = Number(enteredDays);
    guidance = state.stages.find((stage) =>
      stage.crop_ids.includes(crop.id) &&
      days >= stage.days_since_sowing.min &&
      days <= stage.days_since_sowing.max
    );
  } else {
    guidance = state.stages.find((stage) =>
      stage.id === watchStagePicker.value &&
      stage.crop_ids.includes(crop.id)
    );
  }

  if (!guidance) {
    const title = enteredDays ? "No stage guide for these days" : "Choose a crop stage or days";
    const copy = enteredDays
      ? "No matching stage guide is available. Ask your local KVK for advice."
      : "Select a stage or enter days since sowing to see the checklist.";
    watchResult.append(
      createTextElement("div", "result-icon", "📅"),
      createTextElement("h2", "", title),
      createTextElement("p", "", copy)
    );
    return;
  }

  state.selectedStageId = guidance.id;
  const heading = createTextElement("h2", "", `${crop.name.en}: ${guidance.name.en}`);
  watchResult.append(
    createTextElement("div", "result-header", "What to watch now"),
    heading
  );
  if (enteredDays) {
    watchResult.append(createTextElement("p", "watch-copy", `About ${enteredDays} days since sowing`));
  }
  appendListSection(watchResult, "Field checklist", guidance.checklist);

  const inspectIds = new Set(guidance.inspect_problem_ids);
  const inspectProblems = state.problems.filter((problem) =>
    inspectIds.has(problem.id) && problem.crop_ids.includes(crop.id)
  );
  const inspectSection = document.createElement("section");
  inspectSection.className = "result-section";
  inspectSection.append(createTextElement("h3", "", "Problems to inspect for"));
  if (inspectProblems.length) {
    const list = document.createElement("ul");
    list.className = "result-list";
    for (const problem of inspectProblems) {
      const item = document.createElement("li");
      item.append(
        createTextElement("strong", "", problem.name.en),
        document.createTextNode(` — ${problem.field_look_for.en}`)
      );
      list.append(item);
    }
    inspectSection.append(list);
  } else {
    inspectSection.append(createTextElement("p", "", "No listed problems for this crop stage."));
  }
  watchResult.append(inspectSection);
  watchResult.append(createTextElement("p", "safety-note", "This is a watch list, not a diagnosis."));
}

function getUrgency(candidate) {
  if (candidate.problem.urgency === "expert" || candidate.confidence === "low") {
    return { state: "expert", label: "Call an expert" };
  }
  if (candidate.problem.urgency === "today") {
    return { state: "today", label: "Act today" };
  }
  return { state: "watch", label: "Keep watching" };
}

function appendCallButton(parent) {
  const callButton = document.createElement("a");
  callButton.className = "call-button";
  callButton.href = `tel:${state.escalation.kisan_call_centre.phone}`;
  callButton.textContent = `Call Kisan Call Centre ${state.escalation.kisan_call_centre.phone}`;
  parent.append(callButton);
}

function renderResult(candidates, confidence = "low") {
  resultContent.replaceChildren();
  if (!candidates.length) {
    if (state.selectedCropId && (state.selectedSymptoms.size || state.transcript.trim())) {
      const header = createTextElement("div", "result-header", "Call an expert");
      header.dataset.urgency = "expert";
      const confidenceBadge = createTextElement(
        "span",
        "confidence-badge",
        `${confidence} local confidence`
      );
      confidenceBadge.dataset.band = confidence;
      const metadata = createTextElement("div", "result-meta", "");
      metadata.append(confidenceBadge, createTextElement("span", "local-badge", "No local match"));
      resultContent.append(
        header,
        metadata,
        createTextElement("h2", "", "No clear local match"),
        createTextElement("p", "", "Try another symptom or ask your KVK to check the crop.")
      );
      appendCallButton(resultContent);
      resultContent.append(
        createTextElement("p", "safety-note", "This is an AI guess, not confirmed.")
      );
      return;
    }
    resultContent.append(
      createTextElement("div", "result-icon", "🌱"),
      createTextElement(
        "h2",
        "",
        state.selectedCropId ? "Select symptoms to check your crop" : "Choose a crop and a symptom"
      ),
      createTextElement("p", "", "Tap any symptoms you see to find local matches."),
      createTextElement("p", "safety-note", "This is an AI guess, not confirmed.")
    );
    return;
  }

  const [primary, ...alternates] = candidates;
  const urgency = getUrgency(primary);
  const header = createTextElement("div", "result-header", urgency.label);
  header.dataset.urgency = urgency.state;
  resultContent.append(header);

  const metadata = createTextElement("div", "result-meta", "");
  const confidenceBadge = createTextElement(
    "span",
    "confidence-badge",
    `${primary.confidence} ${primary.source === "gemini" ? "online" : "local"} confidence`
  );
  confidenceBadge.dataset.band = primary.confidence;
  const sourceLabel = primary.source === "gemini" ? "Online + local match" : "Local match";
  metadata.append(confidenceBadge, createTextElement("span", "local-badge", sourceLabel));
  resultContent.append(metadata);

  resultContent.append(createTextElement("h2", "", primary.problem.name.en));

  const fieldSection = document.createElement("section");
  fieldSection.className = "result-section";
  fieldSection.append(
    createTextElement("h3", "", "What to look for in your field"),
    createTextElement("p", "", primary.problem.field_look_for.en)
  );
  resultContent.append(fieldSection);

  appendListSection(resultContent, "Check today", primary.problem.check_today);
  appendListSection(resultContent, "Safe steps first", primary.problem.safe_steps);
  appendListSection(resultContent, "Do not", primary.problem.do_not);

  appendCallButton(resultContent);
  resultContent.append(createTextElement("p", "safety-note", "This is an AI guess, not confirmed."));

  if (alternates.length) {
    const alternateSection = document.createElement("section");
    alternateSection.className = "alternates";
    alternateSection.append(createTextElement("h3", "", "Other possible matches"));
    for (const alternate of alternates) {
      const card = createTextElement("div", "alternate-card", "");
      card.append(
        createTextElement("strong", "", alternate.problem.name.en),
        createTextElement("span", "", `${alternate.confidence} local confidence`)
      );
      alternateSection.append(card);
    }
    resultContent.append(alternateSection);
  }
}

function saveLastCheck() {
  try {
    const saved = {
      cropId: state.selectedCropId,
      symptomIds: [...state.selectedSymptoms],
      stageId: state.selectedStageId,
      transcript: state.transcript
    };
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    setMessage("Your browser could not save this crop check.", "error");
  }
}

function cancelOnlineEnhancement() {
  clearTimeout(state.onlineTimer);
  state.onlineTimer = null;
  state.enhancementController?.abort();
  state.enhancementController = null;
}

function createEnhancementPayload(candidates) {
  const crop = state.crops.find((item) => item.id === state.selectedCropId);
  return {
    transcript: state.transcript,
    crop: { id: crop.id, name: crop.name.en },
    selectedSymptoms: state.symptoms
      .filter((symptom) => state.selectedSymptoms.has(symptom.id))
      .map((symptom) => ({ id: symptom.id, label: symptom.name.en })),
    candidates: candidates.map(({ problem }) => ({
      id: problem.id,
      name: problem.name.en,
      symptoms: problem.symptom_ids,
        keywords: Object.values(problem.keywords || {}).flat(),
      fieldLookFor: problem.field_look_for.en
    }))
  };
}

async function enhanceWithGemini(candidates, requestId) {
  const controller = new AbortController();
  state.enhancementController = controller;
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch("/.netlify/functions/diagnose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createEnhancementPayload(candidates)),
      signal: controller.signal
    });
    if (!response.ok || requestId !== state.requestId) {
      return;
    }

    const result = await response.json();
    if (requestId !== state.requestId) {
      return;
    }
    if (result.status === "unsure") {
      setMessage("The online check is unsure. Showing local matches.");
      return;
    }
    if (
      result.status !== "match" ||
      !["high", "medium", "low"].includes(result.confidence) ||
      typeof result.problemId !== "string"
    ) {
      return;
    }

    const chosen = candidates.find((candidate) => candidate.problem.id === result.problemId);
    if (!chosen) {
      return;
    }
    const reordered = [
      { ...chosen, confidence: result.confidence, source: "gemini" },
      ...candidates.filter((candidate) => candidate.problem.id !== result.problemId)
    ].slice(0, 3);
    renderResult(reordered);
  } catch {
    return;
  } finally {
    clearTimeout(timeoutId);
    if (state.enhancementController === controller) {
      state.enhancementController = null;
    }
  }
}

function updateResult() {
  cancelOnlineEnhancement();
  const requestId = ++state.requestId;
  if (!state.selectedCropId || (state.selectedSymptoms.size === 0 && !state.transcript.trim())) {
    renderResult([]);
    saveLastCheck();
    return;
  }
  setMessage("");
  const symptomIds = window.CropMatcher.getMatchedSymptomIds(
    state.symptoms,
    state.selectedSymptoms,
    state.transcript
  );
  const matching = window.CropMatcher.matchProblems(state.problems, {
    cropId: state.selectedCropId,
    symptomIds,
    stageId: state.selectedStageId,
    transcript: state.transcript,
    limit: 5
  });
  const candidates = matching.candidates;
  renderResult(candidates.slice(0, 3), matching.confidence);
  saveLastCheck();
  if (navigator.onLine && candidates.length) {
    state.onlineTimer = setTimeout(() => {
      enhanceWithGemini(candidates, requestId);
    }, 350);
  }
}

function restoreLastCheck() {
  let saved;
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) {
      return;
    }
    saved = JSON.parse(stored);
  } catch {
    setMessage("Your saved crop check could not be loaded.", "error");
    return;
  }

  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    setMessage("Your saved crop check is invalid and could not be loaded.", "error");
    return;
  }
  if (!state.crops.some((crop) => crop.id === saved.cropId)) {
    return;
  }
  state.selectedCropId = saved.cropId;
  state.selectedStageId = state.stages.some((stage) => stage.id === saved.stageId) ? saved.stageId : "";
  state.selectedSymptoms = new Set(
    (Array.isArray(saved.symptomIds) ? saved.symptomIds : [])
      .filter((id) => state.symptoms.some((symptom) => symptom.id === id))
  );
  state.transcript = typeof saved.transcript === "string" ? saved.transcript.slice(0, 1000) : "";
  transcriptInput.value = state.transcript;
  cropPicker.value = state.selectedCropId;
}

function startVoiceInput() {
  if (state.recognition) {
    state.recognition.stop();
    return;
  }
  if (!navigator.onLine) {
    voiceMessage.textContent = "Voice input may need internet. Tap symptom cards while offline.";
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceMessage.textContent = "Voice input is not supported here. Tap symptom cards instead.";
    return;
  }

  const recognition = new SpeechRecognition();
  let receivedResult = false;
  let recognitionFailed = false;
  recognition.lang = speechLanguage.value;
  recognition.continuous = false;
  recognition.interimResults = false;
  state.recognition = recognition;
  micButton.dataset.listening = "true";
  micLabel.textContent = "Listening…";
  voiceMessage.textContent = "Listening. Speak clearly.";

  recognition.onresult = (event) => {
    receivedResult = true;
    state.transcript = Array.from(event.results)
      .map((result) => result[0].transcript)
      .join(" ")
      .trim();
    transcriptInput.value = state.transcript;
    updateResult();
    voiceMessage.textContent = "Voice input added. Edit the text if needed.";
  };
  recognition.onerror = (event) => {
    recognitionFailed = true;
    voiceMessage.textContent = event.error === "not-allowed"
      ? "Microphone access was blocked. Type or tap symptoms instead."
      : "Voice input did not work. Tap symptom cards instead.";
  };
  recognition.onnomatch = () => {
    recognitionFailed = true;
    voiceMessage.textContent = "No clear words were heard. Type or tap symptoms instead.";
  };
  recognition.onend = () => {
    if (state.recognition === recognition) {
      state.recognition = null;
      if (!receivedResult && !recognitionFailed) {
        voiceMessage.textContent = "No speech was heard. Tap symptoms or type a description.";
      }
    }
    delete micButton.dataset.listening;
    micLabel.textContent = "Speak";
  };

  try {
    recognition.start();
  } catch {
    state.recognition = null;
    delete micButton.dataset.listening;
    micLabel.textContent = "Speak";
    voiceMessage.textContent = "Microphone could not start. Tap symptom cards instead.";
  }
}

async function loadData() {
  const files = ["crops", "symptoms", "problems", "stage_guidance", "escalation"];
  const responses = await Promise.all(files.map((file) => fetch(`data/${file}.json`)));
  const failedResponse = responses.find((response) => !response.ok);
  if (failedResponse) {
    throw new Error(`Could not load crop data (${failedResponse.status}).`);
  }
  const [crops, symptoms, problems, stages, escalation] = await Promise.all(
    responses.map((response) => response.json())
  );
  const normalizedEscalation = normalizeEscalation(escalation);
  state.crops = normalizeCropOptions(crops, problems, stages);
  state.symptoms = symptoms.map((symptom) => ({
    ...symptom,
    name: { en: symptom.label_en },
    keywords: {
      en: Array.isArray(symptom.keywords_en) ? symptom.keywords_en : [],
      hi: Array.isArray(symptom.keywords_hi) ? symptom.keywords_hi : []
    }
  }));
  state.stages = stages.map(normalizeStage);
  state.problems = problems.map((problem) => normalizeProblem(problem, state.crops, stages));
  state.escalation = normalizedEscalation;

  renderCropOptions();
  restoreLastCheck();
  renderWatchStageOptions();
  renderSymptomCards();
  setMessage("");
}

cropPicker.addEventListener("change", () => {
  state.selectedCropId = cropPicker.value;
  daysSinceSowing.value = "";
  renderWatchStageOptions();
  if (state.activeTab === "watch") {
    renderWatchGuidance();
    saveLastCheck();
  } else {
    updateResult();
  }
});

clearSelection.addEventListener("click", () => {
  state.selectedSymptoms.clear();
  updateSelection();
});

photoInput.addEventListener("change", () => {
  preparePhoto(photoInput.files?.[0]);
});
photoAnalyze.addEventListener("click", inspectPhoto);
document.querySelector("#photo-yes").addEventListener("click", () => {
  if (!state.photoResult) {
    return;
  }
  if (state.photoResult.cropId) {
    state.selectedCropId = state.photoResult.cropId;
    cropPicker.value = state.selectedCropId;
    renderWatchStageOptions();
  }
  state.selectedSymptoms = new Set(state.photoResult.symptomIds);
  state.transcript = "";
  transcriptInput.value = "";
  photoConfirm.hidden = true;
  state.photoResult = null;
  updateSelection();
  photoMessage.textContent = state.selectedSymptoms.size
    ? "Confirmed. Check your local result."
    : "No clear symptoms were identified. Choose symptoms manually.";
});
document.querySelector("#photo-no").addEventListener("click", () => {
  state.photoResult = null;
  photoConfirm.hidden = true;
  photoInput.value = "";
  state.photoBlob = null;
  revokePhotoPreview();
  photoMessage.textContent = "Choose another photo to try again.";
  updatePhotoAvailability();
});

micButton.addEventListener("click", startVoiceInput);
transcriptInput.addEventListener("input", () => {
  state.transcript = transcriptInput.value.slice(0, 1000);
  if (transcriptInput.value.length > 1000) {
    transcriptInput.value = state.transcript;
  }
  updateResult();
});

function activateTab(tabName, focus = false) {
  state.activeTab = tabName;
  const watching = tabName === "watch";
  tabSymptoms.setAttribute("aria-selected", String(!watching));
  tabSymptoms.tabIndex = watching ? -1 : 0;
  tabWatch.setAttribute("aria-selected", String(watching));
  tabWatch.tabIndex = watching ? 0 : -1;
  diagnosePanel.hidden = watching;
  watchPanel.hidden = !watching;
  resultContent.hidden = watching;
  watchResult.hidden = !watching;
  if (watching) {
    cancelOnlineEnhancement();
    renderWatchGuidance();
  } else {
    updateResult();
  }
  if (focus) {
    (watching ? tabWatch : tabSymptoms).focus();
  }
}

function handleTabKeydown(event) {
  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(event.key)) {
    return;
  }
  event.preventDefault();
  let nextTab;
  if (event.key === "Home") {
    nextTab = "symptoms";
  } else if (event.key === "End") {
    nextTab = "watch";
  } else if (event.key === "ArrowLeft") {
    nextTab = event.currentTarget === tabWatch ? "symptoms" : "watch";
  } else {
    nextTab = event.currentTarget === tabSymptoms ? "watch" : "symptoms";
  }
  activateTab(nextTab, true);
}

tabSymptoms.addEventListener("click", () => activateTab("symptoms"));
tabWatch.addEventListener("click", () => activateTab("watch"));
tabSymptoms.addEventListener("keydown", handleTabKeydown);
tabWatch.addEventListener("keydown", handleTabKeydown);

watchStagePicker.addEventListener("change", () => {
  daysSinceSowing.value = "";
  state.selectedStageId = watchStagePicker.value;
  renderWatchGuidance();
  saveLastCheck();
  if (state.activeTab === "symptoms") {
    updateResult();
  }
});

daysSinceSowing.addEventListener("input", () => {
  const days = Number(daysSinceSowing.value);
  const guidance = daysSinceSowing.value
    ? state.stages.find((stage) =>
        stage.crop_ids.includes(state.selectedCropId) &&
        days >= stage.days_since_sowing.min &&
        days <= stage.days_since_sowing.max
      )
    : null;
  state.selectedStageId = guidance?.id ?? "";
  watchStagePicker.value = state.selectedStageId;
  renderWatchGuidance();
  saveLastCheck();
  if (state.activeTab === "symptoms") {
    updateResult();
  }
});

window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
updateNetworkStatus();

loadData().catch((error) => {
  cropPicker.disabled = true;
  clearSelection.disabled = true;
  setMessage(`Crop data could not be loaded: ${error.message}`, "error");
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {
    setMessage("Offline support could not be enabled. Online checks are still available.", "error");
  });
}
