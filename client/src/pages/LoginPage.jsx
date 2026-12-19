import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import AuthCard from '../components/AuthCard';
import FormField, { focusFirstError } from '../components/FormField';
import { Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getHomePath, validateLogin } from '../utils/auth';

const FIELDS = ['email', 'password'];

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
    if (Object.keys(validationErrors).length > 0) return focusFirstError(validationErrors, FIELDS);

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
      subtitle="Welcome back to ProofLoop."
      error={serverError}
      footer={
        <>
          No account?{' '}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">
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
        <Button type="submit" disabled={submitting} busy={submitting} className="w-full">
          {submitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthCard>
  );
}

export default LoginPage;
