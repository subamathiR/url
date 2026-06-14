import { Link2, LogOut, User, Sun, Moon } from 'lucide-react';
import { removeAuthToken } from '../utils/api';

interface NavbarProps {
  user: {
    username: string;
    email: string;
  } | null;
  onLogout: () => void;
  onViewProfile: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function Navbar({ user, onLogout, onViewProfile, theme, onToggleTheme }: NavbarProps) {
  const handleLogout = () => {
    removeAuthToken();
    onLogout();
  };

  return (
    <nav className="navbar glass-panel" style={{ borderRadius: 0, borderTop: 'none', borderLeft: 'none', borderRight: 'none' }}>
      <a href="/" className="navbar-brand">
        <div style={{ 
          background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)',
          width: '38px',
          height: '38px',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
          transition: 'all 0.3s ease'
        }}>
          <Link2 size={20} style={{ color: 'white' }} />
        </div>
        <span className="navbar-logo-text">SwiftLink</span>
      </a>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* Theme Toggle Button */}
        <button
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
          style={{ 
            background: theme === 'light' 
              ? 'rgba(99, 102, 241, 0.06)' 
              : 'rgba(255, 255, 255, 0.04)',
            border: `1px solid ${theme === 'light' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(255,255,255,0.06)'}`,
            cursor: 'pointer', 
            padding: '8px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.3s ease',
            color: 'var(--text-primary)'
          }}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>

        {user && (
          <div className="navbar-user">
            <button 
              onClick={onViewProfile}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '10px', 
                background: theme === 'light' 
                  ? 'rgba(99, 102, 241, 0.06)' 
                  : 'rgba(255, 255, 255, 0.04)',
                border: `1px solid ${theme === 'light' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(255,255,255,0.06)'}`,
                borderRadius: '10px',
                cursor: 'pointer',
                padding: '6px 14px 6px 8px',
                transition: 'all 0.3s ease',
                color: 'var(--text-primary)'
              }}
              title="View Profile Details"
            >
              <div style={{ 
                width: '28px', 
                height: '28px', 
                borderRadius: '8px', 
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
              }}>
                <User size={14} style={{ color: 'white' }} />
              </div>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                {user.username}
              </span>
            </button>

            <button 
              onClick={handleLogout} 
              className="btn btn-secondary btn-small"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '10px' }}
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
