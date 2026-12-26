(() => {
  const APP_SOURCE = 'genztv-app';
  const EXT_SOURCE = 'genztv-extension';

  const postToPage = (payload) => {
    window.postMessage(
      {
        source: EXT_SOURCE,
        ...payload,
      },
      window.location.origin
    );
  };

  // Announce extension presence when the page loads
  const announceReady = async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GENZTV_PING' });
      if (response?.ok) {
        postToPage({
          type: 'GENZTV_EXT_READY',
          version: response.version,
          approvedDomains: response.approvedDomains || [],
        });
      }
    } catch {
      // Service worker might be restarting
    }
  };

  announceReady();

  // Relay live approved-domain updates from the service worker to the app
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'GENZTV_SW_DOMAINS_UPDATED') {
      postToPage({
        type: 'GENZTV_EXT_DOMAINS_UPDATED',
        approvedDomains: message.approvedDomains || [],
      });
    }
  });

  // Strictly validate incoming messages from the host page
  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.source !== APP_SOURCE) return;

    const { type, requestId, domain } = data;

    try {
      if (type === 'GENZTV_EXT_PING') {
        const res = await chrome.runtime.sendMessage({ type: 'GENZTV_PING' });
        postToPage({
          type: 'GENZTV_EXT_PONG',
          requestId,
          ok: !!res?.ok,
          version: res?.version || '',
          approvedDomains: res?.approvedDomains || [],
        });
        return;
      }

      if (type === 'GENZTV_EXT_ENSURE_DOMAIN') {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_ENSURE_DOMAIN',
          domain,
        });
        postToPage({
          type: 'GENZTV_EXT_RESPONSE',
          requestId,
          ...res,
        });
        return;
      }

      if (type === 'GENZTV_EXT_REQUEST_APPROVAL') {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_REQUEST_APPROVAL',
          domain,
        });
        postToPage({
          type: 'GENZTV_EXT_RESPONSE',
          requestId,
          ...res,
        });
        return;
      }

      if (type === 'GENZTV_EXT_REVOKE_DOMAIN') {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_REVOKE_DOMAIN',
          domain,
        });
        postToPage({
          type: 'GENZTV_EXT_RESPONSE',
          requestId,
          ...res,
        });
        return;
      }

      if (type === 'GENZTV_EXT_SYNC_BLOCKER') {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_SYNC_BLOCKER',
          active: Boolean(data.active),
          endsAt: typeof data.endsAt === 'number' ? data.endsAt : null,
          domains: Array.isArray(data.domains) ? data.domains : [],
        });
        postToPage({
          type: 'GENZTV_EXT_RESPONSE',
          requestId,
          ...res,
        });
        return;
      }

      if (type === 'GENZTV_EXT_CLEAR_BLOCKER') {
        const res = await chrome.runtime.sendMessage({
          type: 'GENZTV_CLEAR_BLOCKER',
        });
        postToPage({
          type: 'GENZTV_EXT_RESPONSE',
          requestId,
          ...res,
        });
      }
    } catch (err) {
      postToPage({
        type: 'GENZTV_EXT_RESPONSE',
        requestId,
        ok: false,
        error: err?.message || 'Could not reach extension service worker.',
      });
    }
  });
})();
