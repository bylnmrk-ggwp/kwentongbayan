import { brief } from '@/lib/reel';

// All of a text whose start is shown just above (lib/reel.ts brief), folded; nothing when the start is all of it.
export function LongText({ text }: { text: string }) {
  if (brief(text) === text.replace(/\s+/g, ' ').trim()) return null;
  return (
    <details className="text-sm text-cream/70">
      <summary className="cursor-pointer text-cream/60 hover:text-gold touch:min-h-11">Basahin nang buo</summary>
      <p className="mt-1 max-h-[60vh] overflow-auto whitespace-pre-wrap wrap-anywhere">{text}</p>
    </details>
  );
}
