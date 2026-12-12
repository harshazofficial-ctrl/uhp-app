# UHP web demo (branch `web-demo`)

A browser version of UHP for the Roy Studios website. It runs with **sample data only**:
`EXPO_PUBLIC_DEMO=1` swaps Supabase for an in-memory backend (`src/lib/demo.ts`),
so no real account, database, storage or AI is used and nothing is saved.

- Build: `npm run build:demo` → static site in `dist/`
- Hosted on Cloudflare Pages (build command `npm run build:demo`, output `dist`)
- Phone-only features (notifications, Face ID lock, photo-library import) are off on the web.

The real app (main branch) is unchanged: without `EXPO_PUBLIC_DEMO` it uses Supabase as before.
