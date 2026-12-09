import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button, Input, Alert, Card } from '../components/ui';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', username: '', full_name: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('Passwords do not match');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setLoading(true);
    try {
      await register({ email: form.email, username: form.username, full_name: form.full_name, password: form.password });
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const update = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <div className="auth-page min-h-screen bg-surface-950 flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary-600/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-primary-600/10 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-slide-up">
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-primary-500 to-primary-700 rounded-2xl flex items-center justify-center text-white font-bold text-xl mx-auto mb-4 shadow-2xl shadow-primary-900/40">
            AI
          </div>
          <h1 className="text-2xl font-bold text-surface-50">Create your account</h1>
          <p className="text-surface-400 text-sm mt-1">Start building better specifications today</p>
        </div>

        <Card className="shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert type="error">{error}</Alert>}

            <div className="grid grid-cols-2 gap-3">
              <Input id="username" label="Username" placeholder="john_doe" value={form.username} onChange={update('username')} required minLength={3} />
              <Input id="full_name" label="Full Name" placeholder="John Doe" value={form.full_name} onChange={update('full_name')} />
            </div>
            <Input id="reg-email" label="Email" type="email" placeholder="you@example.com" value={form.email} onChange={update('email')} required autoComplete="email" />
            <Input id="reg-password" label="Password" type="password" placeholder="Min. 8 characters" value={form.password} onChange={update('password')} required />
            <Input id="confirm" label="Confirm Password" type="password" placeholder="Repeat password" value={form.confirm} onChange={update('confirm')} required />

            <Button type="submit" className="w-full justify-center mt-2" loading={loading} size="lg">
              Create Account
            </Button>
          </form>

          <div className="divider" />
          <p className="text-center text-sm text-surface-500">
            Already have an account?{' '}
            <Link to="/login" className="text-primary-400 hover:text-primary-300 font-medium">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
