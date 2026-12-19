import { useEffect, useState } from 'react';
import { getHealth } from '../services/api';

function HealthStatus() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return <p className="text-sm text-red-600">API unreachable: {error}</p>;
  }

  if (!health) {
    return <p className="text-sm text-slate-500">Checking API status…</p>;
  }

  const dbConnected = health.database === 'connected';

  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-green-600" />
        API: <span className="font-medium text-slate-900">{health.status}</span>
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dbConnected ? 'bg-green-600' : 'bg-amber-500'}`} />
        Database: <span className="font-medium text-slate-900">{health.database}</span>
      </li>
    </ul>
  );
}

export default HealthStatus;
