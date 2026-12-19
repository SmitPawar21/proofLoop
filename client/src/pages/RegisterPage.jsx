import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import AuthCard from '../components/AuthCard';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { getHomePath, validateRegister } from '../utils/auth';

function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const validationErrors = validateRegister(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      // No role is sent: the server makes every new account a contributor.
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate(getHomePath(user.role), { replace: true });
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      error={serverError}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-slate-900 underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField label="Name" name="name" autoComplete="name"
          value={form.name} onChange={handleChange} error={errors.name} />
        <FormField label="Email" name="email" type="email" autoComplete="email"
          value={form.email} onChange={handleChange} error={errors.email} />
        <FormField label="Password" name="password" type="password" autoComplete="new-password"
          value={form.password} onChange={handleChange} error={errors.password} />
        <FormField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password"
          value={form.confirmPassword} onChange={handleChange} error={errors.confirmPassword} />
        <p className="text-xs text-slate-500">
          At least 8 characters with a letter and a number. New accounts start as contributors; an
          admin can change your role.
        </p>
        <button type="submit" disabled={submitting}
          className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
          {submitting ? 'Creating account…' : 'Register'}
        </button>
      </form>
    </AuthCard>
  );
}

export default RegisterPage;
