import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import AuthCard from '../components/AuthCard';
import FormField, { focusFirstError } from '../components/FormField';
import { Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getHomePath, validateRegister } from '../utils/auth';

const FIELDS = ['name', 'email', 'password', 'confirmPassword'];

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
    if (Object.keys(validationErrors).length > 0) return focusFirstError(validationErrors, FIELDS);

    setSubmitting(true);
    try {
      // No role is sent: the server makes every new account a contributor.
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate(getHomePath(user.role), { replace: true, state: { flash: `Welcome to ProofLoop, ${user.name}.` } });
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      subtitle="New accounts start as contributors. An admin can change your role."
      error={serverError}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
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
          hint="At least 8 characters, with a letter and a number."
          value={form.password} onChange={handleChange} error={errors.password} />
        <FormField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password"
          value={form.confirmPassword} onChange={handleChange} error={errors.confirmPassword} />
        <Button type="submit" disabled={submitting} busy={submitting} className="w-full">
          {submitting ? 'Creating account…' : 'Register'}
        </Button>
      </form>
    </AuthCard>
  );
}

export default RegisterPage;
