/* ─── CONFIGURATION ───────────────────────────────────────────────────────
   Update these values when integrating with Isio's website and backend.
   ─────────────────────────────────────────────────────────────────────── */
const CONFIG = {
  // Set this to your backend API endpoint to enable server-side storage.
  // Leave as null to use localStorage only (local demo mode).
  // INTEGRATION: apiEndpoint: 'https://api.isio.com/autism-route/register'
  apiEndpoint: null,

  // Optional API key header sent with POST requests.
  // INTEGRATION: apiKey: 'Bearer your-api-key-here'
  apiKey: null,

  // Email shown in the confirmation (replace with real Isio contact)
  contactEmail: 'accessibility@isio.com',

  // Google Maps URL for the Isio Edinburgh office
  googleMapsUrl: 'https://maps.google.com/?q=6+St+Andrew+Square,+Edinburgh,+EH2+2BD',

  // Admin PIN — must match admin.js CONFIG.adminPin
  // INTEGRATION: Change this before going live. Store server-side in production.
  adminPin: '2024',
};

/* ─── STORAGE KEY ─────────────────────────────────────────────────────── */
const STORAGE_KEY = 'isio_afar_registrations';

/* ─── UTILITIES ───────────────────────────────────────────────────────── */

/** Generate a reference number: ISIO-YYYY-XXXXX */
function generateRef() {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no confusable chars
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ISIO-${year}-${code}`;
}

/** Collect checked values from a group of checkboxes by name */
function getChecked(name) {
  return [...document.querySelectorAll(`input[name="${name}"]:checked`)]
    .map(el => el.value);
}

/** Show an error message on a field */
function setError(inputId, message) {
  const input = document.getElementById(inputId);
  const errorEl = document.getElementById(`${inputId}-error`);
  if (input) input.setAttribute('aria-invalid', 'true');
  if (errorEl) errorEl.textContent = message;
}

/** Clear an error message on a field */
function clearError(inputId) {
  const input = document.getElementById(inputId);
  const errorEl = document.getElementById(`${inputId}-error`);
  if (input) input.removeAttribute('aria-invalid');
  if (errorEl) errorEl.textContent = '';
}

/* ─── FORM VALIDATION ─────────────────────────────────────────────────── */
function validateForm() {
  let valid = true;

  clearError('full-name');
  clearError('email');
  clearError('role');
  clearError('confirm');

  const name = document.getElementById('full-name').value.trim();
  if (!name) {
    setError('full-name', 'Please enter your full name.');
    valid = false;
  }

  const email = document.getElementById('email').value.trim();
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email) {
    setError('email', 'Please enter your email address.');
    valid = false;
  } else if (!emailRe.test(email)) {
    setError('email', 'Please enter a valid email address.');
    valid = false;
  }

  const role = document.getElementById('role').value.trim();
  if (!role) {
    setError('role', 'Please enter the role you are applying for.');
    valid = false;
  }

  const confirm = document.getElementById('confirm').checked;
  if (!confirm) {
    setError('confirm', 'Please tick this box to confirm you understand the assessment criteria.');
    valid = false;
  }

  return valid;
}

/* ─── SAVE REGISTRATION ───────────────────────────────────────────────── */
function saveRegistration(data) {
  // Save locally
  try {
    const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    existing.push(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch (e) {
    // localStorage unavailable — continue anyway
  }

  // Post to API if configured
  if (CONFIG.apiEndpoint) {
    const headers = { 'Content-Type': 'application/json' };
    if (CONFIG.apiKey) headers['Authorization'] = CONFIG.apiKey;

    fetch(CONFIG.apiEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    }).catch(() => {
      // Fail silently — local copy already saved
    });
  }
}

/* ─── FORM SUBMISSION ─────────────────────────────────────────────────── */
function handleSubmit(e) {
  e.preventDefault();

  if (!validateForm()) {
    // Scroll to first error
    const firstError = document.querySelector('[aria-invalid="true"]');
    if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const btn = document.getElementById('submit-btn');
  const label = document.getElementById('submit-label');
  btn.setAttribute('data-loading', '');
  label.textContent = 'Submitting…';

  const refNumber = generateRef();

  const registration = {
    ref: refNumber,
    submittedAt: new Date().toISOString(),
    fullName: document.getElementById('full-name').value.trim(),
    preferredName: document.getElementById('preferred-name').value.trim(),
    email: document.getElementById('email').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    role: document.getElementById('role').value.trim(),
    appRef: document.getElementById('app-ref').value.trim(),
    commPrefs: getChecked('commPref'),
    adjustments: getChecked('adjustments'),
    additional: document.getElementById('additional').value.trim(),
    status: 'pending',
  };

  // Small delay to give async operations a moment
  setTimeout(() => {
    saveRegistration(registration);
    btn.removeAttribute('data-loading');
    label.textContent = 'Submit questionnaire';
    showModal(refNumber);
    document.getElementById('accessibility-form').reset();
  }, 600);
}

/* ─── MODAL ───────────────────────────────────────────────────────────── */
function showModal(refNumber) {
  const overlay = document.getElementById('modal-overlay');
  const refEl = document.getElementById('ref-number');
  refEl.textContent = refNumber;
  overlay.hidden = false;
  document.body.style.overflow = 'hidden';

  // Focus the modal for keyboard/screen reader users
  const modal = document.getElementById('modal-box');
  if (modal) modal.focus();
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.hidden = true;
  document.body.style.overflow = '';
}

/* ─── COPY REFERENCE NUMBER ──────────────────────────────────────────── */
function initCopyRef() {
  const copyBtn = document.getElementById('copy-ref');
  if (!copyBtn) return;

  copyBtn.addEventListener('click', () => {
    const ref = document.getElementById('ref-number').textContent;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(ref).then(() => {
        copyBtn.innerHTML = '<svg data-lucide="check" width="14" height="14"></svg> Copied!';
        lucide.createIcons();
        setTimeout(() => {
          copyBtn.innerHTML = '<svg data-lucide="copy" width="14" height="14"></svg> Copy';
          lucide.createIcons();
        }, 2000);
      });
    }
  });
}

/* ─── NAVIGATION ──────────────────────────────────────────────────────── */
function initNav() {
  const toggle = document.querySelector('.nav-toggle');
  const mobileNav = document.getElementById('main-nav-mobile');
  if (!toggle || !mobileNav) return;

  toggle.addEventListener('click', () => {
    const isOpen = !mobileNav.hidden;
    mobileNav.hidden = isOpen;
    toggle.setAttribute('aria-expanded', String(!isOpen));
    toggle.setAttribute('aria-label', isOpen ? 'Open menu' : 'Close menu');
  });

  // Close mobile nav when a link is clicked
  mobileNav.querySelectorAll('.mobile-link').forEach(link => {
    link.addEventListener('click', () => {
      mobileNav.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    });
  });

  // Sticky header shadow on scroll
  const header = document.getElementById('site-header');
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 10);
  }, { passive: true });
}

/* ─── GOOGLE MAPS LINK ────────────────────────────────────────────────── */
function initMapLink() {
  const link = document.getElementById('map-link');
  if (link && CONFIG.googleMapsUrl) {
    link.href = CONFIG.googleMapsUrl;
  }
}

/* ─── INLINE VALIDATION ───────────────────────────────────────────────── */
function initInlineValidation() {
  ['full-name', 'email', 'role'].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener('blur', () => {
      // Re-run just for this field
      clearError(id);
      if (!input.value.trim()) {
        setError(id, input.id === 'email'
          ? 'Please enter your email address.'
          : id === 'role'
            ? 'Please enter the role you are applying for.'
            : 'Please enter your full name.');
      } else if (id === 'email') {
        const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRe.test(input.value.trim())) {
          setError('email', 'Please enter a valid email address.');
        }
      }
    });
  });
}

/* ─── INIT ────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  // Lucide icons
  lucide.createIcons();

  // Form
  const form = document.getElementById('accessibility-form');
  if (form) form.addEventListener('submit', handleSubmit);

  // Modal close
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  initCopyRef();
  initNav();
  initMapLink();
  initInlineValidation();
});
