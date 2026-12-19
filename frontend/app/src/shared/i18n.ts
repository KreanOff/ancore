declare global {
  interface Window {
    AncoreMessages?: Record<string, string>;
  }
}

// Language changes use a full navigation so module-level labels and the shell agree.
export const language =
  typeof document !== 'undefined' && document.documentElement?.lang === 'en' ? 'en' : 'pl';
export const locale = language === 'en' ? 'en-GB' : 'pl-PL';

export function t(source: string, values?: Record<string, unknown>): string {
  const messages = language === 'en' ? window.AncoreMessages : undefined;
  const message = messages && Object.hasOwn(messages, source) ? messages[source] : source;
  return values
    ? message.replace(/\{(\w+)\}/g, (key, name) =>
        Object.hasOwn(values, name) ? String(values[name]) : key,
      )
    : message;
}
