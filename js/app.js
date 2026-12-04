import {
  DEFAULT_CONFIG,
  DEFAULT_WISHES,
  STORAGE_CONFIG_KEY,
  STORAGE_WISHES_KEY
} from './data/default-config.js';
import { THEME_REGISTRY, applyTheme } from './themes/registry.js';
import { hydrateOrnaments } from './themes/ornaments.js';
import { SoundEngine } from './audio/sound-engine.js';

class WeddingInvitationApp {
  constructor() {
    this.config = this.loadConfig();
    this.wishes = this.loadWishes();
    this.wishFilter = 'all';
    this.lightboxIndex = 0;
    this.countdownTimer = null;
    this.lastSecValue = null;
    this.sound = new SoundEngine();
    this.burstParticles = [];

    this.init();
  }

  async init() {
    this.applyQueryParams();
    hydrateOrnaments();
    applyTheme(this.config.themeId);
    this.renderAll();
    this.bindEvents();
    this.initRevealObserver();
    this.initScrollEffects();
    this.initParticles();
    this.startCountdown();

    this.sound.onStateChange = (state) => this.syncMusicUI(state);
    await this.sound.restoreSavedAudio(this.config.audioMode, this.config.audioVolume);
  }

  loadConfig() {
    try {
      const saved = localStorage.getItem(STORAGE_CONFIG_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          loveStory: Array.isArray(parsed.loveStory) ? parsed.loveStory : [...DEFAULT_CONFIG.loveStory],
          gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [...DEFAULT_CONFIG.gallery],
          banks: Array.isArray(parsed.banks) ? parsed.banks : [...DEFAULT_CONFIG.banks]
        };
      }
    } catch {
      // Ignore storage errors
    }
    return structuredClone(DEFAULT_CONFIG);
  }

  saveConfig() {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(this.config));
    } catch {
      // Ignore storage errors
    }
  }

  loadWishes() {
    try {
      const saved = localStorage.getItem(STORAGE_WISHES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [...DEFAULT_WISHES];
  }

  saveWishes() {
    try {
      localStorage.setItem(STORAGE_WISHES_KEY, JSON.stringify(this.wishes));
    } catch {
      // Ignore storage errors
    }
  }

  applyQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const toGuest = params.get('to');
    const themeParam = params.get('theme');

    this.guestName = toGuest && toGuest.trim() ? toGuest.trim() : 'Tamu Undangan Terhormat';

    if (themeParam) {
      const found = THEME_REGISTRY.find((t) => t.id === themeParam && t.status === 'active');
      if (found) {
        this.config.themeId = found.id;
      }
    }
  }

  renderAll() {
    const monogram = `${(this.config.groomNick || 'R')[0]}&${(this.config.brideNick || 'A')[0]}`;
    const formattedDate = this.formatIndonesianDate(this.config.eventIso);

    const fieldMap = {
      ...this.config,
      monogram,
      dateDisplay: formattedDate
    };

    document.querySelectorAll('[data-field]').forEach((el) => {
      const key = el.getAttribute('data-field');
      if (fieldMap[key] !== undefined) {
        el.textContent = fieldMap[key];
      }
    });

    document.querySelectorAll('[data-field-href]').forEach((el) => {
      const key = el.getAttribute('data-field-href');
      if (this.config[key]) {
        el.setAttribute('href', this.config[key]);
      }
    });

    document.querySelectorAll('[data-field-src]').forEach((el) => {
      const key = el.getAttribute('data-field-src');
      if (this.config[key]) {
        el.setAttribute('src', this.config[key]);
      }
    });

    document.title = `Undangan Pernikahan ${this.config.groomNick} & ${this.config.brideNick} — Adat Minang`;

    const guestDisplay = document.getElementById('guest-name-display');
    const rsvpNameInput = document.getElementById('rsvp-name');
    if (guestDisplay) guestDisplay.textContent = this.guestName;
    if (rsvpNameInput && this.guestName !== 'Tamu Undangan Terhormat' && !rsvpNameInput.value) {
      rsvpNameInput.value = this.guestName;
    }

    this.renderStory();
    this.renderGallery();
    this.renderGiftCards();
    this.renderWishes();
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

  renderStory() {
    const container = document.getElementById('story-timeline');
    if (!container) return;
    container.innerHTML = this.config.loveStory
      .map(
        (item) => `
        <article class="timeline-item stagger-item reveal">
          <span class="timeline-item__date">${this.escapeHtml(item.date)}</span>
          <h3 class="timeline-item__title">${this.escapeHtml(item.title)}</h3>
          <p class="timeline-item__text">${this.escapeHtml(item.text)}</p>
        </article>
      `
      )
      .join('');
  }

  renderGallery() {
    const grid = document.getElementById('gallery-grid');
    if (!grid) return;
    grid.innerHTML = this.config.gallery
      .map(
        (item, idx) => `
        <button type="button" class="gallery-card stagger-item ${item.wide ? 'gallery-card--wide' : ''}" data-gallery-idx="${idx}" aria-label="Lihat foto: ${this.escapeHtml(item.caption)}">
          <img src="${this.escapeHtml(item.src)}" alt="${this.escapeHtml(item.caption)}" loading="lazy" />
          <span class="gallery-card__cap">${this.escapeHtml(item.caption)}</span>
        </button>
      `
      )
      .join('');
  }

  renderGiftCards() {
    const container = document.getElementById('gift-cards');
    if (!container) return;
    container.innerHTML = this.config.banks
      .map(
        (b, idx) => `
        <div class="bank-card">
          <div class="bank-card__top">
            <span class="bank-card__name">${this.escapeHtml(b.bank)}</span>
            <button type="button" class="btn-outline btn-sm copy-raw-btn" data-copy-value="${this.escapeHtml(b.number.replace(/\s+/g, ''))}">
              Salin
            </button>
          </div>
          <div class="bank-card__num" id="bank-num-${idx}">${this.escapeHtml(b.number)}</div>
          <div class="bank-card__holder">${this.escapeHtml(b.holder)}</div>
        </div>
      `
      )
      .join('');
  }

  renderWishes() {
    const list = document.getElementById('wishes-list');
    const statHadir = document.getElementById('stat-hadir');
    const statRagu = document.getElementById('stat-ragu');
    const statTidak = document.getElementById('stat-tidak');

    const counts = { hadir: 0, ragu: 0, tidak: 0 };
    this.wishes.forEach((w) => {
      if (counts[w.status] !== undefined) counts[w.status] += 1;
    });

    if (statHadir) statHadir.textContent = String(counts.hadir);
    if (statRagu) statRagu.textContent = String(counts.ragu);
    if (statTidak) statTidak.textContent = String(counts.tidak);

    if (!list) return;
    const filtered =
      this.wishFilter === 'all'
        ? this.wishes
        : this.wishes.filter((w) => w.status === this.wishFilter);

    if (filtered.length === 0) {
      list.innerHTML = `<div class="wish-card"><p class="wish-card__body">Belum ada ucapan untuk kategori ini.</p></div>`;
      return;
    }

    const labelMap = {
      hadir: 'Hadir',
      ragu: 'Masih Ragu',
      tidak: 'Berhalangan'
    };

    list.innerHTML = filtered
      .map(
        (w) => `
        <article class="wish-card">
          <div class="wish-card__head">
            <span class="wish-card__author">${this.escapeHtml(w.name)}${w.status === 'hadir' && w.pax ? ` (${this.escapeHtml(w.pax)} org)` : ''}</span>
            <span class="wish-badge wish-badge--${this.escapeHtml(w.status)}">${labelMap[w.status] || 'Tamu'}</span>
          </div>
          <p class="wish-card__body">${this.escapeHtml(w.message)}</p>
          <p class="wish-card__time">${this.escapeHtml(w.createdAt)}</p>
        </article>
      `
      )
      .join('');
  }

  bindEvents() {
    document.getElementById('open-invitation-btn')?.addEventListener('click', () => this.openInvitation());

    // Music Controls (Tap disc or track label toggles play/pause)
    document.getElementById('music-toggle-btn')?.addEventListener('click', () => this.sound.toggle());
    document.getElementById('music-meta-btn')?.addEventListener('click', () => this.sound.toggle());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.sound.isPlaying) {
        this.wasPlayingBeforeHide = true;
        this.sound.pause();
      } else if (!document.hidden && this.wasPlayingBeforeHide) {
        this.wasPlayingBeforeHide = false;
        this.sound.play();
      }
    });

    // Live sync if admin.html updates config in another tab
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_CONFIG_KEY) {
        this.config = this.loadConfig();
        applyTheme(this.config.themeId);
        this.renderAll();
        this.startCountdown();
        this.initRevealObserver();
      }
    });

    // Save to Calendar (.ics)
    document.getElementById('save-calendar-btn')?.addEventListener('click', () => this.downloadCalendarICS());

    // Digital Gift Toggle & Copy
    document.getElementById('toggle-gift-btn')?.addEventListener('click', () => {
      const panel = document.getElementById('gift-panel');
      if (!panel) return;
      if (panel.hasAttribute('hidden')) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });

    document.addEventListener('click', (e) => {
      const copyRawBtn = e.target.closest('.copy-raw-btn');
      if (copyRawBtn) {
        this.copyText(copyRawBtn.getAttribute('data-copy-value'), 'Nomor rekening berhasil disalin!');
        return;
      }
      const copyTargetBtn = e.target.closest('[data-copy-target]');
      if (copyTargetBtn) {
        const key = copyTargetBtn.getAttribute('data-copy-target');
        this.copyText(this.config[key] || '', 'Alamat berhasil disalin!');
      }
    });

    // Gallery Lightbox
    document.getElementById('gallery-grid')?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-gallery-idx]');
      if (!card) return;
      this.openLightbox(Number(card.getAttribute('data-gallery-idx')));
    });

    document.getElementById('lightbox-close')?.addEventListener('click', () => this.closeLightbox());
    document.getElementById('lightbox-prev')?.addEventListener('click', () => this.stepLightbox(-1));
    document.getElementById('lightbox-next')?.addEventListener('click', () => this.stepLightbox(1));
    document.getElementById('lightbox-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-modal') this.closeLightbox();
    });

    // RSVP Form
    const rsvpStatus = document.getElementById('rsvp-status');
    const rsvpPaxGroup = document.getElementById('rsvp-pax-group');
    rsvpStatus?.addEventListener('change', () => {
      if (rsvpPaxGroup) {
        rsvpPaxGroup.style.display = rsvpStatus.value === 'tidak' ? 'none' : 'flex';
      }
    });

    document.getElementById('rsvp-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('rsvp-name').value.trim();
      const status = document.getElementById('rsvp-status').value;
      const pax = status === 'tidak' ? '' : document.getElementById('rsvp-pax').value;
      const message = document.getElementById('rsvp-message').value.trim();

      if (!name || !message) return;

      this.wishes.unshift({
        id: `w-${Date.now()}`,
        name,
        status,
        pax,
        message,
        createdAt: 'Baru saja'
      });
      this.saveWishes();
      this.renderWishes();
      e.target.reset();
      if (rsvpPaxGroup) rsvpPaxGroup.style.display = 'flex';
      this.showToast('Terima kasih! Ucapan & konfirmasi Anda telah tersimpan.');
    });

    document.querySelectorAll('[data-wish-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('[data-wish-filter]').forEach((c) => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        this.wishFilter = chip.getAttribute('data-wish-filter');
        this.renderWishes();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeLightbox();
      }
    });
  }

  openInvitation() {
    const cover = document.getElementById('cover-gate');
    const main = document.getElementById('invitation-main');
    const dock = document.getElementById('floating-dock');

    cover?.classList.add('is-opening');
    document.body.classList.remove('cover-locked');

    if (main) main.removeAttribute('hidden');
    if (dock) dock.removeAttribute('hidden');

    this.triggerGoldBurst();
    this.sound.play();

    window.setTimeout(() => {
      if (cover) cover.style.display = 'none';
      window.scrollTo({ top: 0, behavior: 'instant' });
      this.initRevealObserver();
    }, 820);
  }

  triggerGoldBurst() {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.6;
    for (let i = 0; i < 28; i += 1) {
      const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.25;
      const speed = 1.6 + Math.random() * 3.8;
      this.burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        r: 1.8 + Math.random() * 2.8,
        life: 1
      });
    }
  }

  syncMusicUI(state) {
    const widget = document.getElementById('music-widget');
    const statusText = document.getElementById('music-status-text');
    const trackTitle = document.getElementById('music-track-title');

    if (widget) widget.classList.toggle('is-playing', state.isPlaying);
    if (statusText) statusText.textContent = state.isPlaying ? 'Musik Aktif' : 'Musik Dijeda';
    if (trackTitle) trackTitle.textContent = state.trackLabel;
  }

  startCountdown() {
    if (this.countdownTimer) clearInterval(this.countdownTimer);

    const update = () => {
      const target = new Date(this.config.eventIso).getTime();
      const now = Date.now();
      const diff = Math.max(0, target - now);

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const mins = Math.floor((diff / (1000 * 60)) % 60);
      const secs = Math.floor((diff / 1000) % 60);

      const pad = (n) => String(n).padStart(2, '0');
      const dEl = document.getElementById('cd-days');
      const hEl = document.getElementById('cd-hours');
      const mEl = document.getElementById('cd-mins');
      const sEl = document.getElementById('cd-secs');

      if (dEl) dEl.textContent = pad(days);
      if (hEl) hEl.textContent = pad(hours);
      if (mEl) mEl.textContent = pad(mins);
      if (sEl) {
        const nextSec = pad(secs);
        if (this.lastSecValue !== nextSec) {
          sEl.textContent = nextSec;
          sEl.classList.remove('tick-pop');
          void sEl.offsetWidth;
          sEl.classList.add('tick-pop');
          this.lastSecValue = nextSec;
        }
      }
    };

    update();
    this.countdownTimer = window.setInterval(update, 1000);
  }

  downloadCalendarICS() {
    const start = new Date(this.config.eventIso);
    if (Number.isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Undangan Minang//ID',
      'BEGIN:VEVENT',
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:Pernikahan ${this.config.groomNick} & ${this.config.brideNick} (Adat Minang)`,
      `LOCATION:${this.config.resepsiVenue}, ${this.config.resepsiAddress}`,
      `DESCRIPTION:Baralek Gadang & Akad Nikah ${this.config.groomFullName} & ${this.config.brideFullName}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pernikahan-${this.config.groomNick.toLowerCase()}-${this.config.brideNick.toLowerCase()}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast('Jadwal acara diunduh untuk kalender Anda.');
  }

  openModal(id) {
    document.getElementById(id)?.removeAttribute('hidden');
  }

  closeModal(id) {
    document.getElementById(id)?.setAttribute('hidden', '');
  }

  openLightbox(index) {
    this.lightboxIndex = index;
    this.updateLightbox();
    document.getElementById('lightbox-modal')?.removeAttribute('hidden');
  }

  closeLightbox() {
    document.getElementById('lightbox-modal')?.setAttribute('hidden', '');
  }

  stepLightbox(delta) {
    const len = this.config.gallery.length;
    if (!len) return;
    this.lightboxIndex = (this.lightboxIndex + delta + len) % len;
    this.updateLightbox();
  }

  updateLightbox() {
    const item = this.config.gallery[this.lightboxIndex];
    if (!item) return;
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    if (img) {
      img.src = item.src;
      img.alt = item.caption;
    }
    if (cap) cap.textContent = item.caption;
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

  initRevealObserver() {
    const els = document.querySelectorAll('.reveal, .stagger-item');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    els.forEach((el) => observer.observe(el));
  }

  initScrollEffects() {
    const bar = document.getElementById('scroll-progress-bar');
    const navLinks = Array.from(document.querySelectorAll('.quick-nav__item'));
    const sections = navLinks
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);

    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
      if (bar) bar.style.width = `${pct}%`;

      let currentId = sections[0]?.id;
      const offset = window.scrollY + window.innerHeight * 0.35;
      sections.forEach((sec) => {
        if (sec.offsetTop <= offset) currentId = sec.id;
      });
      navLinks.forEach((a) => {
        a.classList.toggle('is-active', a.getAttribute('href') === `#${currentId}`);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  initParticles() {
    const canvas = document.getElementById('petal-canvas');
    if (!canvas) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 22 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.4 + Math.random() * 2.6,
      vy: 0.25 + Math.random() * 0.45,
      vx: (Math.random() - 0.5) * 0.38,
      alpha: 0.2 + Math.random() * 0.45
    }));

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Ambient floating gold dust
      particles.forEach((p) => {
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.y * 0.015) * 0.2;
        if (p.y > canvas.height + 10) {
          p.y = -10;
          p.x = Math.random() * canvas.width;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(242, 210, 114, ${p.alpha})`;
        ctx.fill();
      });

      // Celebratory burst particles when opening invitation
      for (let i = this.burstParticles.length - 1; i >= 0; i -= 1) {
        const b = this.burstParticles[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.04;
        b.life -= 0.018;
        if (b.life <= 0) {
          this.burstParticles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 232, 158, ${b.life})`;
        ctx.fill();
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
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
  new WeddingInvitationApp();
});
