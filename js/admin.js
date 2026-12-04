import {
  DEFAULT_CONFIG,
  DEFAULT_WISHES,
  STORAGE_CONFIG_KEY,
  STORAGE_GUESTS_KEY,
  normalizeWhatsAppNumber,
  buildInvitationShareUrl
} from './data/default-config.js';
import {
  loadInitialData,
  persistConfig,
  persistGuests,
  uploadAudioToServer,
  clearAudioOnServer,
  resetServerAll
} from './data/storage-sync.js';
import {
  loadGitHubSettings,
  saveGitHubSettings,
  clearGitHubToken,
  publishToGitHub
} from './data/github-sync.js';
import { THEME_REGISTRY, applyTheme } from './themes/registry.js';
import { SoundEngine } from './audio/sound-engine.js';

class WeddingAdminApp {
  constructor() {
    this.serverMode = false;
    this.config = structuredClone(DEFAULT_CONFIG);
    this.guests = [];
    this.sound = new SoundEngine();

    this.draftStory = [];
    this.draftGallery = [];
    this.draftBanks = [];
    this.draftPhotos = {};
    this.autoSaveTimer = null;

    this.init();
  }

  async init() {
    const initial = await loadInitialData();
    this.serverMode = initial.serverMode;
    this.config = initial.config;
    this.guests = initial.guests;

    this.updateStorageBadge(
      this.serverMode ? 'Server Aktif (Tersimpan Permanen)' : 'Penyimpanan Browser (Auto-Save)'
    );

    applyTheme(this.config.themeId);
    this.renderThemeOptions();
    this.populateForm();
    this.populateGitHubForm();
    this.renderGuestDirectory();
    this.bindEvents();

    this.sound.onStateChange = (state) => this.syncAudioPreviewUI(state);
    await this.sound.restoreSavedAudio(
      this.config.audioMode,
      this.config.audioVolume,
      this.config.customAudioUrl,
      this.config.customAudioTitle
    );
    this.syncAudioEditorUI();
  }

  updateStorageBadge(text) {
    const badge = document.getElementById('storage-mode-badge');
    if (badge) badge.textContent = text;
  }

  async saveConfig() {
    this.config.updatedAt = Date.now();
    const ok = await persistConfig(this.config, this.serverMode);
    if (!ok) {
      this.showToast('Penyimpanan penuh (coba kurangi ukuran/jumlah foto).');
      return false;
    }
    this.updateStorageBadge(
      this.serverMode ? 'Tersimpan ke server' : 'Tersimpan otomatis di browser'
    );
    return true;
  }

  async saveGuests() {
    await persistGuests(this.guests, this.serverMode);
  }

  formatIndonesianDate(isoStr) {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return this.config.akadDate;
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(dt);
  }

  renderThemeOptions() {
    const container = document.getElementById('theme-cards-container');
    if (!container) return;

    container.innerHTML = THEME_REGISTRY.map((t) => {
      const isActive = t.id === this.config.themeId;
      const isSoon = t.status === 'coming_soon';
      const swatches = t.swatches
        .map((hex) => `<span class="theme-swatch" style="background:${hex}"></span>`)
        .join('');

      return `
        <button
          type="button"
          class="theme-option ${isActive ? 'is-active' : ''} ${isSoon ? 'is-coming-soon' : ''}"
          data-select-theme="${t.id}"
          ${isSoon ? 'aria-disabled="true"' : ''}
        >
          <div class="theme-option__swatches">${swatches}</div>
          <div class="theme-option__info">
            <div class="theme-option__title-row">
              <span class="theme-option__title">${this.escapeHtml(t.name)}</span>
              <span class="theme-status-pill ${isSoon ? 'theme-status-pill--soon' : 'theme-status-pill--active'}">
                ${isSoon ? 'Menyusul' : isActive ? 'Dipakai' : 'Tersedia'}
              </span>
            </div>
            <p class="theme-option__desc">${this.escapeHtml(t.description)}</p>
          </div>
        </button>
      `;
    }).join('');
  }

  bindEvents() {
    // Tab switching
    document.querySelectorAll('[data-editor-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const key = tabBtn.getAttribute('data-editor-tab');
        document.querySelectorAll('[data-editor-tab]').forEach((b) => {
          const active = b.getAttribute('data-editor-tab') === key;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('[data-editor-pane]').forEach((p) => {
          p.classList.toggle('is-active', p.getAttribute('data-editor-pane') === key);
        });
      });
    });

    // Theme selection
    document.getElementById('theme-cards-container')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-select-theme]');
      if (!btn) return;
      const themeId = btn.getAttribute('data-select-theme');
      const themeObj = THEME_REGISTRY.find((t) => t.id === themeId);
      if (!themeObj) return;

      if (themeObj.status === 'coming_soon') {
        this.showToast(`Tema "${themeObj.shortLabel}" akan segera menyusul!`);
        return;
      }

      this.config.themeId = themeObj.id;
      applyTheme(themeObj.id);
      this.saveConfig();
      this.renderThemeOptions();
      this.updateSharePreview();
      this.showToast(`Tema diubah ke ${themeObj.name}`);
    });

    // Sync date labels when countdown datetime changes
    document.getElementById('ed-event-iso')?.addEventListener('change', (e) => {
      const formatted = this.formatIndonesianDate(e.target.value);
      const akadEl = document.getElementById('ed-akad-date');
      const resepsiEl = document.getElementById('ed-resepsi-date');
      if (akadEl) akadEl.value = formatted;
      if (resepsiEl) resepsiEl.value = formatted;
    });

    // Photo uploads
    document.querySelectorAll('[data-photo-field]').forEach((input) => {
      input.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const field = input.getAttribute('data-photo-field');
        const dataUrl = await this.compressImageFile(file, 960, 0.82);
        this.draftPhotos[field] = dataUrl;
        this.showToast('Foto siap! Klik "Simpan Data Undangan" untuk menerapkan.');
      });
    });

    document.getElementById('reset-photos-btn')?.addEventListener('click', () => {
      this.draftPhotos = {
        heroImage: DEFAULT_CONFIG.heroImage,
        groomImage: DEFAULT_CONFIG.groomImage,
        brideImage: DEFAULT_CONFIG.brideImage
      };
      this.showToast('Ilustrasi bawaan akan dikembalikan setelah disimpan.');
    });

    // Story CRUD
    document.getElementById('add-story-btn')?.addEventListener('click', () => {
      this.syncDraftStoryFromDom();
      this.draftStory.push({ date: 'Momen Baru', title: 'Judul Momen', text: 'Ceritakan kisah singkat di sini...' });
      this.renderEditorStoryList();
    });

    document.getElementById('ed-story-list')?.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('[data-remove-story]');
      if (!rmBtn) return;
      this.syncDraftStoryFromDom();
      this.draftStory.splice(Number(rmBtn.getAttribute('data-remove-story')), 1);
      this.renderEditorStoryList();
    });

    // Gallery CRUD
    document.getElementById('add-gallery-file')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      this.syncDraftGalleryFromDom();
      for (const file of files) {
        const src = await this.compressImageFile(file, 960, 0.82);
        this.draftGallery.push({
          src,
          caption: file.name.replace(/\.[^/.]+$/, ''),
          wide: false
        });
      }
      e.target.value = '';
      this.renderEditorGalleryList();
      this.showToast(`${files.length} foto ditambahkan ke galeri.`);
    });

    document.getElementById('ed-gallery-list')?.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('[data-remove-gallery]');
      if (!rmBtn) return;
      this.syncDraftGalleryFromDom();
      this.draftGallery.splice(Number(rmBtn.getAttribute('data-remove-gallery')), 1);
      this.renderEditorGalleryList();
    });

    // Banks CRUD
    document.getElementById('add-bank-btn')?.addEventListener('click', () => {
      this.syncDraftBanksFromDom();
      this.draftBanks.push({ bank: 'Nama Bank / E-Wallet', number: '0000 0000 0000', holder: 'a.n. Nama Pemilik' });
      this.renderEditorBankList();
    });

    document.getElementById('ed-bank-list')?.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('[data-remove-bank]');
      if (!rmBtn) return;
      this.syncDraftBanksFromDom();
      this.draftBanks.splice(Number(rmBtn.getAttribute('data-remove-bank')), 1);
      this.renderEditorBankList();
    });

    // Audio controls & preview
    document.getElementById('admin-audio-test-btn')?.addEventListener('click', () => {
      this.sound.toggle();
    });

    document.querySelectorAll('input[name="audioSource"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        if (radio.value === 'custom') {
          if (this.sound.customAudio.src) {
            this.sound.setMode('custom');
            this.config.audioMode = 'custom';
            this.saveConfig();
          }
          this.syncAudioEditorUI('custom');
        } else {
          this.sound.setMode('synth');
          this.config.audioMode = 'synth';
          this.saveConfig();
          this.syncAudioEditorUI('synth');
        }
      });
    });

    document.getElementById('custom-audio-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const persistedLocal = await this.sound.loadCustomFile(file);
      let persistedServer = false;
      if (this.serverMode) {
        const uploaded = await uploadAudioToServer(file);
        if (uploaded) {
          this.config.customAudioUrl = uploaded.url;
          this.config.customAudioTitle = uploaded.title;
          persistedServer = true;
        }
      } else {
        this.config.customAudioUrl = '';
        this.config.customAudioTitle = this.sound.customTrackTitle;
      }
      this.config.audioMode = 'custom';
      await this.saveConfig();
      this.syncAudioEditorUI();
      this.showToast(
        persistedServer
          ? `Backsound "${file.name}" tersimpan permanen di server.`
          : persistedLocal
          ? `Backsound "${file.name}" disimpan permanen di browser.`
          : `Backsound diganti ke "${file.name}".`
      );
    });

    document.getElementById('clear-custom-audio-btn')?.addEventListener('click', async () => {
      await this.sound.clearCustomAudio();
      if (this.serverMode) await clearAudioOnServer();
      this.config.audioMode = 'synth';
      this.config.customAudioUrl = '';
      this.config.customAudioTitle = '';
      await this.saveConfig();
      this.syncAudioEditorUI();
      this.showToast('Audio custom dihapus, kembali ke instrumen Minang.');
    });

    document.getElementById('audio-volume')?.addEventListener('input', (e) => {
      const vol = Number(e.target.value) / 100;
      this.sound.setVolume(vol);
      this.config.audioVolume = vol;
      this.saveConfig();
    });

    // Direct WhatsApp & Share URL
    document.getElementById('ed-guest-name')?.addEventListener('input', () => this.updateSharePreview());
    document.getElementById('ed-guest-wa')?.addEventListener('input', () => this.updateSharePreview());

    document.getElementById('copy-share-url-btn')?.addEventListener('click', () => {
      const url = document.getElementById('share-url-output')?.value;
      if (url) this.copyText(url, 'Link undangan tamu disalin!');
    });

    document.getElementById('share-whatsapp-btn')?.addEventListener('click', () => {
      const guestName = document.getElementById('ed-guest-name')?.value.trim();
      const rawWa = document.getElementById('ed-guest-wa')?.value.trim();
      this.sendDirectWhatsApp(guestName, rawWa);
    });

    document.getElementById('save-guest-list-btn')?.addEventListener('click', () => {
      const name = document.getElementById('ed-guest-name')?.value.trim();
      const rawWa = document.getElementById('ed-guest-wa')?.value.trim();
      const wa = normalizeWhatsAppNumber(rawWa);
      if (!name || !wa) {
        this.showToast('Isi Nama Tamu dan Nomor WhatsApp yang valid terlebih dahulu.');
        return;
      }
      this.guests.unshift({ id: `g-${Date.now()}`, name, wa });
      this.saveGuests();
      this.renderGuestDirectory();
      this.showToast(`"${name}" ditambahkan ke daftar tamu.`);
    });

    document.getElementById('guest-directory-list')?.addEventListener('click', (e) => {
      const sendBtn = e.target.closest('[data-send-guest]');
      if (sendBtn) {
        const idx = Number(sendBtn.getAttribute('data-send-guest'));
        const guest = this.guests[idx];
        if (guest) this.sendDirectWhatsApp(guest.name, guest.wa);
        return;
      }
      const delBtn = e.target.closest('[data-delete-guest]');
      if (delBtn) {
        const idx = Number(delBtn.getAttribute('data-delete-guest'));
        this.guests.splice(idx, 1);
        this.saveGuests();
        this.renderGuestDirectory();
      }
    });

    // GitHub API Publish Events
    const syncGhInputs = () => {
      saveGitHubSettings({
        ownerRepo: document.getElementById('gh-owner-repo')?.value,
        branch: document.getElementById('gh-branch')?.value,
        token: document.getElementById('gh-token')?.value
      });
    };
    document.getElementById('gh-owner-repo')?.addEventListener('input', syncGhInputs);
    document.getElementById('gh-branch')?.addEventListener('input', syncGhInputs);
    document.getElementById('gh-token')?.addEventListener('input', syncGhInputs);

    document.getElementById('gh-toggle-token-btn')?.addEventListener('click', (e) => {
      const tokenInput = document.getElementById('gh-token');
      if (!tokenInput) return;
      const isPass = tokenInput.type === 'password';
      tokenInput.type = isPass ? 'text' : 'password';
      e.currentTarget.textContent = isPass ? 'Sembunyikan' : 'Lihat';
    });

    document.getElementById('gh-clear-token-btn')?.addEventListener('click', () => {
      clearGitHubToken();
      const tokenInput = document.getElementById('gh-token');
      if (tokenInput) tokenInput.value = '';
      this.showToast('Token GitHub dihapus dari browser.');
    });

    document.getElementById('publish-github-btn')?.addEventListener('click', () => this.handleGitHubPublish());

    // Export & Import JSON / JS
    document.getElementById('export-json-btn')?.addEventListener('click', () => this.exportConfigJson());
    document.getElementById('export-js-btn')?.addEventListener('click', () => this.exportDefaultConfigJs());
    document.getElementById('import-json-file')?.addEventListener('change', (e) => this.importConfigJson(e));

    // Auto-save whenever any form text/select/checkbox input changes
    const formEl = document.getElementById('editor-form');
    formEl?.addEventListener('input', (e) => {
      if (
        e.target.closest('[data-editor-pane="share"]') ||
        e.target.closest('[data-editor-pane="github"]') ||
        e.target.type === 'file' ||
        e.target.id === 'audio-volume'
      ) {
        return;
      }
      this.scheduleAutoSave();
    });
    formEl?.addEventListener('change', (e) => {
      if (
        e.target.closest('[data-editor-pane="share"]') ||
        e.target.closest('[data-editor-pane="github"]') ||
        e.target.type === 'file' ||
        e.target.name === 'audioSource'
      ) {
        return;
      }
      this.scheduleAutoSave();
    });

    // Save Form (manual submit with toast)
    formEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.applyEditorFormSubmit(true);
    });

    document.getElementById('reset-config-btn')?.addEventListener('click', async () => {
      await resetServerAll();
      await this.sound.clearCustomAudio();
      this.config = structuredClone(DEFAULT_CONFIG);
      this.sound.setVolume(this.config.audioVolume);
      applyTheme(this.config.themeId);
      this.renderThemeOptions();
      this.populateForm();
      this.syncAudioEditorUI();
      this.showToast('Data undangan dikembalikan ke pengaturan awal.');
    });
  }

  sendDirectWhatsApp(guestName, rawWa) {
    const waDigits = normalizeWhatsAppNumber(rawWa);
    if (!waDigits || waDigits.length < 9) {
      this.showToast('Masukkan nomor WhatsApp tujuan yang valid (contoh: 081234567890).');
      document.getElementById('ed-guest-wa')?.focus();
      return;
    }

    const displayGuest = guestName && guestName.trim() ? guestName.trim() : 'Bapak/Ibu/Saudara/i';
    const url = buildInvitationShareUrl(window.location.href, guestName, this.config.themeId);
    const msg =
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
      `Kepada Yth. ${displayGuest},\n` +
      `Tanpa mengurangi rasa hormat, perkenankan kami mengundang Anda untuk menghadiri acara pernikahan kami:\n\n` +
      `*${this.config.groomFullName} & ${this.config.brideFullName}*\n` +
      `📅 ${this.config.resepsiDate}\n` +
      `📍 ${this.config.resepsiVenue}, ${this.config.cityLabel}\n\n` +
      `Buka undangan digital:\n${url}\n\n` +
      `Merupakan suatu kehormatan bagi kami apabila Anda berkenan hadir dan memberikan doa restu.`;

    const directWaUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
    window.open(directWaUrl, '_blank', 'noopener,noreferrer');
  }

  updateSharePreview() {
    const guest = document.getElementById('ed-guest-name')?.value.trim() || '';
    const rawWa = document.getElementById('ed-guest-wa')?.value.trim() || '';
    const waDigits = normalizeWhatsAppNumber(rawWa);

    const shareUrl = buildInvitationShareUrl(window.location.href, guest, this.config.themeId);
    const output = document.getElementById('share-url-output');
    if (output) output.value = shareUrl;

    const previewLink = document.getElementById('preview-invitation-link');
    if (previewLink) previewLink.setAttribute('href', shareUrl);

    const waPreview = document.getElementById('wa-target-preview');
    if (waPreview) {
      if (waDigits.length >= 9) {
        waPreview.classList.remove('is-empty');
        waPreview.textContent = `Tujuan langsung: https://wa.me/${waDigits}`;
      } else {
        waPreview.classList.add('is-empty');
        waPreview.textContent = 'Isi nomor WhatsApp tujuan (contoh: 081234567890)';
      }
    }
  }

  renderGuestDirectory() {
    const list = document.getElementById('guest-directory-list');
    const countLabel = document.getElementById('guest-count-label');
    if (countLabel) countLabel.textContent = `${this.guests.length} tamu`;
    if (!list) return;

    if (this.guests.length === 0) {
      list.innerHTML = `<p class="admin-hint">Belum ada tamu tersimpan. Isi nama &amp; nomor WA di atas lalu klik "Simpan ke Daftar Tamu".</p>`;
      return;
    }

    list.innerHTML = this.guests
      .map(
        (g, idx) => `
        <div class="guest-row-card">
          <div class="guest-row-card__info">
            <strong>${this.escapeHtml(g.name)}</strong>
            <span>+${this.escapeHtml(g.wa)}</span>
          </div>
          <div class="guest-row-card__actions">
            <button type="button" class="btn-primary btn-wa btn-sm" data-send-guest="${idx}">Kirim WA</button>
            <button type="button" class="dynamic-item-card__remove" data-delete-guest="${idx}">Hapus</button>
          </div>
        </div>
      `
      )
      .join('');
  }

  populateForm() {
    const val = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.value = text || '';
    };

    val('ed-cultural-label', this.config.culturalLabel);
    val('ed-pepatah-tag', this.config.pepatahTag);
    val('ed-groom-nick', this.config.groomNick);
    val('ed-groom-handle', this.config.groomHandle);
    val('ed-groom-full', this.config.groomFullName);
    val('ed-groom-parents', this.config.groomParents);
    val('ed-groom-origin', this.config.groomOrigin);
    val('ed-groom-ig', this.config.groomIg);

    val('ed-bride-nick', this.config.brideNick);
    val('ed-bride-handle', this.config.brideHandle);
    val('ed-bride-full', this.config.brideFullName);
    val('ed-bride-parents', this.config.brideParents);
    val('ed-bride-origin', this.config.brideOrigin);
    val('ed-bride-ig', this.config.brideIg);

    val('ed-event-iso', this.config.eventIso);
    val('ed-city', this.config.cityLabel);
    val('ed-akad-date', this.config.akadDate);
    val('ed-akad-time', this.config.akadTime);
    val('ed-akad-venue', this.config.akadVenue);
    val('ed-akad-address', this.config.akadAddress);
    val('ed-akad-map', this.config.akadMapUrl);

    val('ed-resepsi-date', this.config.resepsiDate);
    val('ed-resepsi-time', this.config.resepsiTime);
    val('ed-resepsi-venue', this.config.resepsiVenue);
    val('ed-resepsi-address', this.config.resepsiAddress);
    val('ed-resepsi-map', this.config.resepsiMapUrl);

    val('ed-dresscode', this.config.dressCodeText);
    val('ed-footer-family', this.config.footerFamily);
    val('ed-gift-address', this.config.giftAddress);

    this.draftStory = structuredClone(this.config.loveStory);
    this.draftGallery = structuredClone(this.config.gallery);
    this.draftBanks = structuredClone(this.config.banks);
    this.draftPhotos = {};

    this.renderEditorStoryList();
    this.renderEditorGalleryList();
    this.renderEditorBankList();
    this.updateSharePreview();
  }

  renderEditorStoryList() {
    const container = document.getElementById('ed-story-list');
    if (!container) return;
    container.innerHTML = this.draftStory
      .map(
        (item, idx) => `
        <div class="dynamic-item-card" data-story-idx="${idx}">
          <div class="dynamic-item-card__head">
            <span>Momen #${idx + 1}</span>
            <button type="button" class="dynamic-item-card__remove" data-remove-story="${idx}">Hapus</button>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Waktu / Tanggal</label>
              <input type="text" class="story-date-in" value="${this.escapeHtml(item.date)}" />
            </div>
            <div class="form-group">
              <label>Judul Momen</label>
              <input type="text" class="story-title-in" value="${this.escapeHtml(item.title)}" />
            </div>
          </div>
          <div class="form-group">
            <label>Cerita Singkat</label>
            <textarea rows="2" class="story-text-in">${this.escapeHtml(item.text)}</textarea>
          </div>
        </div>
      `
      )
      .join('');
  }

  syncDraftStoryFromDom() {
    const cards = document.querySelectorAll('#ed-story-list .dynamic-item-card');
    if (!cards.length) return;
    this.draftStory = Array.from(cards).map((card) => ({
      date: card.querySelector('.story-date-in')?.value.trim() || '',
      title: card.querySelector('.story-title-in')?.value.trim() || '',
      text: card.querySelector('.story-text-in')?.value.trim() || ''
    }));
  }

  renderEditorGalleryList() {
    const container = document.getElementById('ed-gallery-list');
    if (!container) return;
    container.innerHTML = this.draftGallery
      .map(
        (item, idx) => `
        <div class="dynamic-item-card" data-gallery-edit-idx="${idx}">
          <div class="dynamic-item-card__head">
            <span>Foto #${idx + 1}</span>
            <button type="button" class="dynamic-item-card__remove" data-remove-gallery="${idx}">Hapus</button>
          </div>
          <div class="dynamic-gallery-row">
            <img src="${this.escapeHtml(item.src)}" alt="" class="dynamic-gallery-thumb" />
            <div class="form-group" style="flex:1">
              <label>Keterangan Foto</label>
              <input type="text" class="gal-cap-in" value="${this.escapeHtml(item.caption)}" />
            </div>
          </div>
          <label class="radio-card" style="padding:0.45rem 0.7rem">
            <input type="checkbox" class="gal-wide-in" ${item.wide ? 'checked' : ''} />
            <span>Tampilkan lebar penuh (1 kolom penuh)</span>
          </label>
        </div>
      `
      )
      .join('');
  }

  syncDraftGalleryFromDom() {
    const cards = document.querySelectorAll('#ed-gallery-list .dynamic-item-card');
    if (!cards.length) return;
    this.draftGallery = Array.from(cards).map((card, idx) => ({
      src: this.draftGallery[idx]?.src || '',
      caption: card.querySelector('.gal-cap-in')?.value.trim() || '',
      wide: Boolean(card.querySelector('.gal-wide-in')?.checked)
    }));
  }

  renderEditorBankList() {
    const container = document.getElementById('ed-bank-list');
    if (!container) return;
    container.innerHTML = this.draftBanks
      .map(
        (b, idx) => `
        <div class="dynamic-item-card" data-bank-edit-idx="${idx}">
          <div class="dynamic-item-card__head">
            <span>Rekening #${idx + 1}</span>
            <button type="button" class="dynamic-item-card__remove" data-remove-bank="${idx}">Hapus</button>
          </div>
          <div class="form-group">
            <label>Nama Bank / E-Wallet</label>
            <input type="text" class="bank-name-in" value="${this.escapeHtml(b.bank)}" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Nomor Rekening / HP</label>
              <input type="text" class="bank-num-in" value="${this.escapeHtml(b.number)}" />
            </div>
            <div class="form-group">
              <label>Atas Nama</label>
              <input type="text" class="bank-holder-in" value="${this.escapeHtml(b.holder)}" />
            </div>
          </div>
        </div>
      `
      )
      .join('');
  }

  syncDraftBanksFromDom() {
    const cards = document.querySelectorAll('#ed-bank-list .dynamic-item-card');
    if (!cards.length) return;
    this.draftBanks = Array.from(cards).map((card) => ({
      bank: card.querySelector('.bank-name-in')?.value.trim() || '',
      number: card.querySelector('.bank-num-in')?.value.trim() || '',
      holder: card.querySelector('.bank-holder-in')?.value.trim() || ''
    }));
  }

  scheduleAutoSave() {
    this.updateStorageBadge('Menyimpan...');
    clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = window.setTimeout(() => {
      this.applyEditorFormSubmit(false);
    }, 350);
  }

  async applyEditorFormSubmit(showToastMsg = true) {
    const get = (id, fallback) => document.getElementById(id)?.value.trim() || fallback;

    this.syncDraftStoryFromDom();
    this.syncDraftGalleryFromDom();
    this.syncDraftBanksFromDom();

    this.config = {
      ...this.config,
      culturalLabel: get('ed-cultural-label', DEFAULT_CONFIG.culturalLabel),
      pepatahTag: get('ed-pepatah-tag', DEFAULT_CONFIG.pepatahTag),
      groomNick: get('ed-groom-nick', DEFAULT_CONFIG.groomNick),
      groomHandle: get('ed-groom-handle', DEFAULT_CONFIG.groomHandle),
      groomFullName: get('ed-groom-full', DEFAULT_CONFIG.groomFullName),
      groomParents: get('ed-groom-parents', DEFAULT_CONFIG.groomParents),
      groomOrigin: get('ed-groom-origin', DEFAULT_CONFIG.groomOrigin),
      groomIg: get('ed-groom-ig', DEFAULT_CONFIG.groomIg),

      brideNick: get('ed-bride-nick', DEFAULT_CONFIG.brideNick),
      brideHandle: get('ed-bride-handle', DEFAULT_CONFIG.brideHandle),
      brideFullName: get('ed-bride-full', DEFAULT_CONFIG.brideFullName),
      brideParents: get('ed-bride-parents', DEFAULT_CONFIG.brideParents),
      brideOrigin: get('ed-bride-origin', DEFAULT_CONFIG.brideOrigin),
      brideIg: get('ed-bride-ig', DEFAULT_CONFIG.brideIg),

      eventIso: get('ed-event-iso', DEFAULT_CONFIG.eventIso),
      cityLabel: get('ed-city', DEFAULT_CONFIG.cityLabel),

      akadDate: get('ed-akad-date', DEFAULT_CONFIG.akadDate),
      akadTime: get('ed-akad-time', DEFAULT_CONFIG.akadTime),
      akadVenue: get('ed-akad-venue', DEFAULT_CONFIG.akadVenue),
      akadAddress: get('ed-akad-address', DEFAULT_CONFIG.akadAddress),
      akadMapUrl: get('ed-akad-map', DEFAULT_CONFIG.akadMapUrl),

      resepsiDate: get('ed-resepsi-date', DEFAULT_CONFIG.resepsiDate),
      resepsiTime: get('ed-resepsi-time', DEFAULT_CONFIG.resepsiTime),
      resepsiVenue: get('ed-resepsi-venue', DEFAULT_CONFIG.resepsiVenue),
      resepsiAddress: get('ed-resepsi-address', DEFAULT_CONFIG.resepsiAddress),
      resepsiMapUrl: get('ed-resepsi-map', DEFAULT_CONFIG.resepsiMapUrl),

      dressCodeText: get('ed-dresscode', DEFAULT_CONFIG.dressCodeText),
      footerFamily: get('ed-footer-family', DEFAULT_CONFIG.footerFamily),
      giftAddress: get('ed-gift-address', DEFAULT_CONFIG.giftAddress),

      loveStory: this.draftStory.filter((s) => s.title || s.text),
      gallery: this.draftGallery.filter((g) => g.src),
      banks: this.draftBanks.filter((b) => b.bank && b.number),
      ...this.draftPhotos
    };

    if (await this.saveConfig()) {
      this.draftPhotos = {};
      this.updateSharePreview();
      if (showToastMsg) {
        this.showToast(
          this.serverMode
            ? 'Semua data undangan tersimpan permanen di server!'
            : 'Semua data undangan berhasil disimpan!'
        );
      }
    }
  }

  syncAudioEditorUI(preferredMode) {
    const mode =
      preferredMode ||
      (this.sound.mode === 'custom' || this.config.audioMode === 'custom' ? 'custom' : 'synth');
    const synthRadio = document.querySelector('input[name="audioSource"][value="synth"]');
    const customRadio = document.querySelector('input[name="audioSource"][value="custom"]');
    const customBox = document.getElementById('custom-audio-box');
    const savedStatus = document.getElementById('saved-audio-status');
    const clearBtn = document.getElementById('clear-custom-audio-btn');
    const volSlider = document.getElementById('audio-volume');

    if (synthRadio && customRadio) {
      synthRadio.checked = mode === 'synth';
      customRadio.checked = mode === 'custom';
    }
    if (customBox) {
      if (mode === 'custom') customBox.removeAttribute('hidden');
      else customBox.setAttribute('hidden', '');
    }
    if (savedStatus) {
      savedStatus.textContent = this.sound.customTrackTitle
        ? `Audio tersimpan: ${this.sound.customTrackTitle} (tetap tersimpan saat reload)`
        : 'Pilih file MP3/WAV/OGG dari perangkat Anda untuk mengganti backsound.';
    }
    if (clearBtn) {
      if (this.sound.customTrackTitle) clearBtn.removeAttribute('hidden');
      else clearBtn.setAttribute('hidden', '');
    }
    if (volSlider) {
      volSlider.value = String(Math.round((this.config.audioVolume ?? 0.65) * 100));
    }
    this.syncAudioPreviewUI({
      isPlaying: this.sound.isPlaying,
      trackLabel: this.sound.getTrackLabel()
    });
  }

  populateGitHubForm() {
    const gh = loadGitHubSettings();
    const repoEl = document.getElementById('gh-owner-repo');
    const branchEl = document.getElementById('gh-branch');
    const tokenEl = document.getElementById('gh-token');
    if (repoEl) repoEl.value = gh.ownerRepo;
    if (branchEl) branchEl.value = gh.branch;
    if (tokenEl) tokenEl.value = gh.token;
  }

  async handleGitHubPublish() {
    const btn = document.getElementById('publish-github-btn');
    const statusEl = document.getElementById('gh-publish-status');
    const ownerRepo = document.getElementById('gh-owner-repo')?.value.trim();
    const branch = document.getElementById('gh-branch')?.value.trim() || 'main';
    const token = document.getElementById('gh-token')?.value.trim();
    const includeAudio = Boolean(document.getElementById('gh-include-audio')?.checked);

    saveGitHubSettings({ ownerRepo, branch, token });

    // Sync any unsaved form edits before publishing
    await this.applyEditorFormSubmit(false);

    if (btn) btn.disabled = true;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.classList.add('is-empty');
      statusEl.textContent = 'Mengirim data/config.json ke GitHub...';
    }

    try {
      const audioRecord =
        includeAudio && this.config.audioMode === 'custom'
          ? await this.sound.getSavedCustomBlobRecord()
          : null;

      const res = await publishToGitHub({
        ownerRepo,
        branch,
        token,
        config: this.config,
        audioRecord,
        includeAudio
      });

      this.config = res.updatedConfig;
      await persistConfig(this.config, this.serverMode);

      if (statusEl) {
        statusEl.classList.remove('is-empty');
        statusEl.innerHTML = res.commitUrl
          ? `Berhasil disimpan ke <code>data/config.json</code>! <a href="${this.escapeHtml(res.commitUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;margin-left:6px;">Lihat Commit</a>`
          : 'Berhasil disimpan ke data/config.json! GitHub Pages akan aktif dalam ±15–30 detik.';
      }
      this.showToast('Data undangan berhasil dipublish ke GitHub!');
    } catch (err) {
      if (statusEl) {
        statusEl.classList.add('is-empty');
        statusEl.textContent = err?.message || 'Gagal publish ke GitHub.';
      }
      this.showToast(err?.message || 'Gagal publish ke GitHub.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  syncAudioPreviewUI(state) {
    const nowEl = document.getElementById('admin-audio-now');
    const btnEl = document.getElementById('admin-audio-test-btn');
    if (nowEl) nowEl.textContent = `Backsound: ${state.trackLabel}`;
    if (btnEl) btnEl.textContent = state.isPlaying ? 'Jeda Pratinjau' : 'Putar Pratinjau';
  }

  compressImageFile(file, maxWidth = 960, quality = 0.82) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  exportDefaultConfigJs() {
    const helpers =
      `export const STORAGE_CONFIG_KEY = '${STORAGE_CONFIG_KEY}';\n` +
      `export const STORAGE_WISHES_KEY = 'minang_wedding_wishes_v1';\n` +
      `export const STORAGE_GUESTS_KEY = '${STORAGE_GUESTS_KEY}';\n\n` +
      `export function normalizeWhatsAppNumber(raw) {\n` +
      `  let digits = String(raw || '').replace(/\\D/g, '');\n` +
      `  if (!digits) return '';\n` +
      `  if (digits.startsWith('0')) digits = '62' + digits.slice(1);\n` +
      `  else if (digits.startsWith('8')) digits = '62' + digits;\n` +
      `  return digits;\n` +
      `}\n\n` +
      `export function buildInvitationShareUrl(baseHref, guestName, themeId) {\n` +
      `  const url = new URL('./index.html', baseHref);\n` +
      `  url.search = '';\n` +
      `  if (guestName && guestName.trim()) url.searchParams.set('to', guestName.trim());\n` +
      `  if (themeId) url.searchParams.set('theme', themeId);\n` +
      `  return url.toString();\n` +
      `}\n\n`;
    const content =
      `${helpers}export const DEFAULT_CONFIG = ${JSON.stringify(this.config, null, 2)};\n\n` +
      `export const DEFAULT_WISHES = ${JSON.stringify(DEFAULT_WISHES, null, 2)};\n`;
    const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'default-config.js';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast('File default-config.js diunduh! Ganti file di js/data/ jika deploy statis.');
  }

  exportConfigJson() {
    const blob = new Blob([JSON.stringify(this.config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `undangan-${this.config.groomNick.toLowerCase()}-${this.config.brideNick.toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast('File data undangan (.json) diunduh.');
  }

  importConfigJson(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        this.config = { ...DEFAULT_CONFIG, ...imported };
        applyTheme(this.config.themeId);
        this.saveConfig();
        this.renderThemeOptions();
        this.populateForm();
        this.syncAudioEditorUI();
        this.showToast('Data undangan berhasil dimuat!');
      } catch {
        this.showToast('Format file JSON tidak valid.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  async copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(successMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.showToast(successMsg);
    }
  }

  showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.removeAttribute('hidden');
    clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      toast.setAttribute('hidden', '');
    }, 3000);
  }

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new WeddingAdminApp();
});
