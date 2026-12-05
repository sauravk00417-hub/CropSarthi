# Bihar Crop Helper

A lightweight crop-health helper built with plain HTML, CSS, and JavaScript for farmers using basic Android phones and patchy internet.

## Problem (Growing stage: crop health, pests and disease for Bihar farmers)

Farmers need a quick first step to describe visible crop problems, especially when connectivity or immediate expert advice is limited. This tool helps organize observations; it cannot confirm a diagnosis.

## Who it is for

Bihar farmers and community helpers using mobile phones, including people who benefit from large controls, short labels, and visual symptom choices. Interface text is English; Hindi is available as a speech-recognition language and for local keyword matching.

## What it does (3 features)

1. **Talk or tap:** Pick a crop, select symptom cards, or enter/edit a transcript. Speech recognition offers English (India), English (US), and Hindi (India).
2. **Photo check:** While online, take or upload a crop photo. The browser resizes it to about 1024 pixels and JPEG quality 0.7. Review and confirm the extracted observations before matching.
3. **What to watch now:** Choose a crop and growth stage or days since sowing to see an offline checklist and related problems to inspect.

## How it works (talk or tap, local matching first, Gemini only re-ranks provided candidates)

The local matcher runs first, scoring data-backed problems against selected symptoms, English/Hindi keyword hits, crop, and stage. It shows the local result without waiting for the network. If online, the app can send the transcript, selected symptoms, crop, and up to five local candidates to `/.netlify/functions/diagnose`. Gemini can only choose or re-rank those candidates, or respond unsure; it cannot introduce a new problem. The request times out after eight seconds and failure falls back to the local result.

Photo analysis is a separate online step. The function extracts structured observations; the farmer confirms them, then local matching runs again.

## Offline behaviour

After the app has loaded successfully once, the service worker caches the app shell, matcher, and `/data` files. Local symptom matching and stage guidance then work offline. Gemini and photo check require internet; photo controls are hidden with an offline explanation. Browser speech recognition is browser-dependent and may itself require internet, so tapping symptoms and typing remain the reliable offline options. The network badge reflects browser connectivity and cannot guarantee that every request will succeed.

## Safety

- Every result says: **“This is an AI guess, not confirmed.”** It is not a diagnosis.
- No pesticide brands or doses are provided. Consult a local Krishi Vigyan Kendra (KVK) for chemical decisions.
- Escalate uncertain or serious problems to a KVK or call the Kisan Call Centre at **1800-180-1551**.
- Photo observations and matching can be wrong. Check the plant in the field and seek local expert advice.

## Data sources and evidence levels

The current data files contain 8 symptom cards, 51 problem records, and 28 stage-guidance rows. Problem records carry source metadata and an evidence label: `documented_icar`, `documented_other`, or `needs_validation`. These labels describe the supplied data; they are not an independent review or a guarantee that guidance transfers to every local field. Review the linked sources and validate advice with Bihar agricultural experts before expanding use.

## Accessibility

The page declares English as its language, provides a skip link, labelled controls, keyboard-visible focus, live result/network announcements, and symptom toggle states. Controls are sized for touch, contrast is designed for WCAG AA, and reduced-motion preferences are respected. Labels stay short and visual symptom cards supplement text.

## Security

Gemini credentials are read only by the Netlify function through `GEMINI_API_KEY`; `GEMINI_MODEL` can select the model. The function accepts POST requests, applies request and text limits, validates inputs, and returns generic errors without logging user text or keys. Netlify response headers include a restrictive Content Security Policy and standard security headers. User-provided text is rendered as text, not HTML. Keep `.env` private; `.env.example` contains variable names with empty values only.

## Testing

Run the Node built-in matcher tests from the project root:

```sh
npm test
```

The tests cover symptom-only matching, English and Hindi keywords, crop filtering, empty low-confidence results, and urgency ordering. No test dependencies are installed.

## Setup and env vars

Requirements: Node.js 18 or newer. Tests need no install. For the Netlify function locally:

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` and optionally `GEMINI_MODEL`. The function defaults to `gemini-2.5-flash` when no model is configured.
2. Install the Netlify CLI if needed and run:

   ```sh
   npm install -g netlify-cli
   netlify dev
   ```

`netlify.toml` sets the site root and `netlify/functions` directory; there is no build step. Do not put credentials in client files or commit `.env`.

## Limitations and next steps

The data is not comprehensive or independently field-validated. Matching and image interpretation can be uncertain; speech support varies across browsers, and offline speech is not guaranteed. Add locally reviewed data and real phone/desktop screenshots after deployment. Test the live service in airplane mode and verify the function with the deployment's environment variables.

## Live demo link

**Pending:** no deployed Netlify URL has been confirmed yet. Connect the public repository to Netlify, configure the environment variables, and add the resulting URL here.

Repository: [github.com/sauravk00417-hub/CropSarthi](https://github.com/sauravk00417-hub/CropSarthi)

## LinkedIn post draft

```text
Built a lightweight crop-health helper for Bihar farmers using plain HTML, CSS, and JavaScript.
It matches field symptoms locally, so symptom checks and stage guidance work offline after the first load.
Farmers can optionally use voice input or confirm observations extracted from a crop photo.
Online AI suggestions can only re-rank supplied candidates, with clear uncertainty and KVK-first safety guidance.
Looking for feedback from farmers, agriculture experts, and Bihar's farming community.
```
