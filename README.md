# Split

Mobile-first PWA for splitting a shared shop bill: snap the bill, Gemini reads the items, tag each line to a person (or split it), and see exactly who owes the payer what. Splits are saved on the device.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in GEMINI_API_KEY 
npm run dev                  # http://localhost:3000
npm test                     # money / split / bill-check unit tests
```

No key yet? Use **Try a sample bill** or **enter lines by hand**: everything except scanning works without one.

## Deploy (Vercel)

1. Push this repo to GitHub.
2. vercel.com → Add New → Project → import the repo (framework: Next.js, no other settings).
3. Project → Settings → Environment Variables: add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`). Redeploy.
4. Open the site on your phone → browser menu → **Add to Home screen** to install it.

## How it's built

| Area | Where |
|---|---|
| Money: integer paise, exact allocation | `src/lib/money.ts` |
| Split engine (person / equal split / by units / discounts by share) | `src/lib/split.ts` |
| Bill check (grand total, item count, qty, line maths, suspect lines) | `src/lib/check.ts` |
| Model JSON schema, prompt, conversion | `src/lib/scan-schema.ts` |
| Server scan route (key stays server-side, same-site only, busy-model fallback, 1 retry on mismatch) | `src/app/api/scan/route.ts` |
| Storage (IndexedDB via Dexie behind `SplitRepository`) | `src/lib/db.ts` |
| Tab screens with bottom navigation (Home, Splits, People, Settings) | `src/app/(tabs)/*`, `src/components/HomePage.tsx`, `SplitsPage.tsx`, `PeoplePage.tsx`, `SettingsPage.tsx`, `BottomNav.tsx` |
| Split editor (people, bill, items, assign, summary; no bottom bar) | `src/components/editor/*` |
| Design tokens (light + dark colours, accent tones, gradients, glass button), shared UI | `src/app/globals.css`, `src/components/ui.tsx` |
| Light / Dark / Same as phone (set before first paint, no flash) | `src/lib/theme.ts`, `src/components/ThemeSync.tsx`, `src/app/layout.tsx` |
| Per-person bill picture for sharing (drawn on a canvas, sent through the phone's share menu) | `src/lib/share-image.ts`, `src/components/editor/ShareSheet.tsx` |
| People colours and 3D faces | `src/lib/colors.ts`, `public/3d/` |
| Test bill fixture | `src/lib/fixtures/dmart-bill.ts` |

### Rules worth knowing

- Amounts never touch floating point after parsing. Splits use largest-remainder allocation, so shares always add up to the bill to the paisa. When a line doesn't divide evenly, the odd paisa rotates between people line by line (deterministic).
- Line values on Indian bills already include GST; tax is never added again. Discounts, round-off and charges added on top are spread in proportion to what each person bought (changeable per line).
- Untagged lines are shown separately and not counted in anyone's total.

### Credits

3D faces and objects in `public/3d/` are [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT licence (resized to 256 px WebP).

### Adding accounts / cloud sync later

Screens only use the `SplitRepository` interface in `src/lib/db.ts`. A Supabase version implements the same interface and replaces `repo`; no UI changes needed.
