// How much text one tap can send. The boxes have no limit of their own, but Vercel refuses a request over 4.5 MB before
// the website's code sees it, and the page would then break with the text in it. So the browser checks first and says so,
// and the text stays in its box. That is about 4 million letters: days of reading aloud. next.config.ts lets server
// actions take as much (Next's own limit is 1 MB).
export const SEND_MAX_BYTES = 4_300_000;     // leaves room for what the form adds around the text

export function sendProblem(texts: string[]): string | null {
  const bytes = new TextEncoder().encode(JSON.stringify(texts)).length;
  if (bytes <= SEND_MAX_BYTES) return null;
  const mb = (n: number) => (n / 1_000_000).toFixed(1);
  return `Hindi pa naipadala: ${mb(bytes)} MB ang text, at ${mb(SEND_MAX_BYTES)} MB ang kaya ng internet host sa isang padala. `
    + 'Walang nabura sa isinulat mo. Hatiin ito sa dalawang reel.';
}
