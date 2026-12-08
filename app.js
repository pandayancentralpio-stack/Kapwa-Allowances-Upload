/**
 * ============================================================================
 * KAPWA ALLOWANCES FOR UPLOAD - FRONTEND CONTROLLER (GITHUB PAGES)
 * Pandayan Superstores, Inc. - Tilap ng Pagsusuri Central (Central PIO)
 * ============================================================================
 */

const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxgtWkloVaozXtZMIU3Hct-h0gKuEwbyvQb8KETnXWqNnL6nhqISYope9cMOfHl-o2R/exec';

const state = {
  user: null,
  records: [],
  branches: [],
  allowanceTypes: [],
  kapwaNames: [],
  auditLogs: [],
  selectedIds: new Set(),
  pendingPayload: null,
  pendingAuditDecision: null
};

/* ============================================================================
   INITIALIZATION & THEME MANAGEMENT
   ============================================================================ */

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  bindEvents();
  restoreSession();
});

function initTheme() {
  const savedTheme = localStorage.getItem('pandayan_kaw_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('pandayan_kaw_theme', next);
}

function restoreSession() {
  const savedUser = sessionStorage.getItem('pandayan_kaw_user');
  if (savedUser) {
    try {
      state.user = JSON.parse(savedUser);
      enterPortal();
    } catch (e) {
      sessionStorage.removeItem('pandayan_kaw_user');
    }
  }
}

/* ============================================================================
   API HELPER (CORS-SAFE TEXT/PLAIN JSON POST TO GAS)
   ============================================================================ */

async function callGasApi(action, payload = {}, loadingMsg = 'Pinoproseso...') {
  if (!GAS_WEB_APP_URL || GAS_WEB_APP_URL.includes('PASTE_YOUR_GOOGLE')) {
    throw new Error('Hindi pa naka-set ang GAS_WEB_APP_URL sa app.js!');
  }

  showLoading(loadingMsg);
  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload })
    });

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'May nangyaring error sa server.');
    }
    return result.data;
  } finally {
    hideLoading();
  }
}

function showLoading(text = 'Pinoproseso...') {
  document.getElementById('loadingText').textContent = text;
  document.getElementById('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('hidden');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4200);
}

/* ============================================================================
   EVENT LISTENERS
   ============================================================================ */

function bindEvents() {
  // Theme toggles
  document.getElementById('loginThemeToggle').addEventListener('click', toggleTheme);
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  // Login & Logout
  document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);
  document.getElementById('btnLogout').addEventListener('click', handleLogout);

  // Conditional "c/o Another Kapwa" Account Holder Field
  document.getElementById('recipientType').addEventListener('change', (e) => {
    const holderGroup = document.getElementById('accountHolderGroup');
    const holderInput = document.getElementById('accountHolderName');
    if (e.target.value === 'c/o Another Kapwa') {
      holderGroup.classList.remove('hidden');
      holderInput.setAttribute('required', 'required');
    } else {
      holderGroup.classList.add('hidden');
      holderInput.removeAttribute('required');
      holderInput.value = '';
    }
  });

  // Request / Resubmit Form
  document.getElementById('allowanceForm').addEventListener('submit', (e) => {
    e.preventDefault();
    handleFormSubmission(false);
  });
  document.getElementById('btnResetForm').addEventListener('click', resetRequestForm);
  document.getElementById('btnCancelEdit').addEventListener('click', resetRequestForm);

  // Duplicate Warning Force Submit
  document.getElementById('btnForceSubmit').addEventListener('click', () => {
    closeModal('duplicateModal');
    if (state.pendingPayload) {
      executeSubmitPayload(state.pendingPayload, true);
    }
  });

  // Filters & Refresh
  document.getElementById('searchInput').addEventListener('input', renderTable);
  document.getElementById('filterStatus').addEventListener('change', () => {
    state.selectedIds.clear();
    renderTable();
  });
  document.getElementById('filterBranch').addEventListener('change', () => {
    state.selectedIds.clear();
    renderTable();
  });
  document.getElementById('btnRefreshData').addEventListener('click', loadDashboardData);

  // KPI Card Quick Status Filter
  document.querySelectorAll('.kpi-card').forEach(card => {
    card.addEventListener('click', () => {
      const targetStatus = card.getAttribute('data-filter-status');
      const filterSelect = document.getElementById('filterStatus');
      filterSelect.value = filterSelect.value === targetStatus ? 'ALL' : targetStatus;
      state.selectedIds.clear();
      renderTable();
    });
  });

  // Select All Checkbox
  document.getElementById('selectAllCheckbox').addEventListener('change', (e) => {
    const visibleCheckboxes = document.querySelectorAll('.row-checkbox:not(:disabled)');
    visibleCheckboxes.forEach(cb => {
      cb.checked = e.target.checked;
      if (e.target.checked) {
        state.selectedIds.add(cb.value);
      } else {
        state.selectedIds.delete(cb.value);
      }
    });
    updateBatchBar();
  });

  // Batch Action Buttons
  document.getElementById('btnBatchApprove').addEventListener('click', () => openAuditModal([...state.selectedIds], 'APPROVE'));
  document.getElementById('btnBatchReturn').addEventListener('click', () => openAuditModal([...state.selectedIds], 'RETURN'));
  document.getElementById('btnBatchPayrollUpload').addEventListener('click', () => openPayrollModal([...state.selectedIds]));

  // Audit Decision Form Submit
  document.getElementById('auditDecisionForm').addEventListener('submit', handleAuditDecisionSubmit);

  // Payroll Upload Form Submit
  document.getElementById('payrollUploadForm').addEventListener('submit', handlePayrollUploadSubmit);

  // Summary & Audit Trail Modals
  document.getElementById('btnViewSummary').addEventListener('click', openSummaryModal);
  document.getElementById('btnViewAuditTrail').addEventListener('click', () => openAuditTrailModal(''));
  document.getElementById('auditLogSearch').addEventListener('input', renderAuditLogsTable);

  // Modal Close Buttons
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });
}

/* ============================================================================
   AUTHENTICATION & ROLE-BASED PORTAL SETUP
   ============================================================================ */

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const pin = document.getElementById('loginPin').value.trim();

  try {
    const user = await callGasApi('login', { username, pin }, 'Bine-verify ang account...');
    state.user = user;
    sessionStorage.setItem('pandayan_kaw_user', JSON.stringify(user));
    showToast(`Mabuhay, ${user.fullName}!`, 'success');
    enterPortal();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleLogout() {
  state.user = null;
  state.selectedIds.clear();
  sessionStorage.removeItem('pandayan_kaw_user');
  document.getElementById('appContainer').classList.add('hidden');
  document.getElementById('loginSection').classList.remove('hidden');
  document.getElementById('loginForm').reset();
}

function enterPortal() {
  document.getElementById('loginSection').classList.add('hidden');
  document.getElementById('appContainer').classList.remove('hidden');

  document.getElementById('navUserName').textContent = state.user.fullName;
  document.getElementById('navUserRole').textContent = state.user.role;

  // Role-based UI visibility
  const role = state.user.role;
  const formCard = document.getElementById('requestFormCard');
  if (role === 'HR' || role === 'Admin') {
    formCard.classList.remove('hidden');
  } else {
    formCard.classList.add('hidden');
  }

  // Default status filter based on role for convenience
  const filterStatus = document.getElementById('filterStatus');
  if (role === 'Central PIO') {
    filterStatus.value = 'For Central PIO Audit';
  } else if (role === 'Payroll') {
    filterStatus.value = 'Approved for Upload';
  } else {
    filterStatus.value = 'ALL';
  }

  loadDashboardData();
}

/* ============================================================================
   DATA LOADING & DROPDOWNS
   ============================================================================ */

async function loadDashboardData() {
  try {
    const data = await callGasApi('getDashboardData', {}, 'Kinukuha ang latest records...');
    state.records = data.records || [];
    state.branches = data.branches || [];
    state.allowanceTypes = data.allowanceTypes || [];
    state.kapwaNames = data.kapwaNames || [];
    state.selectedIds.clear();

    populateDropdowns();
    updateKpis();
    renderTable();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function populateDropdowns() {
  // Kapwa Names Datalist
  const kapwaList = document.getElementById('kapwaList');
  kapwaList.innerHTML = state.kapwaNames
    .map(name => `<option value="${escapeHtml(name)}"></option>`)
    .join('');

  // Branch / Tilap / Kawan Datalist & Table Filter
  const branchList = document.getElementById('branchList');
  branchList.innerHTML = state.branches
    .map(b => `<option value="${escapeHtml(b)}"></option>`)
    .join('');

  const filterBranch = document.getElementById('filterBranch');
  const currentBranchFilter = filterBranch.value;
  filterBranch.innerHTML = `<option value="ALL">Lahat ng Branch / Tilap</option>` +
    state.branches.map(b => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('');
  if (state.branches.includes(currentBranchFilter)) {
    filterBranch.value = currentBranchFilter;
  }

  // Allowance Types Select (Blank Default)
  const allowanceSelect = document.getElementById('allowanceType');
  const currentAllowance = allowanceSelect.value;
  allowanceSelect.innerHTML = `<option value="" selected disabled>-- Piliin ang Allowance Type --</option>` +
    state.allowanceTypes.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  if (state.allowanceTypes.includes(currentAllowance)) {
    allowanceSelect.value = currentAllowance;
  }
}

function updateKpis() {
  const stats = {
    'For Central PIO Audit': { count: 0, total: 0 },
    'Approved for Upload': { count: 0, total: 0 },
    'Uploaded': { count: 0, total: 0 },
    'Returned / Rejected': { count: 0, total: 0 }
  };

  state.records.forEach(r => {
    if (stats[r.Status]) {
      stats[r.Status].count += 1;
      stats[r.Status].total += Number(r.Amount || 0);
    }
  });

  document.getElementById('kpiPendingCount').textContent = stats['For Central PIO Audit'].count;
  document.getElementById('kpiPendingAmount').textContent = formatPeso(stats['For Central PIO Audit'].total);

  document.getElementById('kpiApprovedCount').textContent = stats['Approved for Upload'].count;
  document.getElementById('kpiApprovedAmount').textContent = formatPeso(stats['Approved for Upload'].total);

  document.getElementById('kpiUploadedCount').textContent = stats['Uploaded'].count;
  document.getElementById('kpiUploadedAmount').textContent = formatPeso(stats['Uploaded'].total);

  document.getElementById('kpiReturnedCount').textContent = stats['Returned / Rejected'].count;
  document.getElementById('kpiReturnedAmount').textContent = formatPeso(stats['Returned / Rejected'].total);
}

/* ============================================================================
   HR REQUEST SUBMISSION & RESUBMISSION
   ============================================================================ */

async function handleFormSubmission(forceSubmit = false) {
  const editControlId = document.getElementById('editControlId').value.trim();
  const kapwaName = document.getElementById('kapwaName').value.trim();
  const branchCode = document.getElementById('branchCode').value.trim();
  const allowanceType = document.getElementById('allowanceType').value;
  const amount = parseFloat(document.getElementById('amount').value);
  const recipientType = document.getElementById('recipientType').value;
  const accountHolderName = document.getElementById('accountHolderName').value.trim();
  const fileInput = document.getElementById('receiptFile');

  if (!kapwaName || !branchCode || !allowanceType || !amount || !recipientType) {
    showToast('Pakikumpleto ang lahat ng required fields.', 'warning');
    return;
  }

  if (recipientType === 'c/o Another Kapwa' && !accountHolderName) {
    showToast('Ilagay kung kaninong account ipa-upload ang allowance.', 'warning');
    return;
  }

  let fileData = { fileBase64: '', fileName: '', mimeType: '' };
  if (fileInput.files && fileInput.files[0]) {
    const file = fileInput.files[0];
    if (file.size > 8 * 1024 * 1024) {
      showToast('Masyadong malaki ang file (Max 8MB).', 'error');
      return;
    }
    fileData = await readFileAsBase64(file);
  } else if (!editControlId) {
    showToast('Kailangang mag-upload ng resibo o attachment.', 'warning');
    return;
  }

  const payload = {
    controlId: editControlId,
    requestedBy: state.user.fullName,
    kapwaName,
    branchCode,
    allowanceType,
    amount,
    recipientType,
    accountHolderName,
    ...fileData
  };

  state.pendingPayload = payload;
  await executeSubmitPayload(payload, forceSubmit);
}

async function executeSubmitPayload(payload, forceSubmit) {
  try {
    if (payload.controlId) {
      const res = await callGasApi('resubmitRequest', payload, 'Ina-update at ire-resubmit ang request...');
      showToast(`Na-resubmit na ang ${res.controlId} para sa Central PIO Audit!`, 'success');
      resetRequestForm();
      await loadDashboardData();
      return;
    }

    const res = await callGasApi('submitRequest', { ...payload, forceSubmit }, 'Sine-save ang request at resibo...');
    if (res.duplicateWarning) {
      const ex = res.existingRecord;
      document.getElementById('duplicateWarningText').innerHTML =
        `May existing record na si <strong>${escapeHtml(payload.kapwaName)}</strong> para sa ` +
        `<strong>${escapeHtml(payload.allowanceType)} (${formatPeso(payload.amount)})</strong> ` +
        `noong <strong>${escapeHtml(ex.date)}</strong> (Control ID: <strong>${escapeHtml(ex.controlId)}</strong> &bull; Status: <strong>${escapeHtml(ex.status)}</strong>).`;
      openModal('duplicateModal');
      return;
    }

    let msg = `Na-save na ang request! Control ID: ${res.controlId}`;
    if (res.addedNewKapwa) {
      msg += ' (Naidagdag na rin ang bagong pangalan sa Look_Up)';
    }
    showToast(msg, 'success');
    resetRequestForm();
    await loadDashboardData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function startEditReturnedRequest(controlId) {
  const rec = state.records.find(r => r.Control_ID === controlId);
  if (!rec) return;

  document.getElementById('editControlId').value = rec.Control_ID;
  document.getElementById('formCardTitle').textContent = `✏️ I-edit at I-resubmit: ${rec.Control_ID}`;
  document.getElementById('btnSubmitRequest').textContent = 'I-resubmit para sa Central PIO Audit';
  document.getElementById('btnCancelEdit').classList.remove('hidden');

  document.getElementById('kapwaName').value = rec.Kapwa_Name;
  document.getElementById('branchCode').value = rec.Branch_Tilap_Kawan;
  document.getElementById('allowanceType').value = rec.Allowance_Type;
  document.getElementById('amount').value = rec.Amount;
  document.getElementById('recipientType').value = rec.Account_Recipient_Type;

  const holderGroup = document.getElementById('accountHolderGroup');
  const holderInput = document.getElementById('accountHolderName');
  if (rec.Account_Recipient_Type === 'c/o Another Kapwa') {
    holderGroup.classList.remove('hidden');
    holderInput.setAttribute('required', 'required');
    holderInput.value = rec.Account_Holder_Name;
  } else {
    holderGroup.classList.add('hidden');
    holderInput.removeAttribute('required');
    holderInput.value = '';
  }

  // Receipt is optional during resubmit if keeping existing receipt
  document.getElementById('receiptFile').removeAttribute('required');
  document.getElementById('receiptReqStar').classList.add('hidden');
  document.getElementById('receiptFileHint').textContent = 'Optional: Mag-upload lang kung papalitan ang dating resibo.';

  document.getElementById('requestFormCard').scrollIntoView({ behavior: 'smooth' });
}

function resetRequestForm() {
  document.getElementById('allowanceForm').reset();
  document.getElementById('editControlId').value = '';
  document.getElementById('formCardTitle').textContent = '➕ Mag-encode ng Bagong Allowance Request';
  document.getElementById('btnSubmitRequest').textContent = 'I-submit para sa Central PIO Audit';
  document.getElementById('btnCancelEdit').classList.add('hidden');
  document.getElementById('accountHolderGroup').classList.add('hidden');
  document.getElementById('accountHolderName').removeAttribute('required');
  document.getElementById('receiptFile').setAttribute('required', 'required');
  document.getElementById('receiptReqStar').classList.remove('hidden');
  document.getElementById('receiptFileHint').textContent = 'Automatic nire-rename at sine-save sa Google Drive archive.';
  state.pendingPayload = null;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result.split(',')[1];
      resolve({ fileBase64: base64, fileName: file.name, mimeType: file.type });
    };
    reader.onerror = () => reject(new Error('Hindi mabasa ang napiling file.'));
    reader.readAsDataURL(file);
  });
}

/* ============================================================================
   TABLE RENDERING & BATCH SELECTION
   ============================================================================ */

function getFilteredRecords() {
  const query = document.getElementById('searchInput').value.trim().toLowerCase();
  const statusFilter = document.getElementById('filterStatus').value;
  const branchFilter = document.getElementById('filterBranch').value;

  return state.records.filter(r => {
    if (statusFilter !== 'ALL' && r.Status !== statusFilter) return false;
    if (branchFilter !== 'ALL' && r.Branch_Tilap_Kawan !== branchFilter) return false;

    if (query) {
      const haystack = [
        r.Control_ID,
        r.Kapwa_Name,
        r.Branch_Tilap_Kawan,
        r.Allowance_Type,
        r.Account_Holder_Name,
        r.Batch_Reference_No,
        r.Requested_By
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function canUserSelectRecord(rec) {
  const role = state.user.role;
  if (role === 'Central PIO' && rec.Status === 'For Central PIO Audit') return true;
  if (role === 'Payroll' && rec.Status === 'Approved for Upload') return true;
  if (role === 'Admin' && (rec.Status === 'For Central PIO Audit' || rec.Status === 'Approved for Upload')) return true;
  return false;
}

function renderTable() {
  const tbody = document.getElementById('requestsTableBody');
  const filtered = getFilteredRecords();
  document.getElementById('selectAllCheckbox').checked = false;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="empty-state">Walang nahanap na record para sa napiling filter.</td></tr>`;
    updateBatchBar();
    return;
  }

  tbody.innerHTML = filtered.map(rec => {
    const selectable = canUserSelectRecord(rec);
    const isChecked = state.selectedIds.has(rec.Control_ID);
    const statusClass = getStatusBadgeClass(rec.Status);

    const recipientHtml = rec.Account_Recipient_Type === 'c/o Another Kapwa'
      ? `<div><span class="co-tag">c/o ${escapeHtml(rec.Account_Holder_Name)}</span></div>`
      : `<small>Direct to Kapwa</small>`;

    let infoHtml = `<small class="field-hint">By: ${escapeHtml(rec.Requested_By)}</small>`;
    if (rec.Status === 'Uploaded') {
      infoHtml = `<small><strong>Batch:</strong> ${escapeHtml(rec.Batch_Reference_No)}<br><strong>Date:</strong> ${escapeHtml(rec.Upload_Date)}</small>`;
    } else if (rec.Status === 'Approved for Upload') {
      infoHtml = `<small><strong>Audited:</strong> ${escapeHtml(rec.Audited_By)}</small>`;
    } else if (rec.Status === 'Returned / Rejected') {
      infoHtml = `<small style="color:#dc2626;"><strong>Remarks:</strong> ${escapeHtml(rec.Audit_Remarks || 'Returned')}</small>`;
    }

    const canResubmit = (state.user.role === 'HR' || state.user.role === 'Admin') && rec.Status === 'Returned / Rejected';

    return `
      <tr>
        <td class="col-check">
          <input type="checkbox" class="row-checkbox" value="${escapeHtml(rec.Control_ID)}"
            ${selectable ? '' : 'disabled'} ${isChecked ? 'checked' : ''} />
        </td>
        <td><strong>${escapeHtml(rec.Control_ID)}</strong></td>
        <td><small>${escapeHtml(rec.Date_Requested)}</small></td>
        <td><strong>${escapeHtml(rec.Kapwa_Name)}</strong></td>
        <td>${escapeHtml(rec.Branch_Tilap_Kawan)}</td>
        <td>${escapeHtml(rec.Allowance_Type)}</td>
        <td><strong>${formatPeso(rec.Amount)}</strong></td>
        <td>${recipientHtml}</td>
        <td><span class="badge-status ${statusClass}">${escapeHtml(rec.Status)}</span></td>
        <td>${infoHtml}</td>
        <td>
          <div class="action-btn-group">
            <button type="button" class="btn btn-secondary btn-sm" onclick="openDetailsModal('${escapeHtml(rec.Control_ID)}')">
              👁️ View
            </button>
            ${canResubmit ? `<button type="button" class="btn btn-primary btn-sm" onclick="startEditReturnedRequest('${escapeHtml(rec.Control_ID)}')">✏️ Edit</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.row-checkbox').forEach(cb => {
    cb.addEventListener('change', (e) => {
      if (e.target.checked) {
        state.selectedIds.add(e.target.value);
      } else {
        state.selectedIds.delete(e.target.value);
      }
      updateBatchBar();
    });
  });

  updateBatchBar();
}

function updateBatchBar() {
  const bar = document.getElementById('batchActionBar');
  const selectedRecords = state.records.filter(r => state.selectedIds.has(r.Control_ID));

  if (selectedRecords.length === 0) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const totalAmount = selectedRecords.reduce((sum, r) => sum + Number(r.Amount || 0), 0);
  document.getElementById('selectedCount').textContent = selectedRecords.length;
  document.getElementById('selectedTotalAmount').textContent = formatPeso(totalAmount);

  const role = state.user.role;
  const allPending = selectedRecords.every(r => r.Status === 'For Central PIO Audit');
  const allApproved = selectedRecords.every(r => r.Status === 'Approved for Upload');

  const btnApprove = document.getElementById('btnBatchApprove');
  const btnReturn = document.getElementById('btnBatchReturn');
  const btnPayroll = document.getElementById('btnBatchPayrollUpload');

  btnApprove.classList.toggle('hidden', !((role === 'Central PIO' || role === 'Admin') && allPending));
  btnReturn.classList.toggle('hidden', !((role === 'Central PIO' || role === 'Admin') && allPending));
  btnPayroll.classList.toggle('hidden', !((role === 'Payroll' || role === 'Admin') && allApproved));
}

/* ============================================================================
   DETAILS & RECEIPT PREVIEW MODAL
   ============================================================================ */

function openDetailsModal(controlId) {
  const rec = state.records.find(r => r.Control_ID === controlId);
  if (!rec) return;

  document.getElementById('modalDetailTitle').textContent = `Transaction Details — ${rec.Control_ID}`;

  const rows = [
    ['Control ID', rec.Control_ID],
    ['Status', rec.Status],
    ['Date Requested', rec.Date_Requested],
    ['Requested By (HR)', rec.Requested_By],
    ['Kapwa Name', rec.Kapwa_Name],
    ['Branch / Tilap / Kawan', rec.Branch_Tilap_Kawan],
    ['Allowance Type', rec.Allowance_Type],
    ['Amount', formatPeso(rec.Amount)],
    ['Upload Method', rec.Account_Recipient_Type],
    ['Account Holder', rec.Account_Holder_Name],
    ['Audited By (PIO)', rec.Audited_By || '—'],
    ['Audit Timestamp', rec.Audit_Timestamp || '—'],
    ['Audit Remarks', rec.Audit_Remarks || '—'],
    ['Uploaded By (Payroll)', rec.Uploaded_By || '—'],
    ['Upload Date', rec.Upload_Date || '—'],
    ['Batch Reference No.', rec.Batch_Reference_No || '—']
  ];

  document.getElementById('modalDetailContent').innerHTML = rows
    .map(([label, val]) => `<div class="detail-row"><span>${label}</span><strong>${escapeHtml(String(val))}</strong></div>`)
    .join('');

  // Receipt Preview (Convert Drive view URL to embeddable preview URL)
  const previewBox = document.getElementById('receiptPreviewContainer');
  const extLink = document.getElementById('receiptExternalLink');

  if (rec.Receipt_Drive_Link) {
    extLink.href = rec.Receipt_Drive_Link;
    extLink.classList.remove('hidden');
    const fileIdMatch = rec.Receipt_Drive_Link.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (fileIdMatch) {
      previewBox.innerHTML = `<iframe src="https://drive.google.com/file/d/${fileIdMatch[1]}/preview" allow="autoplay"></iframe>`;
    } else {
      previewBox.innerHTML = `<p class="field-hint">I-click ang button sa ibaba para buksan ang attachment.</p>`;
    }
  } else {
    extLink.classList.add('hidden');
    previewBox.innerHTML = `<p class="field-hint">Walang naka-attach na resibo.</p>`;
  }

  // Contextual Single-Record Action Buttons in Modal Footer
  const footer = document.getElementById('modalDetailActions');
  const role = state.user.role;
  let footerBtns = `<button type="button" class="btn btn-secondary" onclick="openAuditTrailModal('${escapeHtml(rec.Control_ID)}')">🛡️ View Logs</button>`;

  if ((role === 'Central PIO' || role === 'Admin') && rec.Status === 'For Central PIO Audit') {
    footerBtns += `
      <button type="button" class="btn btn-danger" onclick="closeModal('detailsModal'); openAuditModal(['${escapeHtml(rec.Control_ID)}'], 'RETURN')">↩ Return to HR</button>
      <button type="button" class="btn btn-success" onclick="closeModal('detailsModal'); openAuditModal(['${escapeHtml(rec.Control_ID)}'], 'APPROVE')">✅ Approve for Upload</button>
    `;
  } else if ((role === 'Payroll' || role === 'Admin') && rec.Status === 'Approved for Upload') {
    footerBtns += `
      <button type="button" class="btn btn-primary" onclick="closeModal('detailsModal'); openPayrollModal(['${escapeHtml(rec.Control_ID)}'])">💳 Mark as Uploaded</button>
    `;
  }

  footerBtns += `<button type="button" class="btn btn-secondary" onclick="closeModal('detailsModal')">Isara</button>`;
  footer.innerHTML = footerBtns;

  openModal('detailsModal');
}

/* ============================================================================
   CENTRAL PIO AUDIT ACTION (APPROVE / RETURN)
   ============================================================================ */

function openAuditModal(controlIds, decision) {
  if (!controlIds.length) return;
  state.pendingAuditDecision = { controlIds, decision };

  const isApprove = decision === 'APPROVE';
  document.getElementById('auditModalTitle').textContent = isApprove
    ? '✅ Approve Requests for Upload'
    : '↩ Return Requests to HR';

  document.getElementById('auditModalSummary').innerHTML =
    `Napiling transactions: <strong>${controlIds.length}</strong> (${escapeHtml(controlIds.join(', '))})`;

  const remarksInput = document.getElementById('auditRemarks');
  const remarksStar = document.getElementById('remarksReqStar');
  remarksInput.value = '';

  if (isApprove) {
    remarksInput.removeAttribute('required');
    remarksStar.classList.add('hidden');
  } else {
    remarksInput.setAttribute('required', 'required');
    remarksStar.classList.remove('hidden');
  }

  openModal('auditModal');
}

async function handleAuditDecisionSubmit(e) {
  e.preventDefault();
  if (!state.pendingAuditDecision) return;

  const { controlIds, decision } = state.pendingAuditDecision;
  const remarks = document.getElementById('auditRemarks').value.trim();

  if (decision === 'RETURN' && !remarks) {
    showToast('Kailangang ilagay ang rason kung bakit ibabalik sa HR.', 'warning');
    return;
  }

  try {
    const res = await callGasApi('auditAction', {
      controlIds,
      decision,
      remarks,
      auditorName: state.user.fullName
    }, 'Nire-record ang audit decision...');

    closeModal('auditModal');
    showToast(`${res.updatedCount} request(s) updated to "${res.newStatus}".`, 'success');
    await loadDashboardData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ============================================================================
   PAYROLL BATCH UPLOAD CONFIRMATION
   ============================================================================ */

function openPayrollModal(controlIds) {
  if (!controlIds.length) return;
  state.pendingPayrollIds = controlIds;

  const selected = state.records.filter(r => controlIds.includes(r.Control_ID));
  const totalAmt = selected.reduce((sum, r) => sum + Number(r.Amount || 0), 0);

  document.getElementById('payrollModalSummary').innerHTML =
    `Ia-update bilang <strong>Uploaded</strong> ang <strong>${controlIds.length}</strong> request(s) na may kabuuang halaga na <strong>${formatPeso(totalAmt)}</strong>.`;

  // Default Upload Date to Today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('uploadDate').value = today;
  document.getElementById('batchRefNo').value = '';

  openModal('payrollModal');
}

async function handlePayrollUploadSubmit(e) {
  e.preventDefault();
  const uploadDate = document.getElementById('uploadDate').value;
  const batchRefNo = document.getElementById('batchRefNo').value.trim();

  if (!uploadDate || !batchRefNo) {
    showToast('Ilagay ang Upload Date at Batch Reference Number.', 'warning');
    return;
  }

  try {
    const res = await callGasApi('payrollUploadAction', {
      controlIds: state.pendingPayrollIds,
      uploadDate,
      batchRefNo,
      uploaderName: state.user.fullName
    }, 'Sine-save ang Payroll upload confirmation...');

    closeModal('payrollModal');
    showToast(`${res.updatedCount} request(s) marked as Uploaded (Batch: ${batchRefNo}).`, 'success');
    await loadDashboardData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ============================================================================
   PROFIT SHARING SUMMARY & IMMUTABLE AUDIT TRAIL MODALS
   ============================================================================ */

function openSummaryModal() {
  const uploaded = state.records.filter(r => r.Status === 'Uploaded');
  const grandTotal = uploaded.reduce((sum, r) => sum + Number(r.Amount || 0), 0);

  // Group by Allowance Type
  const byType = {};
  // Group by Upload Month (YYYY-MM)
  const byMonth = {};

  uploaded.forEach(r => {
    const type = r.Allowance_Type || 'Unspecified';
    if (!byType[type]) byType[type] = { count: 0, total: 0 };
    byType[type].count += 1;
    byType[type].total += Number(r.Amount || 0);

    const month = r.Upload_Date ? String(r.Upload_Date).slice(0, 7) : 'Unknown';
    if (!byMonth[month]) byMonth[month] = { count: 0, total: 0 };
    byMonth[month].count += 1;
    byMonth[month].total += Number(r.Amount || 0);
  });

  const typeRows = Object.entries(byType).map(([type, d]) =>
    `<tr><td>${escapeHtml(type)}</td><td>${d.count}</td><td><strong>${formatPeso(d.total)}</strong></td></tr>`
  ).join('') || `<tr><td colspan="3" class="empty-state">Wala pang uploaded transactions.</td></tr>`;

  const monthRows = Object.entries(byMonth).sort().map(([m, d]) =>
    `<tr><td>${escapeHtml(m)}</td><td>${d.count}</td><td><strong>${formatPeso(d.total)}</strong></td></tr>`
  ).join('') || `<tr><td colspan="3" class="empty-state">Wala pang uploaded transactions.</td></tr>`;

  document.getElementById('summaryModalContent').innerHTML = `
    <div class="kpi-card kpi-uploaded" style="cursor:default;">
      <span class="kpi-label">Total Uploaded Allowance Expense (For Profit Sharing Computation)</span>
      <strong class="kpi-count">${formatPeso(grandTotal)}</strong>
      <span class="kpi-amount">${uploaded.length} Completed Transactions</span>
    </div>

    <h4>Breakdown per Allowance Type</h4>
    <div class="table-responsive">
      <table class="data-table">
        <thead><tr><th>Allowance Type</th><th>Count</th><th>Total Amount</th></tr></thead>
        <tbody>${typeRows}</tbody>
      </table>
    </div>

    <h4>Monthly Expense Trend (Based on Upload Date)</h4>
    <div class="table-responsive">
      <table class="data-table">
        <thead><tr><th>Month (YYYY-MM)</th><th>Count</th><th>Total Amount</th></tr></thead>
        <tbody>${monthRows}</tbody>
      </table>
    </div>
  `;

  openModal('summaryModal');
}

async function openAuditTrailModal(controlId = '') {
  try {
    const res = await callGasApi('getAuditTrail', { controlId }, 'Kinukuha ang audit trail logs...');
    state.auditLogs = res.logs || [];
    document.getElementById('auditLogSearch').value = controlId;
    renderAuditLogsTable();
    openModal('auditTrailModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAuditLogsTable() {
  const q = document.getElementById('auditLogSearch').value.trim().toLowerCase();
  const tbody = document.getElementById('auditTrailTableBody');

  const filtered = state.auditLogs.filter(log => {
    if (!q) return true;
    return [log.controlId, log.action, log.performedBy, log.role, log.details]
      .join(' ').toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">Walang nahanap na audit log.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(log => `
    <tr>
      <td><small>${escapeHtml(log.timestamp)}</small></td>
      <td><strong>${escapeHtml(log.controlId)}</strong></td>
      <td><span class="badge-status status-approved">${escapeHtml(log.action)}</span></td>
      <td>${escapeHtml(log.performedBy)} <small>(${escapeHtml(log.role)})</small></td>
      <td><small>${escapeHtml(log.details)}</small></td>
    </tr>
  `).join('');
}

/* ============================================================================
   UTILITY FUNCTIONS
   ============================================================================ */

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'For Central PIO Audit': return 'status-pending';
    case 'Approved for Upload': return 'status-approved';
    case 'Uploaded': return 'status-uploaded';
    case 'Returned / Rejected': return 'status-returned';
    default: return 'status-pending';
  }
}

function formatPeso(amount) {
  return '₱' + Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
