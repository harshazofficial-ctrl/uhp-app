# UHP — Progress log

Target: iPhone first (tested with Expo Go). Stack: Expo SDK 58 + React Native + TypeScript, Supabase (Mumbai, project `uhp-dev`).

How to run: `cd $HOME\Documents\uhp` then `npx.cmd expo start --tunnel`, scan the QR code with the iPhone camera.

## Milestone 1 — Foundation ✅ (tested on iPhone, 9 Dec 2026)

- Design system (`src/design/tokens.ts`) and shared components
- Supabase client with environment variables (`.env`, never committed)
- Sign up / sign in / forgot password / sign out; session kept between launches
- Route guard; 5-tab navigation + floating "+" Add sheet; Home dashboard with honest "No data yet" tiles
- All checks passed on device

## Milestone 2 — Database and security ✅ (tested on iPhone, 9 Dec 2026)

Database (`supabase/migrations/0001_profiles_consents_history.sql`, run in Supabase on 9 Dec 2026):
- `profiles` (auto-created on sign-up by trigger; existing account back-filled)
- `consents` (terms_privacy required; ai_processing, reminders optional; versioned `v1`)
- `medical_conditions` (condition, allergy, surgery, family_history, hospitalisation)
- Row-Level Security on every table: users can only read/write their own rows
- Signed-out visitors (anon) have no table access
- Security test (`supabase/tests/rls_isolation_test.sql`): 6/6 passed

App:
- `ProfileProvider` loads profile, consents and medical history for the signed-in user
- Consent screen after sign-in (must accept terms; AI + reminders optional)
- Profile → Personal information (name, date of birth, gender, blood group, height, weight, phone)
- Profile → Medical history (add / remove conditions, allergies, surgeries, family history, hospital stays)
- Profile → Emergency Card (blood group, allergies, ongoing conditions, notes/medicines, contact + Call button)
- Profile → Privacy and consent (change optional consents)
- Home shows "Set up your Emergency Card" until blood group + contact are added
- Friendlier error messages (no technical text such as "Invalid API key")

Test checklist for Milestone 2:
- [ ] Reopen app → consent screen appears; Continue is disabled until terms are on
- [ ] Accept → Home opens with "Set up your Emergency Card"
- [ ] Personal information: save date of birth + blood group; wrong date format shows an error
- [ ] Medical history: add an allergy (severe) and a condition; remove one
- [ ] Emergency Card shows name, age, blood group (red), allergies, conditions
- [ ] Edit contact + notes; "Call" button opens the phone dialler
- [ ] Privacy: toggle AI document reading off/on; it stays after closing the app
- [ ] Sign out and in again: data is still there

## Milestone 3 — Health records ✅ (tested on iPhone, 9 Dec 2026)

Database (`supabase/migrations/0002_documents_storage.sql`, run in Supabase on 9 Dec 2026):
- `documents` table (category, title, date, hospital/clinic/lab, doctor, department, notes, file info, status) with RLS
- Private storage bucket `documents` (20 MB limit; JPG, PNG, HEIC, PDF only)
- Files stored at `<user id>/<document id>/<file>`; storage policies allow only your own folder
- Database check: a record's file path must be inside its owner's folder

App:
- New packages: expo-image-picker, expo-document-picker, expo-web-browser
- "+" sheet: Take a photo · Choose from photos · Choose a PDF or file
- Add details screen (type, name, date, hospital, doctor, department, notes) → upload → saved
- My Health: search, filter by type, newest-first list grouped by month
- Record screen: photo preview / open PDF (5-minute private link), edit details, delete (file + record)
- Home: "Recently added" shows the latest 3 records
- iPhone permission messages for camera and photos (app.json)
- Install note: use `npm.cmd install --legacy-peer-deps` (react-dom 19.3.1 vs react 19.3.0 peer mismatch, web-only)

Test checklist for Milestone 3:
- [ ] Take a photo of a test document → add details → it opens on its record screen
- [ ] Choose a PDF from Files → "Tap to open" shows the PDF
- [ ] My Health lists both; search by doctor name finds it; type filter works
- [ ] Edit a record's name → change shows in the list
- [ ] Delete a record → gone from the list
- [ ] Home shows "Recently added"

## Milestone 4 — AI document scanner ✅ code delivered (awaiting device test)

Server:
- Edge Function `process-document` (source: `supabase/functions/process-document/index.ts`), deployed 9 Dec 2026
  - Claude API (`claude-sonnet-5-5`, override with secret `AI_MODEL`); provider interface for swapping later
  - Uses the caller's session → RLS on every query; checks AI consent; 25 scans/user/day; never logs content
  - "Verify JWT with legacy secret" OFF (function verifies the user itself via auth.getUser)
- Fix (9 Dec): newer models always think, so forced tool_choice is rejected → uses tool_choice "auto", max_tokens 16000
- Secret `AI_MODEL` = set by Harshavardhan (currently Haiku 4.5); remove it to use the default claude-sonnet-5-5
- Secret `ANTHROPIC_API_KEY` set in Supabase (by Harshavardhan; never in the app or repo)
- Stray function `smart-endpointprocess-document` (naming slip) was deleted on 9 Dec 2026; only `process-document` remains

Database (`supabase/migrations/0003_ai_extractions.sql`, run 9 Dec 2026):
- `ai_extractions` (drafts, status needs_review / confirmed / discarded)
- `prescription_items`, `lab_results` (only values the user confirmed)
- `confirm_extraction()` — saves confirmed values in one all-or-nothing step with the user's own rights

App:
- Record screen: "Read with AI" (respects consent), "Review scan" when a draft is waiting
- Review screen: AI banner + reading quality, warnings, name-mismatch warning, view original,
  editable details / medicines / test results, add or remove rows, "I have checked" tick required
- Record screen shows confirmed medicines and test results, marked "Checked by you"; out-of-range shown in amber

Test checklist for Milestone 4:
- [ ] Upload a clear photo of a prescription or lab report (a sample/old one is fine)
- [ ] Tap "Read with AI" → review screen opens within ~40 s
- [ ] Edit one value, remove one row, tick the box, Confirm → record shows "Checked by you" values
- [ ] Turn AI reading off in Privacy → "Read with AI" explains it is switched off
- [ ] Discard a scan → nothing saved, record unchanged

## Milestone 4B — Find documents in photos + bulk import ✅ tested on iPhone (9 Dec)

Server:
- Migration `0004_gallery_import.sql` (run 9 Dec): consent `gallery_scan`; documents.source / source_ref
  (unique per user → no duplicate imports); `ai_usage` counter (numbers only)
- Edge Function `classify-previews` (deployed 9 Dec): batches of 20 previews (384 px) → Claude Haiku
  (`CLASSIFY_MODEL` secret to override); gallery_scan consent required; 3,000 previews/user/day;
  previews never stored or logged; legacy JWT check OFF (verifies user in code)

App:
- New packages: expo-media-library, expo-image-manipulator
- Note: SDK 58 media-library's classic API lives at `expo-media-library/legacy` (root import throws at runtime)
- "+" sheet → "Find documents with AI": Scan my photos with AI · Import many files
- Gallery scan: scope (3 months / 1 year / 2 years / all; photos / screenshots), consent switch, live progress,
  stop anytime, results grid with type filters, likely matches pre-selected, Import selected / Import all
- Import many files: up to 50 PDFs/images (e.g. WhatsApp files saved to Files)
- After import: "Read N with AI" (max 25/day) → drafts → Review queue (`/records/queue`), banner in My Health
- All photos now shrunk to ≤2000 px JPEG before upload (fixes 5 MB AI limit; converts HEIC)
- Privacy screen: "Find documents in my photos" switch
- Limits (iPhone rules): WhatsApp chats not readable by any app; iCloud-only photos skipped
- Before App Store build: add expo-media-library config plugin with photo permission text to app.json

Test checklist for Milestone 4B:
- [ ] + → Scan my photos with AI → allow consent + Full Access → scan "Last 3 months"
- [ ] Matches appear in grid; deselect one; Import selected
- [ ] "Read N with AI" → Review now → confirm one from the queue
- [ ] Import many files: pick 2–3 PDFs → imported
- [ ] Re-scan: already-imported photos are not shown again

## Milestone 5 — Medications and reminders ✅ tested on iPhone (9 Dec)

Server:
- Migration `0005_medications.sql`: medications (name, strength, form, dose, instructions, times "HH:MM",
  days 1=Sun…7=Sat or every day, start/end date, as-needed, reminders on/off, active/paused/stopped,
  link to prescription item + document) and dose_logs (taken / skipped, one per dose). Times and dates are
  LOCAL clock values so UK ↔ India travel keeps "8 am" as 8 am. RLS + explicit grants.

App:
- New package: expo-notifications (local notifications work in Expo Go; no server, no internet needed)
- Medicines screen (`/meds`): today's doses with Taken / Skip / Undo, "not marked yet" after 1 hour,
  only-when-needed medicines ("I took a dose now"), medicine list, paused/stopped list,
  reminder permission banner, "Hide medicine names" lock-screen privacy switch
- Add / edit form: preset times (Morning 8:00, Afternoon 14:00, Evening 18:00, Night 21:00) + custom times,
  every day / some days / only when needed, start date, duration chips → end date
- Add from my prescriptions: confirmed AI-read medicines, pre-filled; "1-0-1", OD/BD/TDS/QID, HS, SOS,
  "5 days / 2 weeks / 1 month" turned into SUGGESTED times and end date, clearly marked to check
- Medicine details: schedule, last 7 days (taken / skipped / not marked — counts only real logs), history,
  Edit, Pause/Resume, Stop, Delete (confirmed; deletes history)
- Reminders: rescheduled from the server list on every change and app open; ongoing → repeating daily/weekly,
  courses with an end date → one-off reminders for the next 7 days (topped up on app open); max 60
  (iPhone limit 64); all removed on sign-out; tapping a reminder opens Medicines
- Home: "Medications today" tile (x of y taken), "Medicines still to take today" with Taken / Skip;
  Quick action "Add medication" live. Track tab: Medicines row. Record page: "Add to my medicines"
- app.json: expo-media-library + expo-notifications plugins (for the App Store build later)

Known limits:
- Reminders live on the phone that set them; another phone sets its own when UHP is opened there
- Taken / Skip buttons inside the notification itself need a development build (later milestone)

Test checklist for Milestone 5:
- [ ] Add medicine manually with a time 2–3 minutes from now → allow notifications → reminder arrives
- [ ] Tap the reminder → Medicines opens → mark Taken → Home tile shows "1 of N taken"
- [ ] Undo, Skip, Pause / Resume, Edit times
- [ ] Add from my prescriptions → suggestions shown → save
- [ ] "Hide medicine names" → next reminder shows no name
- [ ] Delete a medicine → its reminders stop

## Milestone 6 — Health tracking + timeline ✅ tested on iPhone (9 Dec)

Server:
- Migration `0006_tracking_timeline.sql`: measurements (weight, BP, heart rate, glucose mg/dL or mmol/L, SpO₂,
  temperature °C/°F, water, steps, sleep, exercise; value checks per unit; local_date for daily totals across time
  zones; source = manual now, device later), timeline_events (appointment, vaccination, test, hospital visit,
  diagnosis, surgery, other — future dates allowed), profiles.water_goal_ml (default 2 L). RLS + explicit grants.

App:
- New package: react-native-svg (charts)
- Track tab: water card with +150/+250/+500 ml one-tap, latest value of every metric, "Log a measurement",
  links to Medicines and Timeline. All values labelled "entered by you".
- Log form: per-metric fields (BP top/bottom, sleep h+min), unit choice remembered (glucose, temperature),
  context (fasting / resting / exercise type…), date + time (no future), note
- Metric page: Week / Month / Year chart (line for readings, bars for daily totals, BP two lines), average /
  lowest / highest for the period, BMI (WHO ranges + South Asian cut-off note), entries list with delete
- Water page: progress, custom amount, today's entries (tap to remove), daily goal 1.5–3.5 L, reminders every
  2 h 9:00–21:00 (local notifications), water history chart
- Safety notes only for clearly out-of-range readings (BP ≥180/120 or <90/60, glucose <54 / <70 / >300 mg/dL,
  SpO₂ <90 / <94, temperature ≥40 / <35 °C, heart rate >120 / <40) — shown after saving and flagged in history;
  always "UHP does not diagnose"
- Timeline: records, medicines (started / finished), readings, health history and added events; month groups,
  filters, "Coming up" for future appointments, tap to open the source; add / delete events
- Edit: tap any measurement, water entry or timeline event → Edit / Delete (same form, pre-filled)
- Home: Steps, Sleep, Water, Heart rate tiles show real values; "Log vitals" live. My Health: Timeline live.
  + menu: Vitals live. Weight entries keep profile weight up to date.

Known limits:
- Steps / sleep are typed in by hand for now; Apple Health import needs a development build (Phase 7)
- Food tracking is Milestone 9

Test checklist for Milestone 6:
- [ ] Track → +250 ml → water card updates; Home water tile matches
- [ ] Log blood pressure 128/82 → Blood pressure page shows it on the chart
- [ ] Log glucose in mmol/L → shown correctly; switch "Show in" mg/dL
- [ ] Log weight → BMI appears (needs height in Personal information)
- [ ] Log BP 185/110 → safety note appears; entry flagged in the list
- [ ] Timeline shows records, medicines, readings; add an appointment next week → under "Coming up"
- [ ] Water reminders on → 7 reminders set; tap one → Water page opens

## Milestone 7 — Launch readiness ✅ tested on iPhone (9 Dec)

Server:
- Edge Function `delete-account` (deployed 9 Dec): verifies the caller from their token, requires "DELETE",
  removes all files in the caller's storage folder, then deletes the account; every table cascades
  (checked: all 12 tables reference auth.users ON DELETE CASCADE). Legacy JWT check OFF (verifies in code).
- Security check `supabase/tests/rls_full_check.sql` (run 9 Dec): 40 / 40 PASS — RLS on all 12 tables,
  no signed-out access, private file store, stranger sees 0 rows / 0 files, stranger cannot write for another user.

App:
- New packages: expo-file-system, expo-sharing, expo-print, expo-local-authentication
- Export my data: PDF health summary (profile, history, current medicines, latest + recent readings, checked lab
  results, events, document list; labelled "not a clinical record") and complete JSON data file; built on the
  phone and opened in the share sheet. Document files not included (open each record).
- Delete account: what will be deleted, "Export first", password re-check, type DELETE, final confirm; then clears
  reminders, app lock and UHP settings on the phone and signs out.
- App lock: Face ID / Touch ID / passcode, lock immediately / after 1 min / 5 min, screen hidden in app switcher
- Privacy screen: plain-language "How your information is handled" (storage in Mumbai, AI only on request and not
  used for training, phone-only settings, export/delete), links to App lock / Export / Delete
- Crash screen (ErrorBoundary): calm "Something went wrong — try again" instead of a red screen
- Profile: App lock, Export my data, Delete account live; version v0.7
- app.json: expo-local-authentication plugin with Face ID permission text (for the App Store build)

Still to do before App Store (M10): app icon + splash screen, development build (also unlocks Apple Health,
notification action buttons), privacy policy web page, App Store listing.

Test checklist for Milestone 7:
- [ ] Profile → App lock → on → close and reopen UHP → Face ID asked
- [ ] App switcher shows the UHP cover, not your data
- [ ] Export my data → PDF summary → share sheet → save to Files and open it
- [ ] Export my data → data file → share sheet works
- [ ] Delete account (with a TEST account only): password + DELETE → signed out; signing in again fails

## Milestone 8 — Insights ✅ code delivered (awaiting device test)

Server:
- Migration `0007_insights.sql` (run 9 Dec): lab_explanations (saved AI explanation per test, replaced when a newer
  result exists; RLS), ai_usage kinds 'lab_explain' and 'summary'
- Edge Function `health-explain` (deployed 9 Dec): mode "lab" (all confirmed results for one test → 6-part
  explanation) and mode "summary" (calculated facts → short summary). Requires ai_processing consent; 40 AI
  explanations per user per day; never diagnoses / changes treatment; server safety net: out-of-range results are
  never "routine". Model: INSIGHTS_MODEL secret, else AI_MODEL, else claude-sonnet-5-5. Legacy JWT check OFF.

App:
- Insights tab: "From your entries" (calculated on the phone, not AI) — medicines taken 7 / 30 days, blood
  pressure / glucose (fasting when available) vs the 2 weeks before, weight change over 30 days, heart rate and
  oxygen averages, sleep length and regularity, steps vs last week, exercise minutes, water goal days. Each card
  says what it is based on; needs at least 2 entries; neutral wording (higher / lower, never better / worse).
- Lab tests list: tests over time, latest value, change since previous result, "outside lab range"
- Lab test page (`/labs/<test>`): every checked result (tap → original report), chart when comparable, and the
  6-part AI explanation (what it measures · your result · the lab's range · comparison · simple words · questions
  for your doctor) with labels: Checked by you / AI explanation / General information, plus an attention card
- "Summarise with AI": only calculated facts are sent (not documents); attention card + doctor questions
- Report page: lab rows open the lab test page. Privacy text updated for the new AI uses.
- Design tokens: successSoft, warningSoft, criticalSoft

Test checklist for Milestone 8:
- [ ] Insights tab shows cards from your readings / medicines (needs 2+ entries)
- [ ] Lab tests list appears after confirming a lab report with AI
- [ ] Open a test → Explain with AI → 6 labelled sections; reopen → loads instantly (saved)
- [ ] Summarise with AI → summary, attention card, questions
- [ ] Turn off "AI document reading" → Explain shows the friendly consent message

## Nearby care (map) — code delivered (needs Google key + device test)

Server:
- Migration `0008_places.sql` (run 9 Dec): ai_usage kind 'places_search' (daily limit)
- Edge Function `places-search` (deployed 9 Dec): Google Places API (New) Text Search (hospital / doctor +
  specialty / pharmacy / diagnostic lab), ranked by distance within ~10 km, open-now filter; returns a Google
  Static Map (numbered pins 1–9, A–K + "you are here") as an image. Key stays on the server (secret
  GOOGLE_MAPS_API_KEY). 60 searches / user / day. Location rounded to ~100 m, never stored or logged; results not
  cached (Google terms). Legacy JWT check OFF.
- Google rule: Places results shown on a map must be on a Google map → Static Map now (works in Expo Go);
  interactive Google map (react-native-maps PROVIDER_GOOGLE + iOS Maps SDK key) after the development build.

App:
- New package: expo-location
- Nearby care screen (`/nearby`): emergency call buttons (112 India, 108 ambulance, 999 UK), Hospitals /
  Specialists (19 types) / Pharmacies / Labs, optional name, open now, map + numbered list with type, distance,
  address, open/closed, Google rating, Call, Directions (opens Google Maps). "Not an endorsement" note.
- Entry points: Home quick action and My Health → "Find care nearby"
- Privacy screen: Google Maps Platform notice + link to Google Privacy Policy (required by Google)

Setup still needed (Harshavardhan):
- Google Cloud project with billing → enable "Places API (New)" and "Maps Static API" → create API key restricted
  to those two APIs → add Supabase secret GOOGLE_MAPS_API_KEY

## Later
Gate: closed beta · M9 Lifestyle + languages · M10 App Store launch
