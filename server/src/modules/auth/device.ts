const first = (text: string, options: [RegExp, string][]) =>
  options.find(([pattern]) => pattern.test(text))?.[1];

/** A short name such as "Chrome, Android" for the session list. The full header is not stored. */
export function deviceName(userAgent = ''): string {
  const browser = first(userAgent, [
    [/Edg/, 'Edge'],
    [/OPR|Opera/, 'Opera'],
    [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox/, 'Firefox'],
    [/Chrome/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]);
  const system = first(userAgent, [
    [/Android/, 'Android'],
    [/iPhone|iPad/, 'iOS'],
    [/Windows/, 'Windows'],
    [/Mac OS/, 'macOS'],
    [/Linux/, 'Linux'],
  ]);
  return [browser, system].filter(Boolean).join(', ') || 'Browser';
}
