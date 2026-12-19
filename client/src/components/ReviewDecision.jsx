import { formatDate } from '../utils/tasks';

// The reviewer's decision on a submission, including the reason.
function ReviewDecision({ review, compact = false }) {
  if (!review?.decision) return null;
  const rejected = review.decision === 'Rejected';

  if (compact) {
    return rejected && review.reason ? (
      <p className="mt-1 text-xs text-red-700">Reason: {review.reason}</p>
    ) : null;
  }

  return (
    <div className={`rounded-md border-l-4 px-4 py-3 text-sm ${rejected ? 'border-red-500 bg-red-50' : 'border-green-600 bg-green-50'}`}>
      <p className={`font-medium ${rejected ? 'text-red-800' : 'text-green-800'}`}>
        {review.decision} by {review.reviewer?.name || 'a reviewer'} on {formatDate(review.reviewedAt)}
      </p>
      {review.reason && (
        <p className="mt-1 whitespace-pre-wrap text-slate-700">
          {rejected ? 'Reason: ' : 'Comment: '}
          {review.reason}
        </p>
      )}
    </div>
  );
}

export default ReviewDecision;
