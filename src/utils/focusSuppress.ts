// Lightweight coordination flag so intentional WebsiteEmbed actions
// (opening/focusing/closing a popup window, approving an extension domain,
// or clicking "Open in new tab") do not count as tab-switch distractions.

let suppressedUntil = 0;

export const suppressDistractionFor = (ms = 4000): void => {
  const target = Date.now() + ms;
  if (target > suppressedUntil) {
    suppressedUntil = target;
  }
};

export const isDistractionSuppressed = (): boolean => {
  return Date.now() < suppressedUntil;
};
