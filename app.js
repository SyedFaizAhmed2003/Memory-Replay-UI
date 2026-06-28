const storageKey = "memoryReplay.session.v1";
const pointerSampleMs = 90;
const scrollSampleMs = 120;

const recordBtn = document.querySelector("#recordBtn");
const stopBtn = document.querySelector("#stopBtn");
const playBtn = document.querySelector("#playBtn");
const clearBtn = document.querySelector("#clearBtn");
const speedSelect = document.querySelector("#speedSelect");
const recordStatus = document.querySelector("#recordStatus");
const sessionSummary = document.querySelector("#sessionSummary");
const timecode = document.querySelector("#timecode");
const timelineTrack = document.querySelector("#timelineTrack");
const timelineFill = document.querySelector("#timelineFill");
const timelineMarkers = document.querySelector("#timelineMarkers");
const eventLog = document.querySelector("#eventLog");
const eventCount = document.querySelector("#eventCount");
const stageFrame = document.querySelector("#stageFrame");
const demoSurface = document.querySelector("#demoSurface");
const replayLayer = document.querySelector("#replayLayer");
const replayCursor = document.querySelector("#replayCursor");
const clickRing = document.querySelector("#clickRing");

const state = {
  isRecording: false,
  isPlaying: false,
  startedAt: 0,
  events: [],
  lastPointerAt: 0,
  lastScrollAt: 0,
  replayTimer: 0,
  playheadTimer: 0,
  playbackStartedAt: 0,
  playbackDuration: 0,
  activeHighlights: new Set(),
};

function now() {
  return Math.round(performance.now());
}

function getFramePoint(clientX, clientY) {
  const frameRect = stageFrame.getBoundingClientRect();
  return {
    x: Math.round(clientX - frameRect.left),
    y: Math.round(clientY - frameRect.top),
  };
}

function getTargetMeta(target) {
  const tracked = target.closest("[data-track-id]");
  if (!tracked || !demoSurface.contains(tracked)) {
    return null;
  }

  const rect = tracked.getBoundingClientRect();
  const frameRect = stageFrame.getBoundingClientRect();
  return {
    id: tracked.dataset.trackId,
    label: getReadableLabel(tracked),
    tag: tracked.tagName.toLowerCase(),
    x: Math.round(rect.left - frameRect.left + rect.width / 2),
    y: Math.round(rect.top - frameRect.top + rect.height / 2),
  };
}

function getReadableLabel(element) {
  const label = element.getAttribute("aria-label");
  if (label) {
    return label;
  }

  if (element.id) {
    const explicitLabel = document.querySelector(`label[for="${element.id}"]`);
    if (explicitLabel) {
      return explicitLabel.textContent.trim();
    }
  }

  if (element.matches("input[type='checkbox']")) {
    const parentLabel = element.closest("label");
    if (parentLabel) {
      return parentLabel.textContent.replace(/\s+/g, " ").trim();
    }
  }

  const text = element.textContent.replace(/\s+/g, " ").trim();
  if (text) {
    return text.slice(0, 42);
  }

  return element.dataset.trackId || element.tagName.toLowerCase();
}

function pushEvent(type, details) {
  if (!state.isRecording) {
    return;
  }

  state.events.push({
    type,
    t: now() - state.startedAt,
    ...details,
  });

  persistSession();
  renderSession();
}

function persistSession() {
  const payload = {
    version: 1,
    capturedAt: new Date().toISOString(),
    events: state.events,
  };

  localStorage.setItem(storageKey, JSON.stringify(payload));
}

function loadSession() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.events)) {
      state.events = parsed.events;
    }
  } catch {
    localStorage.removeItem(storageKey);
  }
}

function setStatus(label, mode) {
  recordStatus.classList.toggle("is-recording", mode === "recording");
  recordStatus.classList.toggle("is-playing", mode === "playing");
  recordStatus.querySelector("span:last-child").textContent = label;
}

function getDuration() {
  if (!state.events.length) {
    return 0;
  }

  return Math.max(...state.events.map((event) => event.t), 0);
}

function formatTime(ms) {
  return `${(ms / 1000).toFixed(1).padStart(4, "0")}s`;
}

function renderSession() {
  const duration = getDuration();
  const meaningfulEvents = state.events.filter((event) => event.type !== "pointer");

  playBtn.disabled = !state.events.length || state.isRecording || state.isPlaying;
  clearBtn.disabled = state.isRecording || state.isPlaying || !state.events.length;
  sessionSummary.textContent = state.events.length
    ? `${meaningfulEvents.length} captured actions`
    : "No session captured";
  eventCount.textContent = `${state.events.length} event${state.events.length === 1 ? "" : "s"}`;
  timecode.textContent = `00.0s / ${formatTime(duration)}`;
  timelineFill.style.width = "0%";

  renderMarkers(duration);
  renderEventLog();
}

function renderMarkers(duration) {
  timelineMarkers.innerHTML = "";

  if (!duration) {
    return;
  }

  const fragment = document.createDocumentFragment();
  state.events
    .filter((event) => event.type !== "pointer")
    .forEach((event) => {
      const marker = document.createElement("span");
      marker.className = `marker ${event.type}`;
      marker.style.left = `${Math.min((event.t / duration) * 100, 100)}%`;
      marker.title = `${event.type} at ${formatTime(event.t)}`;
      fragment.append(marker);
    });

  timelineMarkers.append(fragment);
}

function renderEventLog() {
  eventLog.innerHTML = "";

  const fragment = document.createDocumentFragment();
  state.events
    .filter((event) => event.type !== "pointer")
    .slice(-80)
    .reverse()
    .forEach((event) => {
      const item = document.createElement("li");
      item.innerHTML = `
        <time>${formatTime(event.t)}</time>
        <div>
          <div class="event-title">
            <span class="event-type ${event.type}"></span>
            <span>${escapeHtml(getEventTitle(event))}</span>
          </div>
          <div class="event-details">${escapeHtml(getEventDetails(event))}</div>
        </div>
      `;
      fragment.append(item);
    });

  eventLog.append(fragment);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const escapes = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return escapes[char];
  });
}

function getEventTitle(event) {
  if (event.type === "click") {
    return `Click: ${event.target?.label || "surface"}`;
  }

  if (event.type === "input") {
    return `Input: ${event.target?.label || "field"}`;
  }

  if (event.type === "toggle") {
    return `Toggle: ${event.target?.label || "switch"}`;
  }

  if (event.type === "scroll") {
    return "Scroll";
  }

  return event.type;
}

function getEventDetails(event) {
  if (event.type === "scroll") {
    return `Top ${Math.round(event.scrollTop)}px`;
  }

  if (event.type === "input") {
    return event.value ? event.value : "Empty value";
  }

  if (event.type === "toggle") {
    return event.checked ? "Enabled" : "Disabled";
  }

  if (event.type === "click") {
    return `${event.point.x}px, ${event.point.y}px`;
  }

  return "";
}

function startRecording() {
  stopReplay();
  state.events = [];
  state.isRecording = true;
  state.startedAt = now();
  state.lastPointerAt = 0;
  state.lastScrollAt = 0;

  recordBtn.disabled = true;
  stopBtn.disabled = false;
  playBtn.disabled = true;
  clearBtn.disabled = true;
  setStatus("Recording", "recording");
  resetSurface();
  renderSession();
}

function stopRecording() {
  state.isRecording = false;
  recordBtn.disabled = false;
  stopBtn.disabled = true;
  setStatus("Ready", "idle");
  persistSession();
  renderSession();
}

function clearSession() {
  stopReplay();
  state.events = [];
  localStorage.removeItem(storageKey);
  setStatus("Idle", "idle");
  renderSession();
}

function resetSurface() {
  demoSurface
    .querySelectorAll("input[type='text'], textarea")
    .forEach((field) => {
      field.value = "";
    });

  demoSurface.querySelectorAll("input[type='checkbox']").forEach((field) => {
    field.checked = false;
  });

  demoSurface.querySelectorAll(".is-selected").forEach((element) => {
    element.classList.remove("is-selected");
  });

  const firstChip = demoSurface.querySelector("[data-track-id='filterAll']");
  if (firstChip) {
    firstChip.classList.add("is-selected");
  }

  demoSurface.querySelector(".surface-content").scrollTop = 0;
  demoSurface.querySelector("#activityFeed").scrollTop = 0;
}

function startReplay() {
  if (!state.events.length || state.isPlaying) {
    return;
  }

  stopRecording();
  resetSurface();
  state.isPlaying = true;
  state.playbackDuration = getDuration();
  state.playbackStartedAt = performance.now();

  replayLayer.classList.add("is-active");
  replayCursor.classList.add("is-visible");
  recordBtn.disabled = true;
  stopBtn.disabled = true;
  playBtn.disabled = true;
  clearBtn.disabled = true;
  setStatus("Replaying", "playing");

  const speed = Number(speedSelect.value);
  const events = [...state.events].sort((a, b) => a.t - b.t);

  events.forEach((event) => {
    window.setTimeout(() => playEvent(event), event.t / speed);
  });

  state.playheadTimer = window.setInterval(() => {
    const elapsed = (performance.now() - state.playbackStartedAt) * speed;
    const progress = state.playbackDuration ? Math.min(elapsed / state.playbackDuration, 1) : 1;
    timelineFill.style.width = `${progress * 100}%`;
    timecode.textContent = `${formatTime(Math.min(elapsed, state.playbackDuration))} / ${formatTime(
      state.playbackDuration,
    )}`;
  }, 40);

  state.replayTimer = window.setTimeout(
    () => {
      stopReplay();
      setStatus("Ready", "idle");
    },
    state.playbackDuration / speed + 650,
  );
}

function stopReplay() {
  if (state.replayTimer) {
    window.clearTimeout(state.replayTimer);
  }

  if (state.playheadTimer) {
    window.clearInterval(state.playheadTimer);
  }

  state.replayTimer = 0;
  state.playheadTimer = 0;
  state.isPlaying = false;
  state.activeHighlights.forEach((element) => {
    element.classList.remove("is-replay-target", "is-replay-input");
  });
  state.activeHighlights.clear();

  replayLayer.classList.remove("is-active");
  replayCursor.classList.remove("is-visible");
  clickRing.classList.remove("is-active");

  recordBtn.disabled = false;
  stopBtn.disabled = true;
  playBtn.disabled = !state.events.length;
  clearBtn.disabled = !state.events.length;
}

function playEvent(event) {
  if (!state.isPlaying) {
    return;
  }

  if (event.point) {
    moveCursor(event.point.x, event.point.y);
  }

  if (event.type === "pointer") {
    return;
  }

  if (event.type === "click") {
    pulseClick(event.point.x, event.point.y);
    highlightTarget(event.target?.id, "is-replay-target");
    applyClickState(event.target?.id);
  }

  if (event.type === "input") {
    const target = findTrackedElement(event.target?.id);
    if (target) {
      target.value = event.value;
      highlightTarget(event.target.id, "is-replay-input");
    }
  }

  if (event.type === "toggle") {
    const target = findTrackedElement(event.target?.id);
    if (target) {
      target.checked = event.checked;
      highlightTarget(event.target.id, "is-replay-input");
    }
  }

  if (event.type === "scroll") {
    const scroller = findScrollTarget(event.targetId);
    if (scroller) {
      scroller.scrollTop = event.scrollTop;
    }
  }
}

function moveCursor(x, y) {
  replayCursor.style.transform = `translate(${x}px, ${y}px) rotate(-18deg)`;
}

function pulseClick(x, y) {
  clickRing.classList.remove("is-active");
  clickRing.style.left = `${x}px`;
  clickRing.style.top = `${y}px`;
  void clickRing.offsetWidth;
  clickRing.classList.add("is-active");
}

function highlightTarget(id, className) {
  const target = findTrackedElement(id);
  if (!target) {
    return;
  }

  target.classList.add(className);
  state.activeHighlights.add(target);

  window.setTimeout(() => {
    target.classList.remove(className);
    state.activeHighlights.delete(target);
  }, 520);
}

function applyClickState(id) {
  const target = findTrackedElement(id);
  if (!target) {
    return;
  }

  if (target.classList.contains("chip")) {
    demoSurface.querySelectorAll(".chip").forEach((chip) => chip.classList.remove("is-selected"));
    target.classList.add("is-selected");
  }

  if (target.classList.contains("rail-item")) {
    demoSurface.querySelectorAll(".rail-item").forEach((item) => item.classList.remove("is-active"));
    target.classList.add("is-active");
  }
}

function findTrackedElement(id) {
  if (!id) {
    return null;
  }

  return demoSurface.querySelector(`[data-track-id="${CSS.escape(id)}"]`);
}

function findScrollTarget(id) {
  if (id) {
    return demoSurface.querySelector(`#${CSS.escape(id)}`) || findTrackedElement(id);
  }

  return demoSurface.querySelector(".surface-content");
}

recordBtn.addEventListener("click", startRecording);
stopBtn.addEventListener("click", stopRecording);
playBtn.addEventListener("click", startReplay);
clearBtn.addEventListener("click", clearSession);

demoSurface.addEventListener("pointermove", (event) => {
  if (!state.isRecording || now() - state.lastPointerAt < pointerSampleMs) {
    return;
  }

  state.lastPointerAt = now();
  pushEvent("pointer", {
    point: getFramePoint(event.clientX, event.clientY),
  });
});

demoSurface.addEventListener(
  "click",
  (event) => {
    const target = getTargetMeta(event.target);
    const point = getFramePoint(event.clientX, event.clientY);

    pushEvent("click", {
      point,
      target,
    });

    if (event.target.closest(".chip")) {
      demoSurface.querySelectorAll(".chip").forEach((chip) => chip.classList.remove("is-selected"));
      event.target.closest(".chip").classList.add("is-selected");
    }

    if (event.target.closest(".rail-item")) {
      demoSurface.querySelectorAll(".rail-item").forEach((item) => item.classList.remove("is-active"));
      event.target.closest(".rail-item").classList.add("is-active");
    }
  },
  true,
);

demoSurface.addEventListener("input", (event) => {
  const target = getTargetMeta(event.target);
  if (!target) {
    return;
  }

  if (event.target.type === "checkbox") {
    pushEvent("toggle", {
      target,
      checked: event.target.checked,
      point: {
        x: target.x,
        y: target.y,
      },
    });
    return;
  }

  pushEvent("input", {
    target,
    value: event.target.value,
    point: {
      x: target.x,
      y: target.y,
    },
  });
});

demoSurface.querySelectorAll(".surface-content, #activityFeed").forEach((scroller) => {
  scroller.addEventListener("scroll", () => {
    if (!state.isRecording || now() - state.lastScrollAt < scrollSampleMs) {
      return;
    }

    state.lastScrollAt = now();
    const rect = scroller.getBoundingClientRect();
    const frameRect = stageFrame.getBoundingClientRect();
    pushEvent("scroll", {
      targetId: scroller.id || null,
      scrollTop: scroller.scrollTop,
      point: {
        x: Math.round(rect.left - frameRect.left + rect.width / 2),
        y: Math.round(rect.top - frameRect.top + rect.height / 2),
      },
    });
  });
});

timelineTrack.addEventListener("click", (event) => {
  if (!state.events.length || state.isRecording || state.isPlaying) {
    return;
  }

  const rect = timelineTrack.getBoundingClientRect();
  const progress = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
  const targetTime = getDuration() * progress;

  resetSurface();
  replayCursor.classList.add("is-visible");
  state.events
    .filter((recordedEvent) => recordedEvent.t <= targetTime)
    .sort((a, b) => a.t - b.t)
    .forEach((recordedEvent) => playEventPreview(recordedEvent));

  timelineFill.style.width = `${progress * 100}%`;
  timecode.textContent = `${formatTime(targetTime)} / ${formatTime(getDuration())}`;
});

function playEventPreview(event) {
  if (event.point) {
    moveCursor(event.point.x, event.point.y);
  }

  if (event.type === "input") {
    const target = findTrackedElement(event.target?.id);
    if (target) {
      target.value = event.value;
    }
  }

  if (event.type === "toggle") {
    const target = findTrackedElement(event.target?.id);
    if (target) {
      target.checked = event.checked;
    }
  }

  if (event.type === "click") {
    applyClickState(event.target?.id);
  }

  if (event.type === "scroll") {
    const scroller = findScrollTarget(event.targetId);
    if (scroller) {
      scroller.scrollTop = event.scrollTop;
    }
  }
}

window.addEventListener("beforeunload", () => {
  if (state.isRecording) {
    persistSession();
  }
});

loadSession();
renderSession();
