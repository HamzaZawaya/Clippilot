import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AuthScreen, Field, SubmitButton, fieldClass } from '../components/AuthScreen';

export function Login() {
  const { token, ready, setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!ready) {
    return <div className="grid min-h-screen place-items-center text-mist">Loading…</div>;
  }
  if (token) return <Navigate to="/" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await api.login(email, password);
      setSession(result.token, result.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in.');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthScreen
      title="Welcome back"
      lede="Sign in to see your jobs and clips."
      footer={
        <>
          New here?{' '}
          <Link className="text-lime" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email">
          <input className={fieldClass} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password">
          <input
            className={fieldClass}
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error ? (
          <p className="text-sm text-coral" role="alert">
            {error}
          </p>
        ) : null}
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
    </AuthScreen>
  );
}
