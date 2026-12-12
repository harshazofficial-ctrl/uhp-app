# UHP — Milestone 1 setup (step by step)

You need: your laptop, your iPhone, and about 45 minutes the first time.
Type the commands in a terminal (Windows: "Terminal" or "PowerShell"; Mac: "Terminal").

---

## Step 1 — Install the tools (one time only)

1. **Node.js (LTS)** — download from nodejs.org and install with default options.
2. **VS Code** — download from code.visualstudio.com (the code editor).
3. **Expo Go** — install from the App Store on your iPhone.

Check Node works:
```
node -v
```
You should see a version number like v22.x or v24.x.

---

## Step 2 — Create the Supabase project (backend)

1. Go to supabase.com → sign up (free) → **New project**.
2. Name: `uhp-dev`. Region: **South Asia (Mumbai)**. Choose a strong database password and save it somewhere safe.
3. Wait ~2 minutes for it to start.
4. Open **Project Settings → API** (may be called "API Keys"). Keep this page open — you need the **Project URL** and the **public key** (named "anon" or "publishable").
5. For easy testing: **Authentication → Sign In / Providers → Email** → turn OFF "Confirm email".
   (Turn it back ON before real users join.)

---

## Step 3 — Create the app project

In the terminal, go to the folder where you keep projects (for example Documents), then run:

```
npx create-expo-app@latest uhp --template blank-typescript
cd uhp
npx expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar @expo/vector-icons @supabase/supabase-js @react-native-async-storage/async-storage react-native-url-polyfill
```

`npx expo install` picks the versions that match your Expo version, so nothing clashes.

---

## Step 4 — Two small edits

Open the `uhp` folder in VS Code (File → Open Folder).

**a) package.json** — find the line starting with `"main"` and change it to:
```
"main": "expo-router/entry",
```

**b) app.json** — inside `"expo": { ... }` add these three lines (and change `userInterfaceStyle` if it already exists):
```
"scheme": "uhp",
"userInterfaceStyle": "light",
"plugins": ["expo-router"],
```
If a `"plugins"` list already exists, just add `"expo-router"` into it.

**c) Delete** the files `App.tsx` and `index.ts` from the project folder (Expo Router replaces them).

---

## Step 5 — Add the UHP code

Unzip `uhp-milestone-1.zip`. Copy these into your `uhp` project folder (next to package.json):

- `app/` folder
- `src/` folder
- `docs/` folder
- `.env.example` file

Then make a copy of `.env.example`, name the copy exactly `.env`, and paste in your Supabase
**Project URL** and **public key** from Step 2.

> `.env` holds your keys. Never share it or upload it to GitHub. (The template's `.gitignore`
> already ignores `.env*.local`; add a line `.env` to `.gitignore` to be safe.)

---

## Step 6 — Run it on your iPhone

```
npx expo start -c
```

A QR code appears. Open the iPhone **Camera**, point at the QR code, tap the banner → it opens in
Expo Go. (Laptop and iPhone must be on the same Wi-Fi. If it doesn't connect, stop with Ctrl+C and run
`npx expo start -c --tunnel`.)

Every time you save a file, the app on your phone updates instantly.

---

## Step 7 — Test (tick these off in docs/PROGRESS.md)

1. Create an account with your name → you land on Home with your greeting.
2. Tap all 5 tabs and the teal **+** button.
3. Tap a row marked "Soon · M3" → a "Coming soon" message appears.
4. Profile → Sign out → you are back on sign-in.
5. Sign in with a wrong password → friendly error message.

---

## If something goes wrong

Copy the **full red error text** (from the phone or the terminal) and paste it into the chat with
Claude. Common fixes:

| Problem | Fix |
| --- | --- |
| "Supabase settings are missing" | `.env` is missing or misnamed; then restart with `npx expo start -c` |
| QR code won't connect | Use `npx expo start -c --tunnel` |
| "Unable to resolve module ..." | Re-run the `npx expo install ...` line from Step 3 |
| Blank white screen | Check `"main": "expo-router/entry"` in package.json and that App.tsx is deleted |
