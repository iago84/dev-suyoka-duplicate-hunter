const APP_CONFIG = { appName: 'SUYOKA Duplicate Hunter', version: '1.0.0' };
let scanResults = [];
let selectedFiles = new Set();

document.addEventListener('DOMContentLoaded', async () => {
    initLicenseSection();
    setupToolEvents();
});

function setupToolEvents() {
    const matchMode = document.getElementById('match-mode');
    const fileTypes = document.getElementById('file-types');

    if (matchMode) {
        matchMode.addEventListener('change', () => {
            if (scanResults.length > 0) {
                scanDuplicates();
            }
        });
    }

    if (fileTypes) {
        fileTypes.addEventListener('change', () => {
            if (scanResults.length > 0) {
                scanDuplicates();
            }
        });
    }
}

async function selectFolder() {
    const result = await window.suyoka.dialog.openFolder();
    if (result.success) {
        document.getElementById('folder-input').value = result.path;
    }
}

async function scanDuplicates() {
    const folderPath = document.getElementById('folder-input').value;
    const matchMode = document.getElementById('match-mode').value;
    const fileTypes = document.getElementById('file-types').value;
    const resultsDiv = document.getElementById('duplicate-results');
    const statusBadge = document.getElementById('scan-status');

    if (!folderPath) {
        resultsDiv.innerHTML = '<p class="error">Please select a folder first.</p>';
        return;
    }

    statusBadge.textContent = 'Scanning...';
    resultsDiv.innerHTML = '<p class="empty-state">Scanning files...</p>';

    try {
        const response = await window.suyoka.fs.scanDuplicates(folderPath, matchMode, fileTypes);
        scanResults = response.groups || [];

        if (scanResults.length === 0) {
            resultsDiv.innerHTML = '<p class="success">No duplicates found!</p>';
            statusBadge.textContent = 'Clean';
            return;
        }

        let totalDuplicates = 0;
        scanResults.forEach(group => {
            totalDuplicates += group.files.length - 1;
        });

        statusBadge.textContent = totalDuplicates + ' duplicates found';

        resultsDiv.innerHTML = scanResults.map((group, groupIndex) => {
            const filesHtml = group.files.map((file, fileIndex) => {
                const checked = fileIndex > 0 ? 'checked' : 'disabled';
                return '<div class="duplicate-item">' +
                    '<input type="checkbox" class="duplicate-checkbox" data-group="' + groupIndex + '" data-index="' + fileIndex + '" ' + checked + '>' +
                    '<div class="duplicate-info">' +
                        '<div class="duplicate-name">' + escapeHtml(file.name) + '</div>' +
                        '<div class="duplicate-meta">' + formatSize(file.size) + '</div>' +
                    '</div>' +
                '</div>';
            }).join('');

            return '<div class="duplicate-group">' +
                '<div class="duplicate-group-header">' +
                    '<span class="duplicate-match">' + escapeHtml(group.matchValue) + '</span>' +
                    '<span class="duplicate-count">' + group.files.length + ' files</span>' +
                '</div>' +
                '<div class="duplicate-files">' + filesHtml + '</div>' +
            '</div>';
        }).join('');

    } catch (error) {
        resultsDiv.innerHTML = '<p class="error">Scan failed: ' + error.message + '</p>';
        statusBadge.textContent = 'Error';
    }
}

async function deleteSelected() {
    const checkboxes = document.querySelectorAll('.duplicate-checkbox:checked');
    if (checkboxes.length === 0) {
        alert('No files selected for deletion.');
        return;
    }

    const confirmed = confirm('Are you sure you want to delete ' + checkboxes.length + ' files?');
    if (!confirmed) return;

    const resultsDiv = document.getElementById('duplicate-results');
    resultsDiv.innerHTML = '<p class="empty-state">Deleting files...</p>';

    let deleted = 0;
    let errors = 0;

    for (const checkbox of checkboxes) {
        const groupIndex = parseInt(checkbox.dataset.group);
        const fileIndex = parseInt(checkbox.dataset.index);
        const file = scanResults[groupIndex].files[fileIndex];

        try {
            const result = await window.suyoka.fs.deleteFile(file.path);
            if (result.success) {
                deleted++;
            } else {
                errors++;
            }
        } catch (error) {
            errors++;
        }
    }

    resultsDiv.innerHTML = '<p class="success">Deleted ' + deleted + ' files' +
        (errors > 0 ? ', ' + errors + ' errors' : '') +
        '.</p>';

    document.getElementById('scan-status').textContent = 'Done';

    setTimeout(() => {
        scanResults = [];
        resultsDiv.innerHTML = '<p class="empty-state">Select a folder and click Scan to find duplicates.</p>';
        document.getElementById('scan-status').textContent = 'Ready';
    }, 2000);
}

function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

async function initLicenseSection() {
    const licenseSection = document.getElementById('license');
    if (!licenseSection) return;
    const licenses = await LicenseManager.getLicenses();
    renderMyLicenses(licenses);
}

function renderMyLicenses(licenses) {
    const listDiv = document.getElementById('my-licenses-list');
    if (!listDiv) return;
    if (!licenses || licenses.length === 0) {
        listDiv.innerHTML = '<p class="empty-state">No hay licencias activas.</p>';
        return;
    }
    listDiv.innerHTML = licenses.map(license => {
        const expired = LicenseManager.isExpired(license);
        const statusClass = expired ? 'expired' : 'active';
        const statusText = expired ? 'Expirada' : 'Activa';
        return '<div class="license-item"><div class="license-item-info"><div class="license-item-name">' + license.appName + '</div><div class="license-item-key">' + license.key + '</div></div><span class="license-item-status ' + statusClass + '">' + statusText + '</span></div>';
    }).join('');
}

async function activateLicense() {
    const appId = 'suyoka-duplicate-hunter';
    const appName = 'SUYOKA Duplicate Hunter';
    const keyInput = document.getElementById('license-key-input');
    const emailInput = document.getElementById('license-email-input');
    const typeSelect = document.getElementById('license-type-select');
    const resultDiv = document.getElementById('license-result');
    if (!keyInput || !emailInput || !typeSelect || !resultDiv) return;
    const rawKey = keyInput.value.trim();
    const email = emailInput.value.trim();
    const licenseType = typeSelect.value;
    if (!rawKey || rawKey.length < 15) { showLicenseResult(resultDiv, 'error', 'Ingresa un cÃ³digo de licencia vÃ¡lido.'); return; }
    if (!email || !email.includes('@')) { showLicenseResult(resultDiv, 'error', 'Ingresa un email vÃ¡lido.'); return; }
    const result = LicenseManager.activate(appId, appName, licenseType, rawKey, email);
    if (result.success) {
        showLicenseResult(resultDiv, 'success', 'Licencia activada correctamente.\n\nClave: ' + result.license.key + '\nTipo: ' + licenseType + '\nDispositivo: ' + result.license.deviceId);
        keyInput.value = '';
        renderMyLicenses(LicenseManager.getLicenses());
    } else {
        showLicenseResult(resultDiv, 'error', result.error);
    }
}

async function validateLicense() {
    const keyInput = document.getElementById('validate-key-input');
    const resultDiv = document.getElementById('validate-result');
    if (!keyInput || !resultDiv) return;
    const rawKey = keyInput.value.trim();
    if (!rawKey || rawKey.length < 15) { showLicenseResult(resultDiv, 'error', 'Ingresa un cÃ³digo de licencia vÃ¡lido.'); return; }
    const result = LicenseManager.validate(rawKey);
    if (result.valid) {
        showLicenseResult(resultDiv, 'success', 'Licencia vÃ¡lida.\n\nApp: ' + result.license.appName + '\nTipo: ' + result.license.type);
    } else {
        showLicenseResult(resultDiv, 'error', result.error);
    }
}

function showLicenseResult(element, type, message) {
    element.className = 'license-result ' + type;
    element.textContent = message;
    element.style.display = 'block';
    setTimeout(() => { element.style.display = 'none'; }, 8000);
}

function toggleTheme() {
    document.body.classList.toggle('light-theme');
}
