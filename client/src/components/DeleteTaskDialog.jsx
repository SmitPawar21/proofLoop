import { useState } from 'react';
import { deleteTask } from '../services/api';
import { ConfirmDialog } from './Dialog';

// Confirms and performs a task deletion. Used from the task list and the task page.
function DeleteTaskDialog({ task, onCancel, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleConfirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteTask(task.id);
      onDeleted(task);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      title="Delete task?"
      description={`"${task.title}" and all of its evidence will be permanently deleted. Its audit history is kept. This cannot be undone.`}
      confirmLabel="Delete task"
      busy={busy}
      error={error}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    />
  );
}

export default DeleteTaskDialog;
