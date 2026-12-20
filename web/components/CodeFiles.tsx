import { Download, File, FileArchive, FileAudio, FileImage, FileText, FileVideo } from 'lucide-react';
import { fileKind, fileName, fileUrl } from '@/lib/code';

// A file's icon by its name: a picture, a video, a sound, a ZIP, a document, or any other file.
export function FileIcon({ name, className = 'icon' }: { name: string; className?: string }) {
  const kind = fileKind(name);
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const Icon = kind === 'image' ? FileImage : kind === 'video' ? FileVideo : kind === 'audio' ? FileAudio
    : ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) ? FileArchive
    : ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xls', 'xlsx', 'ppt', 'pptx', 'json'].includes(ext) ? FileText : File;
  return <Icon aria-hidden="true" className={className} />;
}

// The files of a message on the Code page (lib/code.ts fileUrl): a picture as a picture, a video or a sound to play
// on the page, and each with its download. Once the PC has taken them out of the cloud (3 days after the message), the
// names stay and the page says where they are: on the PC, those Claude got or made.
export function CodeFiles({ paths, removed, label }: { paths: string[]; removed: boolean; label: string }) {
  if (!paths.length) return null;
  if (removed) {
    return (
      <p className="mt-2 text-xs text-cream/55">
        {paths.length} file ({paths.map(fileName).join(', ')}): inalis na sa cloud pagkalipas ng 3 araw. Nasa PC ang mga nakuha o ginawa ni Claude.
      </p>
    );
  }
  return (
    <ul aria-label={label} className="mt-2 flex flex-wrap gap-2">
      {paths.map(path => {
        const name = fileName(path), kind = fileKind(name);
        return (
          <li key={path} className="max-w-full">
            {kind === 'image' && (
              <a href={fileUrl(path)} target="_blank" rel="noreferrer" className="block">
                {/* the page's own link to the private bucket: nothing for next/image to optimise */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(path)} alt={name} loading="lazy" className="h-24 w-24 rounded-lg border border-white/15 object-cover" />
              </a>
            )}
            {kind === 'video' && (
              <video src={fileUrl(path)} controls playsInline preload="metadata" className="max-h-72 w-full max-w-sm rounded-lg border border-white/15 bg-black" />
            )}
            {kind === 'audio' && <audio src={fileUrl(path)} controls preload="none" className="w-full max-w-sm" />}
            {/* a file download (a redirect to the bucket), not a page: next/link would try to load it as one */}
            <a href={fileUrl(path, true)} download={name}
              className={`flex max-w-full items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm hover:border-gold/40 hover:text-gold ${kind === 'file' ? '' : 'mt-1 w-fit text-xs'}`}>
              {kind === 'file' && <FileIcon name={name} className="size-4 shrink-0 text-gold" />}
              <span className="min-w-0 truncate">{kind === 'file' ? name : 'I-download'}</span>
              <Download aria-hidden="true" className="size-4 shrink-0" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
