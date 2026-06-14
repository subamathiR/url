import React, { useState } from 'react';
import { User, Mail, Lock, ArrowRight, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { apiRequest, setAuthToken } from '../utils/api';

interface AuthProps {
  onAuthSuccess: (user: any) => void;
}

export default function Auth({ onAuthSuccess }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Validation and states
  const [error, setError] = useState<string | null>(null);
  const [errorSuggestion, setErrorSuggestion] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const switchTab = (toLogin: boolean) => {
    setIsLogin(toLogin);
    setError(null);
    setErrorSuggestion(null);
    setSuccess(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorSuggestion(null);
    setSuccess(null);
    setLoading(true);

    // Frontend validations
    if (!email || !password) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    if (!isLogin && !username) {
      setError('Username is required for registration');
      setLoading(false);
      return;
    }

    if (!isLogin && username.length < 3) {
      setError('Username must be at least 3 characters long');
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      setLoading(false);
      return;
    }

    try {
      if (isLogin) {
        // Login flow
        const data = await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        setAuthToken(data.token);
        setSuccess('Login successful! Redirecting...');
        setTimeout(() => {
          onAuthSuccess(data.user);
        }, 1000);
      } else {
        // Register flow
        const data = await apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ username, email, password })
        });
        setAuthToken(data.token);
        setSuccess('Account created successfully! Logging you in...');
        setTimeout(() => {
          onAuthSuccess(data.user);
        }, 1000);
      }
    } catch (err: any) {
      const msg: string = err.message || 'An error occurred during authentication';
      setError(msg);
      // Smart suggestions based on error
      if (!isLogin && msg.toLowerCase().includes('already registered')) {
        setErrorSuggestion('switch-to-login');
      } else if (isLogin && msg.toLowerCase().includes('invalid email or password')) {
        setErrorSuggestion('switch-to-register');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper animate-fade-in">
      <div className="auth-card glass-panel">
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${isLogin ? 'active' : ''}`}
            onClick={() => { setIsLogin(true); setError(null); setSuccess(null); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${!isLogin ? 'active' : ''}`}
            onClick={() => { setIsLogin(false); setError(null); setSuccess(null); }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              color: '#f43f5e',
              background: 'rgba(244, 63, 94, 0.08)',
              border: '1px solid rgba(244, 63, 94, 0.2)',
              width: '100%',
              padding: '12px 14px',
              marginBottom: '20px',
              gap: '8px',
              borderRadius: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{error}</span>
              </div>
              {errorSuggestion === 'switch-to-login' && (
                <button
                  type="button"
                  onClick={() => switchTab(true)}
                  style={{
                    marginTop: '4px',
                    background: 'rgba(244, 63, 94, 0.15)',
                    border: '1px solid rgba(244, 63, 94, 0.3)',
                    color: '#f43f5e',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                    alignSelf: 'flex-start',
                    transition: 'background 0.2s'
                  }}
                >
                  → Switch to Sign In instead
                </button>
              )}
              {errorSuggestion === 'switch-to-register' && (
                <button
                  type="button"
                  onClick={() => switchTab(false)}
                  style={{
                    marginTop: '4px',
                    background: 'rgba(244, 63, 94, 0.15)',
                    border: '1px solid rgba(244, 63, 94, 0.3)',
                    color: '#f43f5e',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                    alignSelf: 'flex-start',
                    transition: 'background 0.2s'
                  }}
                >
                  → Create a new account instead
                </button>
              )}
            </div>
          )}

          {success && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              color: '#10b981',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.2)',
              width: '100%',
              padding: '12px 14px',
              marginBottom: '20px',
              gap: '8px',
              borderRadius: '10px'
            }}>
              <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{success}</span>
            </div>
          )}

          {!isLogin && (
            <div className="form-group">
              <label className="form-label" htmlFor="username">Username</label>
              <div style={{ position: 'relative' }}>
                <User
                  size={18}
                  style={{
                    position: 'absolute',
                    left: '14px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)'
                  }}
                />
                <input
                  id="username"
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '44px' }}
                  placeholder="johndoe"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="email">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={18}
                style={{
                  position: 'absolute',
                  left: '14px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)'
                }}
              />
              <input
                id="email"
                type="email"
                className="form-input"
                style={{ paddingLeft: '44px' }}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '30px' }}>
            <label className="form-label" htmlFor="password">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={18}
                style={{
                  position: 'absolute',
                  left: '14px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)'
                }}
              />
              <input
                id="password"
                type="password"
                className="form-input"
                style={{ paddingLeft: '44px' }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '14px' }}
            disabled={loading}
          >
            {loading ? 'Processing...' : isLogin ? 'Sign In' : 'Create Account'}
            {!loading && <ArrowRight size={18} />}
          </button>

          {/* Cross-tab navigation hint */}
          <p style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {isLogin ? (
              <>
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchTab(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--primary)',
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    padding: 0,
                    textDecoration: 'underline',
                    textUnderlineOffset: '2px'
                  }}
                >
                  Create one for free
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchTab(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--primary)',
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    padding: 0,
                    textDecoration: 'underline',
                    textUnderlineOffset: '2px'
                  }}
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
}
