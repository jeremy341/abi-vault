type SafariDevice = Pick<Navigator, "userAgent" | "maxTouchPoints"> & { standalone?: boolean };

export function canShowHomeScreenHint({ userAgent, maxTouchPoints, standalone }: SafariDevice, standaloneDisplay: boolean) {
  if (standaloneDisplay || standalone) return false;

  // iPad Safari can identify itself as Macintosh when it requests desktop sites.
  const isAppleMobile = /\b(iPhone|iPad)\b/.test(userAgent)
    || (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1);
  const isSafari = /\bVersion\/[\d.]+\b.*\bSafari\/[\d.]+$/.test(userAgent)
    && !/\b(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA)\b/.test(userAgent);

  return isAppleMobile && isSafari;
}
