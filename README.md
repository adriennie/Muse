# 📓 Muse

**Plan softly, live beautifully.**

Muse is a personal grid-journal planner for Mac and iPhone. It combines a monthly calendar, weekly planning, habit and mood tracking, and a scrapbook-style journal, all on cosy grid paper with handwriting fonts.

It's a Progressive Web App (PWA): it runs in the browser, works offline and can be added to the iPhone home screen, so there's no App Store.

> Built for one person. Everything is saved on your device and works without an internet connection. Syncing between Mac and iPhone is planned (see [Roadmap](#-roadmap)).

---

## ✨ Features

### 📅 Month
- A grid-paper calendar with week numbers down the side. Click a week number to open that week's journal page.
- JAN–DEC tabs and a strip of day numbers along the top for jumping around.
- To-dos, notes, mood and a **photo of the day** inside each day's square.
- **Plans**: bars that stretch across several days, like a trip or exam week. There are six looks (Marker, Puff, Ribbon, Wave, Dotted, Thin line) and nine colours. Drag across days to create one.
- **✦ Decorate**: put stickers, emoji, photos, washi tape and text right on the calendar and the Notes box.
- A sidebar with Monthly focus, Top priorities, this month's goal steps, a to-do list, notes and mini calendars.
- A habit tracker grid for the whole month.

### 🗓️ Week
- Seven day cards with to-dos, notes, mood, plans and a photo thumbnail.
- Weekly goal, priorities, to-do list, habits and a mini calendar.
- **Carry-over**: last week's unfinished to-dos can be moved into this week with one tap.

### 📔 Journal
- Every week gets its own journal page, and you can add free pages anywhere.
- A free-form canvas for text, photos, stickers, emoji and washi tape. Move, resize and rotate anything.
- **Portrait or landscape** pages, with grid, dotted, lined or plain paper.
- **Effects**: photo filters, outlines, glow, shadows, text effects and opacity.
- **Sticker maker** that removes backgrounds on your device, so nothing is uploaded.
- Paste images and text straight from the clipboard.

### 📊 Year and tracking
- **Goals** (New Year resolutions) with steps planned by month, linked to-dos, or check-ins towards a target such as "Read 24 books".
- **Year in pixels**: one square per day, coloured by mood.
- **Habits**: your own habits, with ticks, totals and 🔥 streaks.

### 🛠️ Everyday
- **Recurring to-dos**: daily, on chosen weekdays, monthly or yearly. Each occurrence can be checked off or edited on its own.
- **Search** across to-dos, plans, notes, journal text, goals and habits.
- **Undo and redo** for every change, and everything saves as you go.
- Week start (Monday or Sunday), Google handwriting and serif fonts, and colour themes.

### 💻 Made for MacBook and iPhone
- **MacBook Air and Pro**: the month and week pages each fit on one screen, and journal pages fit the window.
- **iPhone**: a compact calendar, bottom tab bar, bottom sheets and swiping between months and weeks.

---

## 🚀 Getting started

You'll need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open **http://localhost:5173** on your Mac.

### Open it on your iPhone

The dev server is also shared on your local network. With your iPhone on the same Wi-Fi, open the **Network** address that `npm run dev` prints in the terminal, for example `http://192.168.1.20:5173`.

> Data is stored in each browser separately, so your Mac and iPhone each keep their own copy until sync arrives.

### Build for production

```bash
npm run build
```

```bash
npm run preview
```

The finished app is in `dist/`, ready to host on any static host (Vercel, Netlify, GitHub Pages).

---

## ⌨️ Keyboard shortcuts (Mac)

| Keys | Action |
| --- | --- |
| `⌘K` or `/` | Search |
| `⌘Z` / `⇧⌘Z` | Undo / redo |
| `←` `→` | Previous / next month, week or page |
| `T` | Jump to today |
| `⌘V` | Paste an image or text onto a journal page |
| `Delete` | Remove the selected journal item |
| Arrow keys (with an item selected) | Nudge it (hold `⇧` for bigger steps) |
| `Esc` | Close a sheet or deselect |

---

## 🧱 Tech stack

| Part | Choice |
| --- | --- |
| App | React 18, TypeScript, Vite 6 |
| Storage | IndexedDB through [Dexie](https://dexie.org), offline-first |
| Dates | date-fns |
| Drag and drop | dnd-kit |
| Installable app | vite-plugin-pwa |
| Styling | Plain CSS with theme colour variables |
| Fonts | Google Fonts |

### Project layout

```
src/
├── App.tsx            app shell, top bar, routes (#/month, #/week, #/journal, #/year)
├── db.ts              database tables and types (Dexie)
├── history.ts         undo / redo for every change
├── actions.ts         to-dos, notes and settings
├── recurrence.ts      repeating to-dos
├── journal.ts         journal pages and canvas items
├── plans.ts           multi-day plans and how they stack
├── tracking.ts        habits, moods and goals
├── images.ts          photos, paste and background removal
├── effects.ts         filters and text effects
├── themes.ts          colour themes
├── fonts.ts           font list
├── styles.css         all styles, including the iPhone and MacBook layouts
└── components/        MonthView, WeekView, JournalView, YearView, Canvas, sheets…
```

### How data is kept
- Every change goes through `mutate()` in `history.ts`. It saves to IndexedDB and records an undo step. Any new table must be added to `TABLES` in `db.ts`.
- Weeks are stored under their **Monday's date**, so switching the week start keeps everything in place.
- Journal pages are 1000 × 1400 units (portrait) or 1400 × 1000 (landscape) and scale to the screen, so a page looks the same on every device.
- Decorations on the month page are stored relative to the calendar's size, so a sticker on the 6th stays on the 6th on Mac and iPhone.

---

## 🗺️ Roadmap

- [x] **Phase 1, Foundation**: month and week views, to-dos, recurring to-dos, carry-over, fonts, undo, offline storage
- [x] **Phase 2, Journal**: weekly and free pages, canvas, stickers, washi tape, paste, photo of the day, effects
- [x] **Phase 3, Tracking**: habits, mood and Year in pixels, goals, search
- [x] **Extras**: plans across days, month decorating, MacBook full-screen layout, landscape journal pages
- [ ] **Phase 4, Sync and security**: Supabase login, Mac ↔ iPhone sync, Face ID / passkey lock, backup export and import, iPhone home-screen install
- [ ] **Phase 5, Calendar and themes**: selective Apple Calendar export (private feed), custom colour schemes

The full plan lives in Notion.

---

## 🎨 Design note

All designs, icons and decorations in Muse are original. Planner layouts that inspired it are used as inspiration only, not copied.

---

<sub>A personal project. Made with ☕ and grid paper.</sub>
