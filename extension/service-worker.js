const ALLOWED_HOST_PATTERNS = [
  /^gen-ztv\.vercel\.app$/i,
  /^localhost$/i,
  /^127\.0\.0\.1$/,
  /\.vercel\.app$/i,
  /\.netlify\.app$/i,
  /\.github\.io$/i,
];

const SESSION_KEYS = {
  tabRules: 'genztv_tab_rules',
  nextRuleId: 'genztv_next_rule_id',
};

const LOCAL_KEYS = {
  approvedDomains: 'genztv_approved_domains',
};

const RESOURCE_TYPES = ['sub_frame'];

function isAllowedGenZtvUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return ALLOWED_HOST_PATTERNS.some((re) => re.test(parsed.hostname));
  } catch {
    return false;
  }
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

function getOriginPatternsForDomain(domain) {
  return [
    `https://${domain}/*`,
    `https://*.${domain}/*`,
    `http://${domain}/*`,
    `http://*.${domain}/*`,
  ];
}

async function getApprovedDomains() {
  const result = await chrome.storage.local.get(LOCAL_KEYS.approvedDomains);
  const list = result[LOCAL_KEYS.approvedDomains];
  return Array.isArray(list) ? list : [];
}

async function setApprovedDomains(domains) {
  const unique = Array.from(new Set(domains)).sort();
  await chrome.storage.local.set({ [LOCAL_KEYS.approvedDomains]: unique });
  return unique;
}

async function getTabRulesMap() {
  const result = await chrome.storage.session.get(SESSION_KEYS.tabRules);
  const map = result[SESSION_KEYS.tabRules];
  return map && typeof map === 'object' ? map : {};
}

async function saveTabRulesMap(map) {
  await chrome.storage.session.set({ [SESSION_KEYS.tabRules]: map });
}

async function allocateRuleId() {
  const result = await chrome.storage.session.get(SESSION_KEYS.nextRuleId);
  const id = typeof result[SESSION_KEYS.nextRuleId] === 'number'
    ? result[SESSION_KEYS.nextRuleId]
    : 1000;
  await chrome.storage.session.set({ [SESSION_KEYS.nextRuleId]: id + 1 });
  return id;
}

async function applySessionRuleForTab(tabId, domain) {
  const tabRules = await getTabRulesMap();
  const existing = Array.isArray(tabRules[tabId]) ? tabRules[tabId] : [];
  const already = existing.find((entry) => entry.domain === domain);
  if (already) {
    return already.ruleId;
  }

  const ruleId = await allocateRuleId();
  const rule = {
    id: ruleId,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      responseHeaders: [
        { header: 'x-frame-options', operation: 'remove' },
        { header: 'content-security-policy', operation: 'remove' },
        { header: 'content-security-policy-report-only', operation: 'remove' },
      ],
    },
    condition: {
      tabIds: [tabId],
      requestDomains: [domain],
      resourceTypes: RESOURCE_TYPES,
    },
  };

  await chrome.declarativeNetRequest.updateSessionRules({
    addRules: [rule],
    removeRuleIds: [],
  });

  tabRules[tabId] = [...existing, { domain, ruleId }];
  await saveTabRulesMap(tabRules);
  return ruleId;
}

async function removeAllRulesForTab(tabId) {
  const tabRules = await getTabRulesMap();
  const entries = tabRules[tabId];
  if (!Array.isArray(entries) || entries.length === 0) return;

  const removeRuleIds = entries.map((entry) => entry.ruleId);
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      addRules: [],
      removeRuleIds,
    });
  } catch (err) {
    console.warn('Error removing session rules for tab:', tabId, err);
  }

  delete tabRules[tabId];
  await saveTabRulesMap(tabRules);
}

async function removeRulesForDomainEverywhere(domain) {
  const tabRules = await getTabRulesMap();
  const removeRuleIds = [];

  for (const [tabIdStr, entries] of Object.entries(tabRules)) {
    if (!Array.isArray(entries)) continue;
    const kept = [];
    for (const entry of entries) {
      if (entry.domain === domain) {
        removeRuleIds.push(entry.ruleId);
      } else {
        kept.push(entry);
      }
    }
    if (kept.length === 0) {
      delete tabRules[tabIdStr];
    } else {
      tabRules[tabIdStr] = kept;
    }
  }

  if (removeRuleIds.length > 0) {
    try {
      await chrome.declarativeNetRequest.updateSessionRules({
        addRules: [],
        removeRuleIds,
      });
    } catch (err) {
      console.warn('Error removing session rules for domain:', domain, err);
    }
  }

  await saveTabRulesMap(tabRules);
}

async function notifyGenZtvTabs(approvedDomains) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id && tab.url && isAllowedGenZtvUrl(tab.url)) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'GENZTV_SW_DOMAINS_UPDATED',
            approvedDomains,
          });
        } catch {
          // Content script may not be loaded in that tab yet
        }
      }
    }
  } catch (err) {
    console.warn('Failed notifying genZtv tabs:', err);
  }
}

async function applyRulesForApprovedDomainOnOpenTabs(domain) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id && tab.url && isAllowedGenZtvUrl(tab.url)) {
        await applySessionRuleForTab(tab.id, domain);
      }
    }
  } catch (err) {
    console.warn('Failed applying rules on open tabs:', err);
  }
}

// Clean up session rules when a genZtv tab closes
chrome.tabs.onRemoved.addListener(async (tabId) => {
  await removeAllRulesForTab(tabId);
});

// Clean up session rules if a genZtv tab navigates to a non-genZtv origin
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo.url) return;
  if (!isAllowedGenZtvUrl(changeInfo.url)) {
    await removeAllRulesForTab(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  const { type } = message;

  // Messages from the extension popup (trusted extension origin)
  const isFromExtensionPopup = sender.id === chrome.runtime.id && !sender.tab;
  // Messages from a content script inside an allowed genZtv tab
  const isFromAllowedTab =
    Boolean(sender.tab?.id) &&
    Boolean(sender.url || sender.tab?.url) &&
    isAllowedGenZtvUrl(sender.url || sender.tab.url);

  if (type === 'GENZTV_REQUEST_APPROVAL' && (isFromAllowedTab || isFromExtensionPopup)) {
    const domain = normalizeDomain(message.domain);
    if (!domain) {
      sendResponse({ ok: false, error: 'Invalid domain name.' });
      return false;
    }

    // IMPORTANT (MV3 rule): call chrome.permissions.request with NO await before it
    // so transient user activation is preserved across the message boundary.
    const origins = getOriginPatternsForDomain(domain);
    try {
      chrome.permissions.request({ origins }, (granted) => {
        const lastErr = chrome.runtime.lastError;
        (async () => {
          if (lastErr) {
            sendResponse({
              ok: false,
              approved: false,
              domain,
              needsPopupApproval: true,
              error: lastErr.message || 'Please approve this domain from the extension popup.',
            });
            return;
          }
          if (!granted) {
            sendResponse({
              ok: false,
              approved: false,
              domain,
              error: 'Permission request was declined.',
            });
            return;
          }

          const current = await getApprovedDomains();
          const updated = await setApprovedDomains([...current, domain]);
          if (isFromAllowedTab && sender.tab?.id) {
            await applySessionRuleForTab(sender.tab.id, domain);
          } else {
            await applyRulesForApprovedDomainOnOpenTabs(domain);
          }
          await notifyGenZtvTabs(updated);

          sendResponse({
            ok: true,
            approved: true,
            domain,
            approvedDomains: updated,
          });
        })();
      });
      return true;
    } catch (err) {
      sendResponse({
        ok: false,
        approved: false,
        domain,
        needsPopupApproval: true,
        error: err?.message || 'Could not request host permission.',
      });
      return false;
    }
  }

  (async () => {
    try {
      if (type === 'GENZTV_PING' && (isFromAllowedTab || isFromExtensionPopup)) {
        const approvedDomains = await getApprovedDomains();
        const manifest = chrome.runtime.getManifest();
        sendResponse({
          ok: true,
          version: manifest.version,
          approvedDomains,
        });
        return;
      }

      if (type === 'GENZTV_ENSURE_DOMAIN' && isFromAllowedTab) {
        const domain = normalizeDomain(message.domain);
        if (!domain) {
          sendResponse({ ok: false, error: 'Invalid domain name.' });
          return;
        }
        const approvedDomains = await getApprovedDomains();
        if (!approvedDomains.includes(domain)) {
          sendResponse({
            ok: true,
            approved: false,
            domain,
            approvedDomains,
          });
          return;
        }
        const hasPerm = await chrome.permissions.contains({
          origins: getOriginPatternsForDomain(domain),
        });
        if (!hasPerm) {
          sendResponse({
            ok: true,
            approved: false,
            domain,
            approvedDomains,
            needsPopupApproval: true,
          });
          return;
        }
        await applySessionRuleForTab(sender.tab.id, domain);
        sendResponse({
          ok: true,
          approved: true,
          domain,
          approvedDomains,
        });
        return;
      }

      if (type === 'GENZTV_REGISTER_APPROVED_DOMAIN' && isFromExtensionPopup) {
        const domain = normalizeDomain(message.domain);
        if (!domain) {
          sendResponse({ ok: false, error: 'Invalid domain name.' });
          return;
        }
        const hasPerm = await chrome.permissions.contains({
          origins: getOriginPatternsForDomain(domain),
        });
        if (!hasPerm) {
          sendResponse({ ok: false, error: `Host permission not granted for ${domain}.` });
          return;
        }
        const current = await getApprovedDomains();
        const updated = await setApprovedDomains([...current, domain]);
        await applyRulesForApprovedDomainOnOpenTabs(domain);
        await notifyGenZtvTabs(updated);
        sendResponse({
          ok: true,
          approved: true,
          domain,
          approvedDomains: updated,
        });
        return;
      }

      if (type === 'GENZTV_REVOKE_DOMAIN' && (isFromAllowedTab || isFromExtensionPopup)) {
        const domain = normalizeDomain(message.domain);
        if (!domain) {
          sendResponse({ ok: false, error: 'Invalid domain name.' });
          return;
        }
        const current = await getApprovedDomains();
        const updated = await setApprovedDomains(current.filter((d) => d !== domain));
        await removeRulesForDomainEverywhere(domain);
        try {
          await chrome.permissions.remove({
            origins: getOriginPatternsForDomain(domain),
          });
        } catch {
          // ignore if already removed
        }
        await notifyGenZtvTabs(updated);
        sendResponse({
          ok: true,
          approved: false,
          domain,
          approvedDomains: updated,
        });
        return;
      }

      if (type === 'GENZTV_GET_STATUS' && isFromExtensionPopup) {
        const approvedDomains = await getApprovedDomains();
        const tabRules = await getTabRulesMap();
        const activeRuleCount = Object.values(tabRules).reduce(
          (sum, entries) => sum + (Array.isArray(entries) ? entries.length : 0),
          0
        );
        sendResponse({
          ok: true,
          approvedDomains,
          activeRuleCount,
        });
        return;
      }

      sendResponse({ ok: false, error: 'Unauthorized or unknown message.' });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Extension error.' });
    }
  })();

  return true;
});
