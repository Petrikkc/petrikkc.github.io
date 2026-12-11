# petrikkc.github.io
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#4F46E5" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="description" content="Aplikasi pengingat world mobile dengan notifikasi pop-up dan suara alarm." />
  <title>SwapYep — Pengingat World</title>
  <link rel="manifest" href="manifest.json" />
  <link rel="icon" type="image/svg+xml" href="icon.svg" />
  <link rel="apple-touch-icon" href="icon.svg" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="app-shell">
    <!-- Status & Top Bar -->
    <header class="app-header">
      <div class="header-top">
        <div class="brand">
          <div>
            <h1>SwapYep</h1>
            <p class="clock-now" id="clockNow">--:--:--</p>
          </div>
        </div>

        <div class="header-actions">
          <button type="button" class="icon-btn" id="btnTestSound" title="Tes Suara Notifikasi" aria-label="Tes Suara Notifikasi">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            </svg>
            <span>Tes</span>
          </button>
          <button type="button" class="icon-btn" id="btnNotifyPerm" title="Izin Notifikasi Browser" aria-label="Izin Notifikasi Browser">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
          </button>
        </div>
      </div>

      <!-- Summary Counters -->
      <div class="stats-row">
        <div class="stat-pill">
          <span class="stat-label">Aktif</span>
          <strong class="stat-value" id="countActive">0</strong>
        </div>
        <div class="stat-pill">
          <span class="stat-label">Berikutnya</span>
          <strong class="stat-value stat-next" id="nextCountdown">-</strong>
        </div>
        <div class="stat-pill">
          <span class="stat-label">Selesai</span>
          <strong class="stat-value" id="countDone">0</strong>
        </div>
      </div>

      <!-- Filter Tabs -->
      <nav class="filter-tabs" aria-label="Filter pengingat">
        <button type="button" class="tab-btn active" data-filter="all">Semua</button>
        <button type="button" class="tab-btn" data-filter="active">Aktif</button>
        <button type="button" class="tab-btn" data-filter="done">Selesai</button>
      </nav>
    </header>

    <!-- Audio Permission Notice Banner (dismisses once audio unlocked) -->
    <div class="audio-banner" id="audioBanner" role="button" tabindex="0">
      <div class="audio-banner-text">
        <span class="dot-pulse"></span>
        <span>Ketuk di sini agar suara notifikasi otomatis aktif saat waktu tiba.</span>
      </div>
      <span class="audio-banner-cta">Aktifkan</span>
    </div>

    <!-- Main Reminder List -->
    <main class="main-content">
      <div class="reminder-list" id="reminderList" aria-live="polite"></div>

      <div class="empty-state hidden" id="emptyState">
        <div class="empty-illustration" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="13" r="8"></circle>
            <path d="M12 9v4l2 2"></path>
            <path d="M5 3 2 6"></path>
            <path d="m22 6-3-3"></path>
          </svg>
        </div>
        <h2 id="emptyTitle">Belum Ada Pengingat</h2>
        <p id="emptyDesc">Tambahkan world dan atur waktunya agar tidak terlewat.</p>
        <button type="button" class="btn-primary btn-empty-add" id="btnEmptyAdd">+ Buat Pengingat Pertama</button>
      </div>
    </main>

    <!-- Floating Action Button -->
    <button type="button" class="fab" id="btnOpenAdd" aria-label="Tambah pengingat baru">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg>
      <span>Tambah</span>
    </button>

    <!-- Bottom Sheet Modal: Add / Edit Reminder -->
    <div class="modal-backdrop hidden" id="formBackdrop" role="dialog" aria-modal="true" aria-labelledby="formTitle">
      <div class="bottom-sheet" id="formSheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-header">
          <h2 id="formTitle">Tambah Pengingat</h2>
          <button type="button" class="close-btn" id="btnCloseForm" aria-label="Tutup form">&times;</button>
        </div>

        <form id="reminderForm" novalidate>
          <input type="hidden" id="editId" value="" />

          <div class="form-group">
            <label for="agendaName">Nama World</label>
            <input
              type="text"
              id="agendaName"
              placeholder="Contoh: Masukkan nama world..."
              maxlength="80"
              required
            />
            <span class="field-error hidden" id="nameError">Mohon isi nama world pengingat.</span>
          </div>

          <div class="form-group">
            <div class="quick-label-row">
              <label>Pilih Cepat Waktu</label>
              <div class="quick-header-actions">
                <button type="button" class="link-btn link-muted hidden" id="btnResetQuick">Reset</button>
                <button type="button" class="link-btn" id="btnToggleQuickAdd">+ Custom</button>
              </div>
            </div>
            <div class="quick-chips" id="quickChips"></div>
            <div class="quick-add-box hidden" id="quickAddBox">
              <div class="quick-add-row">
                <input type="number" id="quickValue" min="1" max="999" inputmode="numeric" placeholder="Mis. 30" />
                <select id="quickUnit" aria-label="Satuan waktu">
                  <option value="1">detik</option>
                  <option value="60" selected>menit</option>
                  <option value="3600">jam</option>
                  <option value="86400">hari</option>
                </select>
                <button type="button" class="btn-primary btn-quick-save" id="btnSaveQuick">Tambah</button>
                <button type="button" class="btn-secondary btn-quick-cancel" id="btnCancelQuick">Batal</button>
              </div>
              <span class="field-error hidden" id="quickError">Masukkan angka antara 1 sampai 999.</span>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="agendaDate">Tanggal</label>
              <input type="date" id="agendaDate" required />
            </div>
            <div class="form-group">
              <label for="agendaTime">Jam</label>
              <input type="time" id="agendaTime" step="1" required />
            </div>
          </div>
          <span class="field-error hidden" id="timeError">Waktu pengingat harus di masa mendatang.</span>

          <div class="form-group">
            <label for="soundSelect">Suara Notifikasi</label>
            <div class="sound-row">
              <select id="soundSelect">
                <option value="chime">Lonceng Lembut (Chime)</option>
                <option value="digital">Alarm Digital</option>
                <option value="melody">Nada Ceria</option>
              </select>
              <button type="button" class="btn-secondary btn-preview-sound" id="btnPreviewSound">Putar</button>
            </div>
          </div>

          <div class="form-group">
            <label for="agendaNote">Catatan Tambahan (Opsional)</label>
            <input type="text" id="agendaNote" placeholder="Detail singkat world..." maxlength="120" />
          </div>

          <div class="form-actions">
            <button type="button" class="btn-secondary" id="btnCancelForm">Batal</button>
            <button type="submit" class="btn-primary" id="btnSaveReminder">Simpan Pengingat</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Due Notification Pop-up Modal -->
    <div class="alarm-backdrop hidden" id="alarmBackdrop" role="alertdialog" aria-modal="true" aria-labelledby="alarmHeading">
      <div class="alarm-card">
        <div class="alarm-ring-wrap">
          <div class="alarm-ring-pulse"></div>
          <div class="alarm-bell" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
          </div>
        </div>

        <span class="alarm-badge">WAKTU PENGINGAT TIBA!</span>
        <h2 id="alarmHeading" class="alarm-title">Nama World</h2>
        <p id="alarmNote" class="alarm-note hidden"></p>
        <p id="alarmTimeMeta" class="alarm-meta"></p>

        <div id="alarmQueueInfo" class="alarm-queue hidden"></div>

        <div class="alarm-actions">
          <button type="button" class="btn-snooze" id="btnSnooze">
            Tunda 5 Menit
          </button>
          <button type="button" class="btn-dismiss" id="btnDismissAlarm">
            Mengerti &amp; Selesai
          </button>
        </div>
      </div>
    </div>

    <!-- Toast Feedback -->
    <div class="toast hidden" id="toast" role="status" aria-live="polite"></div>
  </div>

  <script src="app.js"></script>
</body>
</html>
