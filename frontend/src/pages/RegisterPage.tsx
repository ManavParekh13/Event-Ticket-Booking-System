import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AuthCard } from '../components/AuthCard';
import { Alert, Button, TextField } from '../components/ui';
import { toApiError } from '../lib/errors';

export function RegisterPage() {
  const { api, login } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const update = (field: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api.register(form);
      await login(form.email, form.password);
    } catch (caught) {
      setError(toApiError(caught));
      setPending(false);
    }
  }

  return (
    <AuthCard
      title="Create account"
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-indigo-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {error && error.code !== 'VALIDATION_ERROR' && <Alert tone="error">{error.message}</Alert>}
        <TextField
          label="Name"
          autoComplete="name"
          value={form.name}
          onChange={update('name')}
          error={error?.fieldErrors.name}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={update('email')}
          error={error?.fieldErrors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update('password')}
          hint="8 to 72 characters"
          error={error?.fieldErrors.password}
        />
        <Button type="submit" loading={pending} className="w-full">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
