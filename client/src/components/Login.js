import React, { useState } from 'react';

const DEMO_ACCOUNTS = [
  { role: 'Employee',  email: 'employee@company.com' },
  { role: 'Engineer',  email: 'engineer@company.com' },
  { role: 'Manager',   email: 'manager@company.com'  },
  { role: 'Director',  email: 'director@company.com' },
  { role: 'VP',        email: 'vp@company.com'       },
  { role: 'CFO',       email: 'cfo@company.com'      },
  { role: 'Admin',     email: 'admin@company.com'    },
];

const Login = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const result = await onLogin(email, password);
    if (!result.success) setError(result.error);
    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-box">
        <div className="login-header">
          <div className="login-title">ApprovalFlow</div>
          <div className="login-subtitle">Sign in to your account</div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          {error && <div className="login-error">{error}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="form-input"
              placeholder="you@company.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="form-input"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary btn-full btn-lg">
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="login-accounts">
          <div className="login-accounts-title">Demo accounts</div>
          {DEMO_ACCOUNTS.map(({ role, email: demoEmail }) => (
            <div className="login-account-row" key={role}>
              <span className="badge-role">{role}</span>
              <span className="login-account-email">{demoEmail}</span>
            </div>
          ))}
          <hr className="login-accounts-divider" />
          <div className="login-accounts-password">
            Password: <strong>password123</strong> &nbsp;·&nbsp; Admin: <strong>admin123</strong>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
