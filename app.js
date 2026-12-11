(() => {
  "use strict";

  const STORAGE_KEY = "ingatku_reminders_v1";
  const QUICK_STORAGE_KEY = "swapyep_quick_presets_v1";
  const SNOOZE_MS = 5 * 60 * 1000;
  const MAX_ALARM_LOOPS = 20;

  const DEFAULT_QUICK_PRESETS = [
    { id: "q_10", seconds: 10, label: "+10 detik" },
    { id: "q_60", seconds: 60, label: "+1 menit" },
    { id: "q_300", seconds: 300, label: "+5 menit" },
    { id: "q_900", seconds: 900, label: "+15 menit" },
    { id: "q_3600", seconds: 3600, label: "+1 jam" }
  ];

  // State
  let reminders = loadReminders();
  let quickPresets = loadQuickPresets();
  let currentFilter = "all";
  let alarmQueue = [];
  let activeAlarm = null;
  let alarmLoopTimer = null;
  let alarmLoopCount = 0;
  let audioCtx = null;
  let audioUnlocked = false;
  let toastTimer = null;

  // DOM Elements
  const clockNowEl = document.getElementById("clockNow");
  const countActiveEl = document.getElementById("countActive");
  const countDoneEl = document.getElementById("countDone");
  const nextCountdownEl = document.getElementById("nextCountdown");
  const reminderListEl = document.getElementById("reminderList");
  const emptyStateEl = document.getElementById("emptyState");
  const emptyTitleEl = document.getElementById("emptyTitle");
  const emptyDescEl = document.getElementById("emptyDesc");
  const audioBannerEl = document.getElementById("audioBanner");

  const btnTestSound = document.getElementById("btnTestSound");
  const btnNotifyPerm = document.getElementById("btnNotifyPerm");
  const btnOpenAdd = document.getElementById("btnOpenAdd");
  const btnEmptyAdd = document.getElementById("btnEmptyAdd");
  const tabBtns = document.querySelectorAll(".tab-btn");

  // Form Modal Elements
  const formBackdrop = document.getElementById("formBackdrop");
  const formTitle = document.getElementById("formTitle");
  const reminderForm = document.getElementById("reminderForm");
  const editIdInput = document.getElementById("editId");
  const agendaNameInput = document.getElementById("agendaName");
  const agendaDateInput = document.getElementById("agendaDate");
  const agendaTimeInput = document.getElementById("agendaTime");
  const soundSelect = document.getElementById("soundSelect");
  const agendaNoteInput = document.getElementById("agendaNote");
  const nameErrorEl = document.getElementById("nameError");
  const timeErrorEl = document.getElementById("timeError");
  const btnCloseForm = document.getElementById("btnCloseForm");
  const btnCancelForm = document.getElementById("btnCancelForm");
  const btnPreviewSound = document.getElementById("btnPreviewSound");
  const quickChipsEl = document.getElementById("quickChips");
  const btnToggleQuickAdd = document.getElementById("btnToggleQuickAdd");
  const btnResetQuick = document.getElementById("btnResetQuick");
  const quickAddBox = document.getElementById("quickAddBox");
  const quickValueInput = document.getElementById("quickValue");
  const quickUnitSelect = document.getElementById("quickUnit");
  const btnSaveQuick = document.getElementById("btnSaveQuick");
  const btnCancelQuick = document.getElementById("btnCancelQuick");
  const quickErrorEl = document.getElementById("quickError");

  // Alarm Pop-up Elements
  const alarmBackdrop = document.getElementById("alarmBackdrop");
  const alarmHeadingEl = document.getElementById("alarmHeading");
  const alarmNoteEl = document.getElementById("alarmNote");
  const alarmTimeMetaEl = document.getElementById("alarmTimeMeta");
  const alarmQueueInfoEl = document.getElementById("alarmQueueInfo");
  const btnSnooze = document.getElementById("btnSnooze");
  const btnDismissAlarm = document.getElementById("btnDismissAlarm");
  const toastEl = document.getElementById("toast");

  // --- Audio Engine (Web Audio API) ---
  function getAudioContext() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
      }
    }
    return audioCtx;
  }

  async function unlockAudio(showFeedback = false) {
    const ctx = getAudioContext();
    if (!ctx) return false;

    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      // Play an inaudible short pulse to fully unlock mobile Safari/Chrome audio
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);

      audioUnlocked = ctx.state === "running";
      if (audioUnlocked) {
        audioBannerEl.classList.add("hidden");
        if (showFeedback) {
          showToast("Suara notifikasi siap digunakan");
        }
      }
      return audioUnlocked;
    } catch {
      return false;
    }
  }

  function playTone(ctx, freq, startOffset, duration, type = "sine", peakGain = 0.35) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  async function playNotificationSound(preset = "chime") {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    if (preset === "digital") {
      // Crisp double alarm beep
      playTone(ctx, 880, 0.0, 0.14, "square", 0.16);
      playTone(ctx, 880, 0.18, 0.14, "square", 0.16);
      playTone(ctx, 1046.5, 0.42, 0.22, "square", 0.18);
    } else if (preset === "melody") {
      // Bright ascending arpeggio
      playTone(ctx, 523.25, 0.0, 0.22, "triangle", 0.32);
      playTone(ctx, 659.25, 0.14, 0.22, "triangle", 0.32);
      playTone(ctx, 783.99, 0.28, 0.24, "triangle", 0.34);
      playTone(ctx, 1046.5, 0.42, 0.48, "sine", 0.36);
    } else {
      // Default: Chime (soft bell)
      playTone(ctx, 659.25, 0.0, 0.45, "sine", 0.35);
      playTone(ctx, 880.0, 0.18, 0.55, "sine", 0.32);
      playTone(ctx, 1318.5, 0.36, 0.7, "sine", 0.22);
    }
  }

  function startAlarmSoundLoop(preset) {
    stopAlarmSoundLoop();
    alarmLoopCount = 0;

    const triggerOnce = () => {
      if (alarmLoopCount >= MAX_ALARM_LOOPS) {
        stopAlarmSoundLoop();
        return;
      }
      alarmLoopCount += 1;
      playNotificationSound(preset);
      if ("vibrate" in navigator) {
        navigator.vibrate([250, 120, 250]);
      }
    };

    triggerOnce();
    alarmLoopTimer = setInterval(triggerOnce, 2100);
  }

  function stopAlarmSoundLoop() {
    if (alarmLoopTimer) {
      clearInterval(alarmLoopTimer);
      alarmLoopTimer = null;
    }
    if ("vibrate" in navigator) {
      navigator.vibrate(0);
    }
  }

  // --- Storage & Helpers ---
  function loadReminders() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveReminders() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reminders));
  }

  function loadQuickPresets() {
    try {
      const raw = localStorage.getItem(QUICK_STORAGE_KEY);
      if (raw === null) {
        return DEFAULT_QUICK_PRESETS.map((p) => ({ ...p }));
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : DEFAULT_QUICK_PRESETS.map((p) => ({ ...p }));
    } catch {
      return DEFAULT_QUICK_PRESETS.map((p) => ({ ...p }));
    }
  }

  function saveQuickPresets() {
    localStorage.setItem(QUICK_STORAGE_KEY, JSON.stringify(quickPresets));
  }

  function isDefaultQuickPresets() {
    if (quickPresets.length !== DEFAULT_QUICK_PRESETS.length) return false;
    return quickPresets.every((p, idx) => p.seconds === DEFAULT_QUICK_PRESETS[idx].seconds);
  }

  function renderQuickChips() {
    quickChipsEl.innerHTML = "";
    btnResetQuick.classList.toggle("hidden", isDefaultQuickPresets());

    if (quickPresets.length === 0) {
      const emptyNote = document.createElement("span");
      emptyNote.className = "quick-empty";
      emptyNote.textContent = "Belum ada pilihan cepat. Klik + Custom untuk menambah.";
      quickChipsEl.appendChild(emptyNote);
      return;
    }

    for (const preset of quickPresets) {
      const pill = document.createElement("div");
      pill.className = "chip-pill";

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "chip-apply";
      applyBtn.textContent = preset.label;
      applyBtn.addEventListener("click", () => {
        const target = new Date(Date.now() + preset.seconds * 1000);
        setFormDateTimeFromDate(target);
        timeErrorEl.classList.add("hidden");
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "chip-remove";
      removeBtn.title = `Hapus ${preset.label}`;
      removeBtn.setAttribute("aria-label", `Hapus ${preset.label}`);
      removeBtn.innerHTML = "&times;";
      removeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteQuickPreset(preset.id);
      });

      pill.appendChild(applyBtn);
      pill.appendChild(removeBtn);
      quickChipsEl.appendChild(pill);
    }
  }

  function openQuickAddBox() {
    quickErrorEl.classList.add("hidden");
    quickValueInput.value = "";
    quickAddBox.classList.remove("hidden");
    setTimeout(() => quickValueInput.focus(), 40);
  }

  function closeQuickAddBox() {
    quickAddBox.classList.add("hidden");
    quickErrorEl.classList.add("hidden");
  }

  function addQuickPreset() {
    const val = Number.parseInt(quickValueInput.value, 10);
    const unitMultiplier = Number.parseInt(quickUnitSelect.value, 10) || 60;

    if (!Number.isInteger(val) || val < 1 || val > 999) {
      quickErrorEl.textContent = "Masukkan angka antara 1 sampai 999.";
      quickErrorEl.classList.remove("hidden");
      return;
    }

    const seconds = val * unitMultiplier;
    if (quickPresets.some((p) => p.seconds === seconds)) {
      quickErrorEl.textContent = "Pilihan waktu tersebut sudah ada.";
      quickErrorEl.classList.remove("hidden");
      return;
    }

    const unitLabels = {
      1: "detik",
      60: "menit",
      3600: "jam",
      86400: "hari"
    };
    const unitLabel = unitLabels[unitMultiplier] || "menit";
    const label = `+${val} ${unitLabel}`;

    quickPresets.push({
      id: "q_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      seconds,
      label
    });
    quickPresets.sort((a, b) => a.seconds - b.seconds);
    saveQuickPresets();
    renderQuickChips();
    closeQuickAddBox();
    showToast(`Pilihan ${label} ditambahkan`);
  }

  function deleteQuickPreset(id) {
    const target = quickPresets.find((p) => p.id === id);
    quickPresets = quickPresets.filter((p) => p.id !== id);
    saveQuickPresets();
    renderQuickChips();
    if (target) {
      showToast(`Pilihan ${target.label} dihapus`);
    }
  }

  function resetQuickPresets() {
    quickPresets = DEFAULT_QUICK_PRESETS.map((p) => ({ ...p }));
    saveQuickPresets();
    renderQuickChips();
    closeQuickAddBox();
    showToast("Pilihan cepat dikembalikan ke default");
  }

  function generateId() {
    if (window.crypto && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "rem_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toLocalDateInput(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function toLocalTimeInput(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    return d.toLocaleString("id-ID", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function formatCountdown(msDiff) {
    if (msDiff <= 0) return "Waktunya tiba!";
    const totalSec = Math.ceil(msDiff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    if (days > 0) return `${days}h ${hours}j lagi`;
    if (hours > 0) return `${hours}j ${pad2(mins)}m lagi`;
    if (mins > 0) return `${mins}m ${pad2(secs)}d lagi`;
    return `${secs} detik lagi`;
  }

  function getSoundLabel(sound) {
    if (sound === "digital") return "Alarm Digital";
    if (sound === "melody") return "Nada Ceria";
    return "Lonceng Lembut";
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2600);
  }

  // --- Notifications Permission ---
  function updateNotifyButtonUI() {
    if (!("Notification" in window)) {
      btnNotifyPerm.classList.add("hidden");
      return;
    }
    if (Notification.permission === "granted") {
      btnNotifyPerm.classList.add("granted");
      btnNotifyPerm.title = "Notifikasi Browser Aktif";
    } else {
      btnNotifyPerm.classList.remove("granted");
      btnNotifyPerm.title = "Aktifkan Notifikasi Browser";
    }
  }

  async function requestNotificationPermission() {
    if (!("Notification" in window)) {
      showToast("Browser tidak mendukung notifikasi sistem");
      return;
    }
    if (Notification.permission === "granted") {
      showToast("Notifikasi browser sudah aktif");
      return;
    }
    const result = await Notification.requestPermission();
    updateNotifyButtonUI();
    if (result === "granted") {
      showToast("Notifikasi browser diaktifkan");
    } else {
      showToast("Izin notifikasi ditolak; pop-up aplikasi tetap aktif");
    }
  }

  function sendBrowserNotification(reminder) {
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const bodyText = reminder.note
          ? `${reminder.note} (${formatDateTime(reminder.targetTime)})`
          : `World sudah tiba waktunya (${formatDateTime(reminder.targetTime)})`;
        const notif = new Notification(`Pengingat: ${reminder.name}`, {
          body: bodyText,
          icon: "icon.svg",
          tag: reminder.id,
          requireInteraction: true
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch {
        // Ignore if service worker / Notification constructor is restricted
      }
    }
  }

  // --- Render UI ---
  function renderStats() {
    const now = Date.now();
    const activeItems = reminders
      .filter((r) => r.status === "active")
      .sort((a, b) => a.targetTime - b.targetTime);
    const doneCount = reminders.filter((r) => r.status === "done").length;

    countActiveEl.textContent = String(activeItems.length);
    countDoneEl.textContent = String(doneCount);

    if (activeItems.length > 0) {
      nextCountdownEl.textContent = formatCountdown(activeItems[0].targetTime - now);
    } else {
      nextCountdownEl.textContent = "-";
    }
  }

  function getFilteredReminders() {
    const sorted = [...reminders].sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (a.status !== "done" && b.status === "done") return -1;
      return a.targetTime - b.targetTime;
    });

    if (currentFilter === "active") {
      return sorted.filter((r) => r.status !== "done");
    }
    if (currentFilter === "done") {
      return sorted.filter((r) => r.status === "done");
    }
    return sorted;
  }

  function renderList() {
    const items = getFilteredReminders();
    reminderListEl.innerHTML = "";

    if (items.length === 0) {
      emptyStateEl.classList.remove("hidden");
      if (currentFilter === "done") {
        emptyTitleEl.textContent = "Belum Ada World Selesai";
        emptyDescEl.textContent = "World yang sudah berbunyi atau ditandai selesai akan muncul di sini.";
      } else if (currentFilter === "active") {
        emptyTitleEl.textContent = "Tidak Ada Pengingat Aktif";
        emptyDescEl.textContent = "Tambahkan world baru atau aktifkan kembali pengingat yang dijeda.";
      } else {
        emptyTitleEl.textContent = "Belum Ada Pengingat";
        emptyDescEl.textContent = "Tambahkan world dan atur waktunya agar tidak terlewat.";
      }
      renderStats();
      return;
    }

    emptyStateEl.classList.add("hidden");
    const now = Date.now();

    for (const item of items) {
      const card = document.createElement("article");
      card.className = "reminder-card";
      if (item.status === "done") card.classList.add("is-done");
      if (item.status === "paused") card.classList.add("is-paused");

      const diff = item.targetTime - now;
      if (item.status === "active" && diff > 0 && diff <= 60000) {
        card.classList.add("is-soon");
      }

      // Top row
      const topRow = document.createElement("div");
      topRow.className = "card-top";

      const info = document.createElement("div");
      info.className = "card-info";

      const title = document.createElement("h3");
      title.className = "card-title";
      title.textContent = item.name;
      info.appendChild(title);

      if (item.note) {
        const note = document.createElement("p");
        note.className = "card-note";
        note.textContent = item.note;
        info.appendChild(note);
      }

      const badge = document.createElement("span");
      badge.className = "badge-countdown";
      badge.dataset.countdownId = item.id;

      if (item.status === "done") {
        badge.classList.add("done");
        badge.textContent = "Selesai";
      } else if (item.status === "paused") {
        badge.classList.add("paused");
        badge.textContent = "Dijeda";
      } else {
        if (diff <= 60000) badge.classList.add("soon");
        badge.textContent = formatCountdown(diff);
      }

      topRow.appendChild(info);
      topRow.appendChild(badge);
      card.appendChild(topRow);

      // Bottom row
      const bottomRow = document.createElement("div");
      bottomRow.className = "card-bottom";

      const meta = document.createElement("div");
      meta.className = "card-meta";
      meta.innerHTML = `
        <span class="meta-item">🕒 ${escapeHtml(formatDateTime(item.targetTime))}</span>
        <span class="meta-item">🔔 ${escapeHtml(getSoundLabel(item.sound))}</span>
      `;

      const actions = document.createElement("div");
      actions.className = "card-actions";

      if (item.status === "active") {
        const pauseBtn = createActionBtn("Jeda", () => togglePause(item.id));
        actions.appendChild(pauseBtn);
      } else if (item.status === "paused") {
        const resumeBtn = createActionBtn("Aktifkan", () => togglePause(item.id), "done-btn");
        actions.appendChild(resumeBtn);
      }

      if (item.status !== "done") {
        const editBtn = createActionBtn("Ubah", () => openEditModal(item.id));
        actions.appendChild(editBtn);
      } else {
        const doneBtn = createActionBtn("Ulangi", () => openEditModal(item.id));
        actions.appendChild(doneBtn);
      }

      const delBtn = createActionBtn("Hapus", () => deleteReminder(item.id), "delete");
      actions.appendChild(delBtn);

      bottomRow.appendChild(meta);
      bottomRow.appendChild(actions);
      card.appendChild(bottomRow);

      reminderListEl.appendChild(card);
    }

    renderStats();
  }

  function createActionBtn(label, onClick, extraClass = "") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = extraClass ? `action-btn ${extraClass}` : "action-btn";
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateCountdownsInPlace() {
    const now = Date.now();
    for (const item of reminders) {
      if (item.status !== "active") continue;
      const badge = reminderListEl.querySelector(`[data-countdown-id="${item.id}"]`);
      if (!badge) continue;
      const diff = item.targetTime - now;
      badge.textContent = formatCountdown(diff);
      if (diff <= 60000) {
        badge.classList.add("soon");
      } else {
        badge.classList.remove("soon");
      }
    }
    renderStats();
  }

  // --- CRUD Actions ---
  function togglePause(id) {
    const target = reminders.find((r) => r.id === id);
    if (!target) return;
    if (target.status === "active") {
      target.status = "paused";
      showToast("Pengingat dijeda");
    } else if (target.status === "paused") {
      if (target.targetTime <= Date.now()) {
        openEditModal(id);
        showToast("Waktu sudah lewat, silakan atur waktu baru");
        return;
      }
      target.status = "active";
      showToast("Pengingat diaktifkan kembali");
    }
    saveReminders();
    renderList();
  }

  function deleteReminder(id) {
    reminders = reminders.filter((r) => r.id !== id);
    alarmQueue = alarmQueue.filter((r) => r.id !== id);
    saveReminders();
    renderList();
    showToast("Pengingat dihapus");
  }

  // --- Form Modal ---
  function setFormDateTimeFromDate(dateObj) {
    agendaDateInput.value = toLocalDateInput(dateObj);
    agendaTimeInput.value = toLocalTimeInput(dateObj);
  }

  function openAddModal() {
    unlockAudio();
    editIdInput.value = "";
    formTitle.textContent = "Tambah Pengingat";
    agendaNameInput.value = "";
    agendaNoteInput.value = "";
    soundSelect.value = "chime";

    // Default 1 minute ahead
    const defaultTarget = new Date(Date.now() + 60 * 1000);
    setFormDateTimeFromDate(defaultTarget);

    nameErrorEl.classList.add("hidden");
    timeErrorEl.classList.add("hidden");
    closeQuickAddBox();
    renderQuickChips();
    formBackdrop.classList.remove("hidden");
    setTimeout(() => agendaNameInput.focus(), 50);
  }

  function openEditModal(id) {
    unlockAudio();
    const item = reminders.find((r) => r.id === id);
    if (!item) return;

    editIdInput.value = item.id;
    formTitle.textContent = item.status === "done" ? "Jadwalkan Ulang" : "Ubah Pengingat";
    agendaNameInput.value = item.name;
    agendaNoteInput.value = item.note || "";
    soundSelect.value = item.sound || "chime";

    const targetDate = item.targetTime > Date.now()
      ? new Date(item.targetTime)
      : new Date(Date.now() + 60 * 1000);
    setFormDateTimeFromDate(targetDate);

    nameErrorEl.classList.add("hidden");
    timeErrorEl.classList.add("hidden");
    closeQuickAddBox();
    renderQuickChips();
    formBackdrop.classList.remove("hidden");
  }

  function closeFormModal() {
    formBackdrop.classList.add("hidden");
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    unlockAudio();

    const name = agendaNameInput.value.trim();
    const dateVal = agendaDateInput.value;
    const timeVal = agendaTimeInput.value;
    const sound = soundSelect.value;
    const note = agendaNoteInput.value.trim();

    let hasError = false;
    if (!name) {
      nameErrorEl.classList.remove("hidden");
      hasError = true;
    } else {
      nameErrorEl.classList.add("hidden");
    }

    const normalizedTime = timeVal.length === 5 ? `${timeVal}:00` : timeVal;
    const targetDate = new Date(`${dateVal}T${normalizedTime}`);
    const targetMs = targetDate.getTime();

    if (!dateVal || !timeVal || Number.isNaN(targetMs) || targetMs <= Date.now()) {
      timeErrorEl.classList.remove("hidden");
      hasError = true;
    } else {
      timeErrorEl.classList.add("hidden");
    }

    if (hasError) return;

    const editId = editIdInput.value;
    if (editId) {
      const idx = reminders.findIndex((r) => r.id === editId);
      if (idx !== -1) {
        reminders[idx] = {
          ...reminders[idx],
          name,
          note,
          sound,
          targetTime: targetMs,
          status: "active"
        };
      }
      showToast("Pengingat diperbarui");
    } else {
      reminders.push({
        id: generateId(),
        name,
        note,
        sound,
        targetTime: targetMs,
        status: "active",
        createdAt: Date.now()
      });
      showToast(`Pengingat "${name}" disimpan`);
    }

    saveReminders();
    closeFormModal();
    renderList();
  }

  // --- Due Check & Alarm Pop-up ---
  function checkDueReminders() {
    const now = Date.now();
    let newlyTriggered = false;

    for (const item of reminders) {
      if (item.status === "active" && item.targetTime <= now) {
        item.status = "done";
        item.triggeredAt = now;
        newlyTriggered = true;

        sendBrowserNotification(item);

        const alreadyQueued =
          (activeAlarm && activeAlarm.id === item.id) ||
          alarmQueue.some((q) => q.id === item.id);
        if (!alreadyQueued) {
          alarmQueue.push(item);
        }
      }
    }

    if (newlyTriggered) {
      saveReminders();
      renderList();
      if (!activeAlarm) {
        showNextAlarmModal();
      } else {
        updateAlarmQueueBadge();
      }
    }
  }

  function updateAlarmQueueBadge() {
    if (alarmQueue.length > 0) {
      alarmQueueInfoEl.textContent = `+${alarmQueue.length} world lainnya juga sudah tiba waktunya`;
      alarmQueueInfoEl.classList.remove("hidden");
    } else {
      alarmQueueInfoEl.classList.add("hidden");
    }
  }

  function showNextAlarmModal() {
    if (alarmQueue.length === 0) {
      activeAlarm = null;
      alarmBackdrop.classList.add("hidden");
      stopAlarmSoundLoop();
      return;
    }

    activeAlarm = alarmQueue.shift();
    alarmHeadingEl.textContent = activeAlarm.name;

    if (activeAlarm.note) {
      alarmNoteEl.textContent = activeAlarm.note;
      alarmNoteEl.classList.remove("hidden");
    } else {
      alarmNoteEl.classList.add("hidden");
    }

    alarmTimeMetaEl.textContent = `Jadwal: ${formatDateTime(activeAlarm.targetTime)}`;
    updateAlarmQueueBadge();
    alarmBackdrop.classList.remove("hidden");

    startAlarmSoundLoop(activeAlarm.sound || "chime");
  }

  function dismissCurrentAlarm() {
    stopAlarmSoundLoop();
    activeAlarm = null;
    if (alarmQueue.length > 0) {
      showNextAlarmModal();
    } else {
      alarmBackdrop.classList.add("hidden");
    }
  }

  function snoozeCurrentAlarm() {
    if (!activeAlarm) return;
    stopAlarmSoundLoop();

    const target = reminders.find((r) => r.id === activeAlarm.id);
    if (target) {
      target.status = "active";
      target.targetTime = Date.now() + SNOOZE_MS;
      saveReminders();
      renderList();
      showToast(`"${target.name}" ditunda 5 menit`);
    }

    activeAlarm = null;
    if (alarmQueue.length > 0) {
      showNextAlarmModal();
    } else {
      alarmBackdrop.classList.add("hidden");
    }
  }

  // --- Clock & Tickers ---
  function updateLiveClock() {
    const now = new Date();
    clockNowEl.textContent = now.toLocaleString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  // --- Event Listeners ---
  audioBannerEl.addEventListener("click", async () => {
    await unlockAudio(true);
    playNotificationSound("chime");
  });

  audioBannerEl.addEventListener("keydown", async (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      await unlockAudio(true);
      playNotificationSound("chime");
    }
  });

  btnTestSound.addEventListener("click", async () => {
    await unlockAudio(false);
    playNotificationSound("chime");
    showToast("Memutar suara notifikasi");
  });

  btnPreviewSound.addEventListener("click", async () => {
    await unlockAudio(false);
    playNotificationSound(soundSelect.value);
  });

  btnNotifyPerm.addEventListener("click", requestNotificationPermission);
  btnOpenAdd.addEventListener("click", openAddModal);
  btnEmptyAdd.addEventListener("click", openAddModal);
  btnCloseForm.addEventListener("click", closeFormModal);
  btnCancelForm.addEventListener("click", closeFormModal);

  formBackdrop.addEventListener("click", (e) => {
    if (e.target === formBackdrop) closeFormModal();
  });

  btnToggleQuickAdd.addEventListener("click", () => {
    if (quickAddBox.classList.contains("hidden")) {
      openQuickAddBox();
    } else {
      closeQuickAddBox();
    }
  });

  btnCancelQuick.addEventListener("click", closeQuickAddBox);
  btnSaveQuick.addEventListener("click", addQuickPreset);
  btnResetQuick.addEventListener("click", resetQuickPresets);

  quickValueInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addQuickPreset();
    }
  });

  reminderForm.addEventListener("submit", handleFormSubmit);

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter || "all";
      renderList();
    });
  });

  btnDismissAlarm.addEventListener("click", dismissCurrentAlarm);
  btnSnooze.addEventListener("click", snoozeCurrentAlarm);

  // Unlock audio silently on first user interaction anywhere
  const firstUnlockHandler = () => {
    unlockAudio(false);
  };
  document.addEventListener("pointerdown", firstUnlockHandler, { once: true });
  document.addEventListener("keydown", firstUnlockHandler, { once: true });

  // Register Service Worker for PWA installability
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  // Init
  updateNotifyButtonUI();
  updateLiveClock();
  renderList();
  checkDueReminders();

  setInterval(() => {
    updateLiveClock();
    updateCountdownsInPlace();
  }, 1000);

  setInterval(checkDueReminders, 250);
})();
