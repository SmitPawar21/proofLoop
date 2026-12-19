import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import AuthCard from '../components/AuthCard';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { getHomePath, validateLogin } from '../utils/auth';

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const validationErrors = validateLogin(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const user = await login({ email: form.email.trim(), password: form.password });
      // Return to the page that sent the user here, or their role's dashboard.
      navigate(location.state?.from || getHomePath(user.role), { replace: true });
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Log in"
      error={serverError}
      footer={
        <>
          No account?{' '}
          <Link to="/register" className="font-medium text-slate-900 underline">
            Register
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField label="Email" name="email" type="email" autoComplete="email"
          value={form.email} onChange={handleChange} error={errors.email} />
        <FormField label="Password" name="password" type="password" autoComplete="current-password"
          value={form.password} onChange={handleChange} error={errors.password} />
        <button type="submit" disabled={submitting}
          className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}

export default LoginPage;
