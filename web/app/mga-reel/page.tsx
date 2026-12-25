import type { Metadata } from 'next';
import { StudioNav } from '@/components/StudioNav';
import { OpenReels, type OpenReel } from '@/components/OpenReels';
import type { Folder } from '@/lib/reel';
import folders from './folders.json';
import reels from './reels.json';

export const metadata: Metadata = { title: 'Mga reel' };

// Covers and captions, open to anyone at the owner's choice, in the studio's own look. The list and the covers in
// public/mga-reel are made on the PC (studio-pc/gawa.mjs --live): nothing here reads or changes the database.
export default function OpenPage() {
  return (
    <div className="lg:flex">
      <StudioNav open />
      <main className="min-w-0 overflow-x-clip flex-1 px-4 py-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-4xl"><OpenReels reels={reels as OpenReel[]} folders={folders as Folder[]} /></div>
      </main>
    </div>
  );
}
