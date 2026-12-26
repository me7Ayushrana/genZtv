const form = document.getElementById('approveForm');
const domainInput = document.getElementById('domainInput');
const domainsList = document.getElementById('domainsList');
const ruleCountEl = document.getElementById('ruleCount');
const statusMsg = document.getElementById('statusMsg');
const blockerStatusEl = document.getElementById('blockerStatus');

function setStatus(text, isError = false) {
  statusMsg.textContent = text;
  statusMsg.className = `status ${text ? (isError ? 'err' : 'ok') : ''}`;
}

function normalizeDomain(raw) {
  if (typeof raw !== 'string') return null;
  let value = raw.trim().toLowerCase();
  if (!value) return null;
  try {
    if (/^https?:\/\//i.test(value)) {
      value = new URL(value).hostname.toLowerCase();
    }
  } catch {
    return null;
  }
  value = value.replace(/^www\./, '').replace(/\.+$/, '');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(value)) {
    return null;
  }
  return value;
}

function renderDomains(domains) {
  domainsList.textContent = '';
  if (!Array.isArray(domains) || domains.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'empty';
    empty.textContent = 'No domains approved yet.';
    domainsList.appendChild(empty);
    return;
  }

  for (const domain of domains) {
    const row = document.createElement('div');
    row.className = 'item';

    const label = document.createElement('span');
    label.textContent = domain;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-revoke';
    btn.textContent = 'Revoke';
    btn.addEventListener('click', async () => {
      try {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_REVOKE_DOMAIN',
          domain,
        });
        if (res?.ok) {
          setStatus(`Revoked ${domain}`);
          await loadStatus();
        } else {
          setStatus(res?.error || 'Could not revoke domain.', true);
        }
      } catch (err) {
        setStatus(err?.message || 'Error revoking domain.', true);
      }
    });

    row.appendChild(label);
    row.appendChild(btn);
    domainsList.appendChild(row);
  }
}

function renderBlockerStatus(active, domains) {
  blockerStatusEl.textContent = '';
  if (!active || !Array.isArray(domains) || domains.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'empty';
    empty.textContent = 'Inactive (blocks only during focus)';
    blockerStatusEl.appendChild(empty);
    return;
  }

  const label = document.createElement('span');
  label.textContent = `Blocking ${domains.length} ${domains.length === 1 ? 'site' : 'sites'}`;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-revoke';
  btn.textContent = 'Unblock';
  btn.addEventListener('click', async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'GENZTV_CLEAR_BLOCKER' });
      if (res?.ok) {
        setStatus('Cleared focus site blocks');
        await loadStatus();
      }
    } catch (err) {
      setStatus(err?.message || 'Error clearing blocks.', true);
    }
  });

  blockerStatusEl.appendChild(label);
  blockerStatusEl.appendChild(btn);
}

async function loadStatus() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'GENZTV_GET_STATUS' });
    if (res?.ok) {
      renderDomains(res.approvedDomains);
      renderBlockerStatus(res.blockerActive, res.blockerDomains);
      const count = res.activeRuleCount || 0;
      ruleCountEl.textContent = `${count} active ${count === 1 ? 'rule' : 'rules'}`;
    }
  } catch (err) {
    setStatus(err?.message || 'Could not load extension status.', true);
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  setStatus('');
  const domain = normalizeDomain(domainInput.value);
  if (!domain) {
    setStatus('Enter a valid domain (e.g. github.com).', true);
    return;
  }

  const origins = [
    `https://${domain}/*`,
    `https://*.${domain}/*`,
    `http://${domain}/*`,
    `http://*.${domain}/*`,
  ];

  try {
    // Request host permission directly inside the popup user gesture
    const granted = await chrome.permissions.request({ origins });
    if (!granted) {
      setStatus('Permission denied.', true);
      return;
    }
    const res = await chrome.runtime.sendMessage({
      type: 'GENZTV_REGISTER_APPROVED_DOMAIN',
      domain,
    });
    if (res?.ok) {
      domainInput.value = '';
      setStatus(`Approved ${domain}`);
      await loadStatus();
    } else {
      setStatus(res?.error || 'Could not approve domain.', true);
    }
  } catch (err) {
    setStatus(err?.message || 'Error requesting permission.', true);
  }
});

loadStatus();
