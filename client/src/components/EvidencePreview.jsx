import { formatBytes } from '../utils/submissions';

const linkClass = 'font-medium text-slate-900 underline break-all';
const external = { target: '_blank', rel: 'noopener noreferrer' };

// Shows an image inline; PDFs and external links open in a new tab.
function EvidencePreview({ submission }) {
  if (submission.type === 'image') {
    return (
      <a href={submission.url} {...external}>
        <img src={submission.url} alt={`Evidence version ${submission.version}`}
          className="max-h-96 rounded-md border border-slate-200" />
      </a>
    );
  }
  if (submission.type === 'pdf') {
    return (
      <a href={submission.url} {...external} className={linkClass}>
        Open PDF: {submission.file?.originalName} ({formatBytes(submission.file?.size || 0)})
      </a>
    );
  }
  return (
    <a href={submission.url} {...external} className={linkClass}>
      {submission.url}
    </a>
  );
}

export default EvidencePreview;
