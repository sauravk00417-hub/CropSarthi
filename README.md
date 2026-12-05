# Bihar Crop Helper

A small, English-only crop-health helper for Bihar farmers using basic Android phones and unreliable internet. The interface uses large tap targets and short labels. It is a guide for field observations, not a confirmed diagnosis.

## The problem and users

Farmers may need a first step when crop damage appears but a reliable connection or immediate expert help is not available. This app helps farmers choose a crop, record visible symptoms, and get a short list of observations and safe next steps. It is designed for low-literacy use, but currently has English text only.

## How it works

- **Tap symptoms:** Choose a crop and any visible symptom cards. Local matching always runs first and ranks crop-specific problems using symptom, keyword, crop, and growth-stage matches.
- **Talk or type:** Optional browser speech recognition fills an editable English transcript. Local keyword matching uses it. Speech recognition support and connectivity vary by browser.
- **Optional online re-ranking:** When online, the app sends the transcript, selected symptoms, crop, and up to five local candidates to `/.netlify/functions/diagnose`. Gemini may select only from those candidates or return unsure. A failed or timed-out request leaves the local result in place.
- **Photo check:** When online, a selected image is resized in the browser to at most 1024 pixels on its longest side and encoded as JPEG at quality 0.7. The function returns structured observations (crop, plant part, visible symptom options, image quality, and confidence). The farmer must confirm before those symptoms are used for local matching. Photos are not saved to local storage.
- **What to watch now:** Choose a crop and growth stage, or enter days since sowing, for an offline checklist and related problems to inspect.

Every result is labelled **“This is an AI guess, not confirmed.”** A call button reaches the Kisan Call Centre at **1800-180-1551**.

## Offline behaviour

The service worker caches the app shell and seed JSON data. After the first successful load, the local symptom matcher and stage checklist work without a connection. Photo check and Gemini re-ranking need internet; photo controls are hidden while offline and the app explains why. Voice input is browser-dependent and may need internet. The Online/Offline badge reflects the browser's network status, which may not detect every failed request.

## Safety, limits, and data

- This app does not confirm a disease and must not replace local agricultural advice.
- It does not provide pesticide brands or doses. For chemical decisions, consult a local Krishi Vigyan Kendra (KVK).
- Call the Kisan Call Centre for support, especially if damage is spreading quickly or severe.
- The included seed data is deliberately small: four crops, eight symptom cards, six example problems, and three stage rows. It is not a complete or locally validated crop guide.
- Photo observations can be wrong or unclear. Review them before accepting; use tap matching if the photo check is unavailable.
- Gemini requests are made only by the serverless function. Never put an API key in browser code or commit it to the repository.
- Replacement files under `data/` must preserve the field shapes and cross-referenced IDs used by the app:
  - `crops.json`: `id`, `name.en`
  - `symptoms.json`: `id`, `emoji`, `name.en`, `keywords.en`
  - `problems.json`: `id`, `crop_ids`, `stage_ids`, `symptom_ids`, `keywords.en`, `name.en`, `field_look_for.en`, and `check_today`, `safe_steps`, `do_not` lists containing `{ "en": "..." }`
  - `stage_guidance.json`: `id`, `name.en`, `crop_ids`, `days_since_sowing.min/max`, `checklist`, and `inspect_problem_ids`
  - `escalation.json`: Kisan Call Centre name and phone, escalation guidance, and chemical-safety text

## Run locally

Requirements: Node.js 18 or newer and the Netlify CLI.

1. Clone the repository and open its directory.
2. Create a local `.env` file (it is ignored by Git):

   ```dotenv
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   ```

   `GEMINI_MODEL` is optional; the function defaults to `gemini-2.5-flash`. Do not share or commit `.env`.

3. Install or run the Netlify CLI and start the local site:

   ```sh
   npm install -g netlify-cli
   netlify dev
   ```

   Open the local URL printed by Netlify. Without an API key, local matching and stage guidance still work; online checks will be unavailable.

For a static-only preview, run `python -m http.server 8080` from the project directory and open `http://localhost:8080`. Static preview does not run the Netlify function.

## Deploy

`netlify.toml` configures the project root as the publish directory and `netlify/functions` as the functions directory; no build step is required. Connect the repository to Netlify, set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` in the site's environment-variable settings, then deploy. Keep the key server-side.

Source repository: [github.com/sauravk00417-hub/CropSarthi](https://github.com/sauravk00417-hub/CropSarthi). A Netlify site has not been created; after setting it up from the dashboard, add its deployed URL here.

## Screenshots

The app was checked in the integrated browser at phone and desktop widths, but screenshot files were not available to save into this workspace. Add committed captures such as `screenshots/phone.png` and `screenshots/desktop.png` after creating the Netlify site; do not use mockups as screenshots.

## LinkedIn draft

```text
Built a lightweight crop-health helper for Bihar farmers using plain HTML, CSS, and JavaScript.
It matches field symptoms locally, so the core check and stage guidance work offline after first load.
Farmers can optionally use voice input or confirm observations extracted from a crop photo.
Online AI suggestions are limited to supplied candidates, with clear uncertainty and KVK-first safety guidance.
Looking for feedback from farmers, agriculture experts, and Bihar's farming community.
```
