// Origin-validated bridge between the genZtv React app and the optional
// `/extension` Chrome Manifest V3 helper ("genZtv Frame Helper").

const APP_SOURCE = 'genztv-app';
const EXT_SOURCE = 'genztv-extension';

export interface ExtensionState {
  installed: boolean;
  version: string;
  approvedDomains: string[];
}

export interface ExtensionDomainResponse {
  ok: boolean;
  approved?: boolean;
  domain?: string;
  approvedDomains?: string[];
  needsPopupApproval?: boolean;
  error?: string;
}

type StateListener = (state: ExtensionState) => void;

let currentState: ExtensionState = {
  installed: false,
  version: '',
  approvedDomains: [],
};

const listeners = new Set<StateListener>();
const pending = new Map<string, (response: any) => void>();
let initialized = false;

const emitState = () => {
  const snapshot = {
    ...currentState,
    approvedDomains: [...currentState.approvedDomains],
  };
  listeners.forEach((cb) => cb(snapshot));
};

export const normalizeHostDomain = (urlOrDomain: string): string => {
  try {
    const parsed = /^https?:\/\//i.test(urlOrDomain)
      ? new URL(urlOrDomain)
      : new URL(`https://${urlOrDomain}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return urlOrDomain.trim().toLowerCase().replace(/^www\./, '');
  }
};

export const isDomainApproved = (state: ExtensionState, urlOrDomain: string): boolean => {
  if (!state.installed) return false;
  const host = normalizeHostDomain(urlOrDomain);
  return state.approvedDomains.some(
    (approved) => host === approved || host.endsWith(`.${approved}`)
  );
};

const initBridge = () => {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('message', (event: MessageEvent) => {
    // Strictly validate source & origin
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.source !== EXT_SOURCE) return;

    if (data.type === 'GENZTV_EXT_READY') {
      currentState = {
        installed: true,
        version: typeof data.version === 'string' ? data.version : '',
        approvedDomains: Array.isArray(data.approvedDomains) ? data.approvedDomains : [],
      };
      emitState();
      return;
    }

    if (data.type === 'GENZTV_EXT_DOMAINS_UPDATED') {
      currentState = {
        ...currentState,
        installed: true,
        approvedDomains: Array.isArray(data.approvedDomains) ? data.approvedDomains : [],
      };
      emitState();
      return;
    }

    if (data.type === 'GENZTV_EXT_PONG') {
      if (data.ok) {
        currentState = {
          installed: true,
          version: typeof data.version === 'string' ? data.version : '',
          approvedDomains: Array.isArray(data.approvedDomains) ? data.approvedDomains : [],
        };
        emitState();
      }
      if (data.requestId && pending.has(data.requestId)) {
        const resolver = pending.get(data.requestId)!;
        pending.delete(data.requestId);
        resolver(data);
      }
      return;
    }

    if (data.type === 'GENZTV_EXT_RESPONSE') {
      if (Array.isArray(data.approvedDomains)) {
        currentState = {
          ...currentState,
          installed: true,
          approvedDomains: data.approvedDomains,
        };
        emitState();
      }
      if (data.requestId && pending.has(data.requestId)) {
        const resolver = pending.get(data.requestId)!;
        pending.delete(data.requestId);
        resolver(data);
      }
    }
  });
};

const sendToExtension = <T,>(
  type: string,
  extra: Record<string, unknown> = {},
  timeoutMs = 1200
): Promise<T | null> => {
  if (typeof window === 'undefined') return Promise.resolve(null);
  initBridge();

  const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      if (pending.has(requestId)) {
        pending.delete(requestId);
        resolve(null);
      }
    }, timeoutMs);

    pending.set(requestId, (response) => {
      window.clearTimeout(timer);
      resolve(response as T);
    });

    window.postMessage(
      {
        source: APP_SOURCE,
        type,
        requestId,
        ...extra,
      },
      window.location.origin
    );
  });
};

export const getExtensionState = (): ExtensionState => {
  initBridge();
  return {
    ...currentState,
    approvedDomains: [...currentState.approvedDomains],
  };
};

export const subscribeExtensionState = (listener: StateListener): (() => void) => {
  initBridge();
  listeners.add(listener);
  listener(getExtensionState());
  return () => {
    listeners.delete(listener);
  };
};

export const pingExtension = async (): Promise<ExtensionState> => {
  await sendToExtension('GENZTV_EXT_PING', {}, 700);
  return getExtensionState();
};

export const ensureDomainRule = async (
  urlOrDomain: string
): Promise<ExtensionDomainResponse | null> => {
  const domain = normalizeHostDomain(urlOrDomain);
  if (!domain) return null;
  return sendToExtension<ExtensionDomainResponse>(
    'GENZTV_EXT_ENSURE_DOMAIN',
    { domain },
    1500
  );
};

export const requestDomainApproval = async (
  urlOrDomain: string
): Promise<ExtensionDomainResponse> => {
  const domain = normalizeHostDomain(urlOrDomain);
  if (!domain) {
    return { ok: false, error: 'Invalid domain name.' };
  }
  const res = await sendToExtension<ExtensionDomainResponse>(
    'GENZTV_EXT_REQUEST_APPROVAL',
    { domain },
    15000
  );
  if (!res) {
    return {
      ok: false,
      needsPopupApproval: true,
      error: 'No response from extension. Click the genZtv Frame Helper icon in Chrome to approve this domain.',
    };
  }
  return res;
};

export const revokeDomainApproval = async (
  urlOrDomain: string
): Promise<ExtensionDomainResponse> => {
  const domain = normalizeHostDomain(urlOrDomain);
  if (!domain) {
    return { ok: false, error: 'Invalid domain name.' };
  }
  const res = await sendToExtension<ExtensionDomainResponse>(
    'GENZTV_EXT_REVOKE_DOMAIN',
    { domain },
    2000
  );
  return res || { ok: false, error: 'Extension did not respond.' };
};

export const syncSiteBlocker = async (payload: {
  active: boolean;
  endsAt: number | null;
  domains: string[];
}): Promise<boolean> => {
  const res = await sendToExtension<{ ok?: boolean }>(
    'GENZTV_EXT_SYNC_BLOCKER',
    {
      active: payload.active,
      endsAt: payload.endsAt,
      domains: payload.domains.map(normalizeHostDomain).filter(Boolean),
    },
    1500
  );
  return Boolean(res?.ok);
};

export const clearSiteBlocker = async (): Promise<boolean> => {
  const res = await sendToExtension<{ ok?: boolean }>(
    'GENZTV_EXT_CLEAR_BLOCKER',
    {},
    1500
  );
  return Boolean(res?.ok);
};
