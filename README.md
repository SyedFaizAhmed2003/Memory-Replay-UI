# Memory Replay UI

A vanilla JavaScript web app that records user interactions in the browser and visually replays them later as an animated session timeline.

This project is inspired by behavior analytics tools like Hotjar or FullStory, but implemented as a lightweight front-end prototype. Instead of recording a video, it captures structured browser events such as clicks, cursor movement, typing, toggles, and scrolling, then reconstructs the session inside the UI.

---

## 💎 Premium UI & Aesthetics

The interface features a completely overhauled, high-end design:

- **Obsidian Dark Mode:** A deep, vibrant dark aesthetic with customized CSS variables (`--bg: #0a0f1a`, `--panel: rgba(15, 23, 42, 0.6)`) provides a sleek workspace.  
- **Glassmorphism:** Control panels utilize frosted glass effects (`backdrop-filter: blur(16px)`), making the UI feel lightweight and modern.  
- **Premium Typography:** Integrated the **Outfit** font for a sharper, more geometric visual hierarchy.  
- **Micro-animations:** Smooth cubic-bezier transitions are applied to button hover states, timeline markers, and event logs. The replay cursor and click rings feature polished "glow" animations during interaction.  

---

## ✨ Highlights

- Records user clicks inside a tracked demo workspace  
- Samples cursor movement and replays it with an animated glowing cursor  
- Captures text input, checkbox toggles, and scroll position  
- Stores recorded sessions in localStorage  
- Replays interactions in order using their original timestamps  
- Displays a visual timeline with interactive event markers  
- Shows a live event stream for captured actions  
- Includes a dependency-free Node dev server  
- Includes a headless browser smoke test  

---

## 🔄 Demo Flow

1. Click **Record**  
2. Interact with the tracked workspace on the right side of the page  
3. Click buttons, type in fields, toggle switches, and scroll the activity area  
4. Click **Stop**  
5. Click **Replay** to watch the session reconstruct visually  

The replay includes cursor movement, click pulse effects, target highlighting, restored form values, scroll restoration, and timeline progress.

---

## 🛠️ Tech Stack

- HTML5  
- CSS3 (Variables, Animations, Flexbox/Grid, Glassmorphism)  
- Vanilla JavaScript  
- Browser Event APIs  
- localStorage  
- Node.js built-in HTTP server  

No front-end framework is required.

---

## 💡 Why This Project Is Interesting

Most beginner front-end projects focus on CRUD apps, landing pages, or simple dashboards. This project demonstrates deeper browser knowledge:

- DOM event tracking  
- Event delegation  
- Timestamp-based replay logic  
- Pointer coordinate mapping  
- UI state reconstruction  
- Local session persistence  
- Timeline rendering  
- Browser automation testing  

---

## 🚀 Getting Started

### Prerequisites

Install Node.js if you want to use the local dev server or run the smoke test.

Recommended:
- Node.js 18 or newer  
- npm  

The app itself is plain HTML, CSS, and JavaScript, so it can also be opened directly in a browser.

---

### Installation

Clone the repository:

```bash
git clone https://github.com/your-username/memory-replay-ui.git
cd memory-replay-ui
```

Install packages:

```bash
npm install
```

This project has no external dependencies, so installation should be fast and should not create a large `node_modules` folder.

---

### Run Locally

Start the local server:

```bash
npm run dev
```

Open the app:

```
http://127.0.0.1:5173
```

*(If configured differently, check your console output, e.g. http://127.0.0.1:8080)*

You can also use:

```bash
npm start
```

---

## 🧪 Testing

Run the smoke test:

```bash
npm test
```

The smoke test launches a headless Chromium-based browser through the Chrome DevTools Protocol, performs a sample recording flow, and verifies that the app can capture and replay:

- Click events  
- Input events  
- Pointer movement  
- Scroll events  

Expected result:

```json
{
  "ok": true,
  "exceptions": 0
}
```

---

## 📂 Project Structure

```text
.
├── index.html       # Main app markup
├── styles.css       # Premium dark mode styling, glassmorphism, and animations
├── app.js           # Recorder, persistence, timeline, and replay logic
├── server.js        # Dependency-free local Node server
├── smoke-test.js    # Headless browser smoke test
├── package.json     # npm scripts
└── README.md
```

---

## ⚙️ How It Works

### Recording

When recording starts, the app clears the current session and begins collecting browser events from the tracked demo surface.

Captured event types include:

- pointer (cursor movement)  
- click (button, card, chip, navigation interactions)  
- input (text fields and textareas)  
- toggle (checkbox state changes)  
- scroll (scrollable panels)  

Each event is stored with:

- Event type  
- Timestamp relative to recording start  
- Pointer position inside the stage  
- Target metadata  
- Value or state data when relevant  

---

### Persistence

The recorded session is saved to localStorage under:

```text
memoryReplay.session.v1
```

This allows the latest recording to survive a page refresh.

---

### Replay

During replay, the app sorts events by timestamp and schedules each event using its original timing.

The replay system:

- Moves the animated cursor  
- Pulses click locations  
- Highlights interacted elements  
- Restores form values  
- Restores checkbox states  
- Recreates selected navigation and filter states  
- Restores scroll positions  
- Advances the timeline playhead  

---

## 📄 Key Files

### `app.js`

Contains the main application logic:

- Recorder state management  
- Event capture  
- LocalStorage persistence  
- Timeline rendering  
- Replay scheduling  
- Cursor and click animations  
- Form and scroll restoration  

---

### `styles.css`

Contains the full interface design:

- Premium dark mode color palette  
- Glassmorphic control panels  
- Dashboard layout and recorder controls  
- Event log and timeline track  
- Demo workspace styling  
- Replay cursor and click pulse animation  

---

### `smoke-test.js`

Runs an automated browser-level test without requiring Playwright, Puppeteer, or any external testing library.

It uses:

- Node.js built-in HTTP server  
- A local Chrome or Edge installation  
- Chrome DevTools Protocol over WebSocket  

---

## 💻 Available Scripts

```bash
npm run dev
```

Starts the local server at http://127.0.0.1:5173

```bash
npm start
```

Alias for `npm run dev`

```bash
npm test
```

Runs the headless browser smoke test

---

## 🔮 Future Improvements

- Export recorded sessions as JSON  
- Import and replay saved sessions  
- Add draggable timeline scrubbing  
- Add heatmap visualization for click density  
- Add pause and resume during replay  
- Track route changes in multi-page apps  
- Mask sensitive input values before saving  
- Add session comparison view  

---


