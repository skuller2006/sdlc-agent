import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button, Input, Alert, Card } from '../components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Login failed. Check your credentials or register a new account.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoCredentials = () => {
    setEmail('admin@sdlcagent.com');
    setPassword('Password123!');
  };

  return (
    <div className="min-h-screen bg-surface-950 flex items-center justify-center p-4">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-primary-600/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-slide-up">
        {/* Brand */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-primary-500 to-violet-600 rounded-2xl flex items-center justify-center text-white font-bold text-xl mx-auto mb-4 shadow-2xl shadow-primary-900/40">
            AI
          </div>
          <h1 className="text-2xl font-bold text-surface-50">Welcome back</h1>
          <p className="text-surface-400 text-sm mt-1">Sign in to your SDLC Agent account</p>
        </div>

        <Card className="shadow-2xl">
          {/* Demo account helper card */}
          <div className="mb-4 p-3 bg-surface-900/90 rounded-xl border border-surface-800 text-xs flex items-center justify-between">
            <div>
              <span className="font-semibold text-primary-300">Default Demo Account:</span>
              <p className="text-surface-400 text-[11px] font-mono mt-0.5">admin@sdlcagent.com / Password123!</p>
            </div>
            <button
              type="button"
              onClick={handleDemoCredentials}
              className="px-2.5 py-1 bg-primary-600/80 hover:bg-primary-600 text-white rounded-md text-xs font-medium transition-colors"
            >
              Fill Demo
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert type="error">{error}</Alert>}

            <Input
              id="email"
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            <Input
              id="password"
              label="Password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />

            <Button
              type="submit"
              className="w-full justify-center mt-2"
              loading={loading}
              size="lg"
            >
              Sign In
            </Button>
          </form>

          <div className="divider" />
          <p className="text-center text-sm text-surface-500">
            Don't have an account?{' '}
            <Link to="/register" className="text-primary-400 hover:text-primary-300 font-medium">
              Create one
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
