document.addEventListener("DOMContentLoaded", async () => {
  const greetingEl = document.getElementById("greeting");
  const responseEl = document.getElementById("response");
  const noteInput = document.getElementById("noteInput");
  const charCountEl = document.getElementById("charCount");
  const savedNoteEl = document.getElementById("savedNote");
  const darkToggle = document.getElementById("darkModeToggle");
  const exportBtn = document.createElement("button");
  exportBtn.textContent = "⬇️ Export Note";

  const NOTE_LIMIT = 1500;
  let saveTimeout;

  // Greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "☀️ Good Morning" : hour < 18 ? "🌤️ Good Afternoon" : "🌙 Good Evening";
  greetingEl.textContent = greeting;

  // Load dark mode
  chrome.storage.local.get("darkMode", (res) => {
    if (res.darkMode) {
      document.body.classList.add("dark");
      darkToggle.checked = true;
    }
  });

  darkToggle.addEventListener("change", () => {
    const isDark = darkToggle.checked;
    document.body.classList.toggle("dark", isDark);
    chrome.storage.local.set({ darkMode: isDark });
  });

  // Character counter + debounce auto-save
  noteInput.addEventListener("input", () => {
    const val = noteInput.value;
    const remaining = NOTE_LIMIT - val.length;
    charCountEl.textContent = `${remaining} characters left`;

    if (remaining < 0) charCountEl.style.color = "red";
    else charCountEl.style.color = "#ccc";

    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => autoSaveNote(val), 1000);
  });

  function autoSaveNote(content) {
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > NOTE_LIMIT) return;
    chrome.storage.local.set({
      note: trimmed,
      noteTimestamp: new Date().toISOString()
    }, () => {
      updateSavedNote(trimmed, new Date().toLocaleString());
      showToast("✅ Auto-saved");
    });
  }

  // Manual save button
  document.getElementById("saveNoteBtn").addEventListener("click", () => {
    const note = noteInput.value.trim();
    if (!note) return showToast("⚠️ Note is empty");
    if (note.length > NOTE_LIMIT) return showToast("❌ Too long");

    chrome.storage.local.set({
      note,
      noteTimestamp: new Date().toISOString()
    }, () => {
      updateSavedNote(note, new Date().toLocaleString());
      noteInput.value = "";
      charCountEl.textContent = `${NOTE_LIMIT} characters left`;
      showToast("✅ Note saved!");
    });
  });

  // Copy URL
  document.getElementById("copyUrlBtn").addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab.url.startsWith("chrome://")) return showToast("❌ Can't copy internal URLs");
    try {
      await navigator.clipboard.writeText(tab.url);
      showToast("✅ URL copied!");
    } catch (e) {
      showToast("❌ Copy failed");
    }
  });

  // Open FastTry
  document.getElementById("openFasttryBtn").addEventListener("click", () => {
    chrome.tabs.create({ url: "https://fasttry.vercel.app" });
  });

  // Load and show note
  chrome.storage.local.get(["note", "noteTimestamp"], (data) => {
    if (data.note) {
      updateSavedNote(data.note, new Date(data.noteTimestamp).toLocaleString());
      noteInput.value = data.note;
    }
  });

  // AI Daily Quote using ZenQuotes API
  fetch("https://zenquotes.io/api/today")
    .then(res => res.json())
    .then(data => {
      if (data[0]?.q) showToast(`💬 ${data[0].q} —${data[0].a}`);
    }).catch(() => {
      showToast("⚠️ Couldn't load quote.");
    });

  function updateSavedNote(note, timestamp) {
    savedNoteEl.innerHTML = `
      <p><strong>📝 ${note}</strong></p>
      <small>Saved: ${timestamp}</small><br/>
      <button id="deleteNoteBtn">🗑️ Delete</button>
    `;
    savedNoteEl.appendChild(exportBtn);
    document.getElementById("deleteNoteBtn").addEventListener("click", () => {
      if (confirm("Delete your note?")) {
        chrome.storage.local.remove(["note", "noteTimestamp"], () => {
          savedNoteEl.innerHTML = "";
          showToast("🗑️ Note deleted");
        });
      }
    });
  }

  exportBtn.addEventListener("click", () => {
    chrome.storage.local.get("note", (res) => {
      if (res.note) {
        const blob = new Blob([res.note], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "FastTry-Note.txt";
        link.click();
        showToast("📄 Note downloaded");
      }
    });
  });

  function showToast(msg) {
    responseEl.textContent = msg;
    responseEl.classList.add("show");
    setTimeout(() => responseEl.classList.remove("show"), 3500);
  }

  // Keyboard shortcut Ctrl+S
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === 's') {
      e.preventDefault();
      document.getElementById("saveNoteBtn").click();
    }
  });
});


// === Time Tracking ===
let timerInterval = null;
let startTime = null;

const taskInput = document.getElementById("taskName");
const timerDisplay = document.getElementById("timerDisplay");
const startBtn = document.getElementById("startTimerBtn");
const stopBtn = document.getElementById("stopTimerBtn");

function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const hrs = String(Math.floor(total / 3600)).padStart(2, "0");
  const mins = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${hrs}:${mins}:${secs}`;
}

function updateTimer() {
  const now = Date.now();
  const elapsed = now - startTime;
  timerDisplay.textContent = formatTime(elapsed);
}

function loadTimerState() {
  chrome.storage.local.get(["timerStart", "timerTask"], (data) => {
    if (data.timerStart) {
      startTime = data.timerStart;
      taskInput.value = data.timerTask || "";
      startBtn.disabled = true;
      stopBtn.disabled = false;
      updateTimer();
      timerInterval = setInterval(updateTimer, 1000);
    }
  });
}

startBtn.addEventListener("click", () => {
  const task = taskInput.value.trim();
  startTime = Date.now();
  chrome.storage.local.set({
    timerStart: startTime,
    timerTask: task
  });
  updateTimer();
  timerInterval = setInterval(updateTimer, 1000);
  startBtn.disabled = true;
  stopBtn.disabled = false;
  showToast("🟢 Timer started!");
});

stopBtn.addEventListener("click", () => {
  clearInterval(timerInterval);
  timerInterval = null;

  chrome.storage.local.get("timerStart", (data) => {
    const stopTime = Date.now();
    const duration = stopTime - data.timerStart;
    const task = taskInput.value.trim() || "Unnamed Task";
    const formatted = formatTime(duration);

    // Save session to history (extendable)
    chrome.storage.local.set({
      lastSession: {
        task,
        duration: formatted,
        date: new Date().toLocaleString()
      }
    });
  });

  chrome.storage.local.remove(["timerStart", "timerTask"]);
  startBtn.disabled = false;
  stopBtn.disabled = true;
  timerDisplay.textContent = "00:00:00";
  showToast("🛑 Timer stopped & session saved!");
});

loadTimerState();
chrome.storage.local.get("lastSession", (res) => {
  if (res.lastSession) {
    document.getElementById("lastSession").innerHTML = `
      <div class="tracker-section" style="margin-top:10px;">
        <h4>📋 Last Session</h4>
        <p><strong>${res.lastSession.task}</strong></p>
        <p>⏱️ ${res.lastSession.duration}</p>
        <small>📅 ${res.lastSession.date}</small>
      </div>
    `;
  }
});


