import { TriangleAlert } from 'lucide-react';

// The dashboard's mark for a weak number: a warning icon that a screen reader reads as "mahina", so a weak figure is
// never told by colour alone.
export function Weak() {
  return <TriangleAlert role="img" aria-label="mahina" className="icon mr-1 text-gold" />;
}
