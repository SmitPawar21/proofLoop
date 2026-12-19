import { useState } from 'react';
import { useLocation } from 'react-router';
import { Alert } from './ui';

// Shows a success message passed along with a redirect:
//   navigate('/tasks/1', { state: { flash: 'Task created.' } })
// Each navigation gets its own message; dismissing hides it for that page only.
function FlashMessage() {
  const location = useLocation();
  const [dismissedKey, setDismissedKey] = useState(null);
  const message = location.state?.flash;

  if (!message || dismissedKey === location.key) return null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
      <Alert tone="success" onDismiss={() => setDismissedKey(location.key)}>
        {message}
      </Alert>
    </div>
  );
}

export default FlashMessage;
