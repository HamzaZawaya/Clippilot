import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AuthScreen, Field, SubmitButton, fieldClass } from '../components/AuthScreen';

export function Register() {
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
      const result = await api.register(email, password);
      setSession(result.token, result.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the account.');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthScreen
      title="Create an account"
      lede="Your clips stay on this server, and only you can open them."
      footer={
        <>
          Already have one?{' '}
          <Link className="text-lime" to="/login">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email">
          <input className={fieldClass} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password" hint="8+ characters">
          <input
            className={fieldClass}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error ? (
          <p className="text-sm text-coral" role="alert">
            {error}
          </p>
        ) : null}
        <SubmitButton pending={pending}>Create account</SubmitButton>
      </form>
    </AuthScreen>
  );
}
