import { formatBytes } from '../utils/submissions';
import { buttonClass } from './ui';

const external = { target: '_blank', rel: 'noopener noreferrer' };

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function FileIcon({ children }) {
  return (
    <span aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
      {children}
    </span>
  );
}

// Shows an image inline; PDFs and external links are cards that open in a new tab.
function EvidencePreview({ submission }) {
  if (submission.type === 'image') {
    return (
      <figure>
        <a href={submission.url} {...external} className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          <img src={submission.url} alt={`Evidence version ${submission.version}`}
            className="mx-auto max-h-[28rem] w-auto object-contain" />
        </a>
        <figcaption className="mt-2 text-xs text-slate-500">
          {submission.file?.originalName} {submission.file?.size ? `· ${formatBytes(submission.file.size)}` : ''} · opens full size in a new tab
        </figcaption>
      </figure>
    );
  }

  const isPdf = submission.type === 'pdf';
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <FileIcon>{isPdf ? 'PDF' : 'URL'}</FileIcon>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">
          {isPdf ? submission.file?.originalName || 'Document' : hostOf(submission.url)}
        </p>
        <p className="truncate text-xs text-slate-500">
          {isPdf ? formatBytes(submission.file?.size || 0) : submission.url}
        </p>
      </div>
      <a href={submission.url} {...external} className={buttonClass('secondary', 'sm')}
        aria-label={`${isPdf ? 'Open PDF' : 'Open link'} (opens in a new tab)`}>
        {isPdf ? 'Open PDF' : 'Open link'}
      </a>
    </div>
  );
}

export default EvidencePreview;
