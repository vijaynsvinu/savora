/** The value of a saved JSON text, or nothing when there is none or it is damaged. */
export function safeJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
