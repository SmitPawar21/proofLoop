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
    <ul className="space-y-1 text-sm">
      <li>
        API: <span className="font-medium text-green-600">{health.status}</span>
      </li>
      <li>
        Database:{' '}
        <span className={`font-medium ${dbConnected ? 'text-green-600' : 'text-amber-600'}`}>
          {health.database}
        </span>
      </li>
    </ul>
  );
}

export default HealthStatus;
