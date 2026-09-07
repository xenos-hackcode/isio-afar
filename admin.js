/* ─── CONFIG ──────────────────────────────────────────────────────────────
   INTEGRATION: Replace PIN auth with proper server-side session auth.
   INTEGRATION: Set apiEndpoint to read registrations from your backend.
   ─────────────────────────────────────────────────────────────────────── */
const CONFIG = {
  adminPin: '2024',
  storageKey: 'isio_afar_registrations',
  apiEndpoint: null,
  apiKey: null,
};

const ADJUSTMENT_LABELS = {
  'questions-advance':  'Questions in advance',
  'extra-time':         'Extra time',
  'quiet-room':         'Quiet room',
  'breaks':             'Breaks',
  'one-to-one':         '1-to-1',
  'lighting':           'Lighting',
  'printed-questions':  'Printed Qs',
  'sensory-aids':       'Sensory aids',
  'unsure':             'Will discuss',
};

const COMM_LABELS = {
  'email-only':  'Email only',
  'phone':       'Phone',
  'sms':         'SMS',
  'written-qa':  'Written Q&A',
  'discuss':     'Discuss with me',
};

/* ─── STATE ───────────────────────────────────────────────────────────── */
let allRegistrations = [];
let activeFilter = 'all';
let lastFocusedRow = null;

function createIcons() {
  if (window.lucide) window.lucide.createIcons();
}

/* ─── ESCAPE HTML — used everywhere before inserting into innerHTML ────── */
function escHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ─── SAFE LABEL — look up a code; escape the fallback if unknown ─────── */
function safeLabel(map, key) {
  return map[key] ? escHtml(map[key]) : escHtml(key);
}

/* ─── CSV CELL — prevent formula injection when opened in Excel ────────── */
function csvCell(v) {
  let s = (v == null ? '' : String(v)).replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s}"`;
}

/* ─── LOAD REGISTRATIONS ──────────────────────────────────────────────── */
async function loadRegistrations() {
  if (CONFIG.apiEndpoint) {
    try {
      const headers = {};
      if (CONFIG.apiKey) headers['Authorization'] = CONFIG.apiKey;
      const res = await fetch(CONFIG.apiEndpoint, { headers });
      if (res.ok) {
        allRegistrations = await res.json();
        return;
      }
    } catch (e) { /* fall through */ }
  }
  try {
    allRegistrations = JSON.parse(localStorage.getItem(CONFIG.storageKey) || '[]');
  } catch (e) {
    allRegistrations = [];
  }
}

/* ─── SAVE BACK ───────────────────────────────────────────────────────── */
function saveRegistrations() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(allRegistrations));
  } catch (e) {}
}

/* ─── FORMAT DATE ─────────────────────────────────────────────────────── */
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/* ─── IS TODAY ────────────────────────────────────────────────────────── */
function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate();
}

/* ─── RENDER TABLE ────────────────────────────────────────────────────── */
function renderTable(query = '', filter = 'all') {
  const tbody = document.getElementById('table-body');
  const emptyState = document.getElementById('empty-state');
  const q = query.toLowerCase().trim();

  const filtered = allRegistrations.filter(r => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'pending' && r.status !== 'arrived') ||
      (filter === 'arrived' && r.status === 'arrived');

    const matchesSearch = !q ||
      (r.fullName || '').toLowerCase().includes(q) ||
      (r.ref || '').toLowerCase().includes(q) ||
      (r.role || '').toLowerCase().includes(q) ||
      (r.email || '').toLowerCase().includes(q);

    return matchesFilter && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.hidden = false;
    updateStats();
    return;
  }
  emptyState.hidden = true;

  tbody.innerHTML = filtered.map(r => {
    const globalIdx = allRegistrations.indexOf(r);

    // Escape all user-supplied values before inserting into HTML
    const adjHtml = (r.adjustments || [])
      .map(a => `<span class="adj-tag">${safeLabel(ADJUSTMENT_LABELS, a)}</span>`)
      .join('') || '<span style="color:var(--c-text-muted);font-size:0.8rem;">None</span>';

    const statusBadge = r.status === 'arrived'
      ? `<span class="status-badge status-arrived"><i data-lucide="check-circle" style="width:12px;height:12px;"></i> Checked in</span>`
      : `<span class="status-badge status-pending"><i data-lucide="clock" style="width:12px;height:12px;"></i> Pending</span>`;

    const checkinBtn = r.status === 'arrived'
      ? `<button class="checkin-btn" disabled>Arrived</button>`
      : `<button class="checkin-btn" onclick="checkIn(event,${globalIdx})">Check in</button>`;

    return `
      <tr
        tabindex="0"
        role="button"
        aria-label="View details for ${escHtml(r.fullName || 'applicant')}"
        data-idx="${globalIdx}"
        onclick="showDetail(${globalIdx})"
        onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();showDetail(${globalIdx});}"
        style="cursor:pointer;"
      >
        <td><span class="ref-badge">${escHtml(r.ref || '—')}</span></td>
        <td>
          <strong>${escHtml(r.fullName || '—')}</strong>
          ${r.preferredName ? `<br><span style="font-size:0.8rem;color:var(--c-text-muted);">Goes by: ${escHtml(r.preferredName)}</span>` : ''}
        </td>
        <td>${escHtml(r.role || '—')}</td>
        <td class="col-email" style="font-size:0.8125rem;">${escHtml(r.email || '—')}</td>
        <td class="col-adjustments"><div class="adjustments-list">${adjHtml}</div></td>
        <td class="col-registered" style="font-size:0.8125rem;white-space:nowrap;">${fmtDate(r.submittedAt)}</td>
        <td>${statusBadge}</td>
        <td onclick="event.stopPropagation()" onkeydown="event.stopPropagation()">${checkinBtn}</td>
      </tr>
    `;
  }).join('');

  createIcons();
  updateStats();
}

/* ─── CHECK IN ────────────────────────────────────────────────────────── */
function checkIn(event, idx) {
  if (event) event.stopPropagation();
  if (!allRegistrations[idx]) return;
  const r = allRegistrations[idx];
  if (confirm(`Check in ${r.fullName} (${r.ref})?`)) {
    allRegistrations[idx].status = 'arrived';
    allRegistrations[idx].arrivedAt = new Date().toISOString();
    saveRegistrations();
    renderTable(document.getElementById('admin-search').value, activeFilter);
  }
}

/* ─── DETAIL PANEL ────────────────────────────────────────────────────── */
function showDetail(idx) {
  const r = allRegistrations[idx];
  if (!r) return;

  lastFocusedRow = document.activeElement;

  document.getElementById('detail-name').textContent = r.fullName || 'Applicant';

  const commsHtml = (r.commPrefs || [])
    .map(c => `<span class="adj-tag">${safeLabel(COMM_LABELS, c)}</span>`)
    .join(' ') || '—';

  const adjHtml = (r.adjustments || [])
    .map(a => `<span class="adj-tag">${safeLabel(ADJUSTMENT_LABELS, a)}</span>`)
    .join(' ') || '<span style="color:var(--c-text-muted)">None selected</span>';

  // All user data passed through escHtml before entering innerHTML
  document.getElementById('detail-body').innerHTML = `
    <table style="width:100%; border-collapse:collapse; font-size:0.9rem;">
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted); width:140px; vertical-align:top;">Reference</td><td><span class="ref-badge">${escHtml(r.ref)}</span></td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Preferred name</td><td>${escHtml(r.preferredName || '—')}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Email</td><td>${escHtml(r.email)}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Phone</td><td>${escHtml(r.phone || '—')}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Role</td><td>${escHtml(r.role)}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">App. reference</td><td>${escHtml(r.appRef || '—')}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Communication</td><td>${commsHtml}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted); vertical-align:top;">Adjustments</td><td><div class="adjustments-list" style="gap:0.4rem;">${adjHtml}</div></td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted); vertical-align:top;">Notes</td><td style="white-space:pre-wrap;">${escHtml(r.additional || '—')}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Status</td><td>${r.status === 'arrived' ? '✅ Checked in ' + fmtDate(r.arrivedAt) : '⏳ Pending'}</td></tr>
      <tr><td style="padding:0.5rem 0; color:var(--c-text-muted);">Registered</td><td>${fmtDate(r.submittedAt)}</td></tr>
    </table>
    ${r.status !== 'arrived' ? `
      <div style="margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="checkIn(null,${idx}); closeDetail();" style="width:100%; justify-content:center;">
          <i data-lucide="check-circle" aria-hidden="true"></i>
          Check in ${escHtml(r.preferredName || r.fullName)}
        </button>
      </div>` : ''}
  `;

  const panel = document.getElementById('detail-panel');
  panel.style.display = 'flex';

  // Move focus into the dialog
  const closeBtn = document.getElementById('detail-close');
  if (closeBtn) closeBtn.focus();

  createIcons();
}

function closeDetail() {
  const panel = document.getElementById('detail-panel');
  panel.style.display = 'none';
  if (lastFocusedRow && typeof lastFocusedRow.focus === 'function') {
    lastFocusedRow.focus();
  }
}

/* Focus trap for detail dialog */
function trapFocus(e) {
  const panel = document.getElementById('detail-panel');
  if (panel.style.display === 'none') return;
  const focusable = [...panel.querySelectorAll(
    'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  )].filter(el => !el.closest('[hidden]'));
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/* ─── STATS ───────────────────────────────────────────────────────────── */
function updateStats() {
  const total = allRegistrations.length;
  // "Checked in today" counts only arrivals marked today
  const arrivedToday = allRegistrations.filter(r => r.status === 'arrived' && isToday(r.arrivedAt)).length;
  const pending = allRegistrations.filter(r => r.status !== 'arrived').length;

  document.getElementById('reg-count').textContent = `${total} registration${total !== 1 ? 's' : ''}`;

  const statsBar = document.getElementById('stats-bar');
  statsBar.innerHTML = [
    { label: 'Total registered', value: total, color: 'var(--c-primary)' },
    { label: 'Pending arrival', value: pending, color: '#F57F17' },
    { label: 'Checked in today', value: arrivedToday, color: 'var(--c-success)' },
  ].map(s => `
    <div style="background:#fff; border:1px solid var(--c-border); border-radius:var(--radius-sm); padding:0.85rem 1.25rem; min-width:140px;">
      <div style="font-size:1.5rem; font-weight:700; color:${s.color};">${s.value}</div>
      <div style="font-size:0.8rem; color:var(--c-text-muted); margin-top:2px;">${escHtml(s.label)}</div>
    </div>
  `).join('');
}

/* ─── EXPORT CSV ──────────────────────────────────────────────────────── */
function exportCSV() {
  if (allRegistrations.length === 0) {
    alert('No registrations to export.');
    return;
  }

  const headers = ['Reference', 'Full Name', 'Preferred Name', 'Email', 'Phone', 'Role',
    'App Reference', 'Communication Prefs', 'Adjustments', 'Additional Notes',
    'Status', 'Registered At', 'Arrived At'];

  const rows = allRegistrations.map(r => [
    r.ref,
    r.fullName,
    r.preferredName,
    r.email,
    r.phone,
    r.role,
    r.appRef,
    (r.commPrefs || []).join('; '),
    (r.adjustments || []).join('; '),
    r.additional,
    r.status || 'pending',
    r.submittedAt,
    r.arrivedAt || '',
  ].map(csvCell));

  const csv = [headers.map(csvCell).join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `isio-afar-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ─── LOGIN ───────────────────────────────────────────────────────────── */
function initLogin() {
  const form = document.getElementById('login-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const pin = document.getElementById('pin-input').value;
    const errorEl = document.getElementById('pin-error');

    if (pin !== CONFIG.adminPin) {
      errorEl.textContent = 'Incorrect PIN. Please try again.';
      document.getElementById('pin-input').value = '';
      document.getElementById('pin-input').focus();
      return;
    }

    errorEl.textContent = '';
    document.getElementById('login-screen').hidden = true;
    document.getElementById('admin-panel').hidden = false;

    await loadRegistrations();
    renderTable('', 'all');
  });
}

/* ─── INIT ────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  createIcons();
  initLogin();

  document.getElementById('admin-search').addEventListener('input', e => {
    renderTable(e.target.value, activeFilter);
  });

  ['all', 'pending', 'arrived'].forEach(f => {
    document.getElementById(`filter-${f}`)?.addEventListener('click', function () {
      activeFilter = f;
      document.querySelectorAll('[id^="filter-"]').forEach(b => {
        b.style.background = '';
        b.style.color = '';
      });
      this.style.background = 'var(--c-primary)';
      this.style.color = '#fff';
      renderTable(document.getElementById('admin-search').value, f);
    });
  });

  document.getElementById('export-btn').addEventListener('click', exportCSV);

  document.getElementById('logout-btn').addEventListener('click', () => {
    document.getElementById('admin-panel').hidden = true;
    document.getElementById('login-screen').hidden = false;
    document.getElementById('pin-input').value = '';
  });

  // Detail panel — close on backdrop click, Escape key, and Tab focus trap
  document.getElementById('detail-close').addEventListener('click', closeDetail);
  document.getElementById('detail-panel').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeDetail();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.getElementById('detail-panel').style.display !== 'none') closeDetail();
    if (e.key === 'Tab' && !document.getElementById('detail-panel').hidden) trapFocus(e);
  });

  // Auto-refresh every 30 seconds
  setInterval(async () => {
    if (!document.getElementById('admin-panel').hidden) {
      await loadRegistrations();
      renderTable(document.getElementById('admin-search').value, activeFilter);
    }
  }, 30000);
});
