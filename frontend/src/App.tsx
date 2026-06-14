import { useState, useEffect } from 'react';
import { Link2, Globe, Activity, CheckCircle2, AlertTriangle, Loader2, X, User, Download, Lock } from 'lucide-react';
import { apiRequest, getAuthToken } from './utils/api';
import Auth from './components/Auth';
import Navbar from './components/Navbar';
import UrlForm from './components/UrlForm';
import UrlList from './components/UrlList';
import AnalyticsDetails from './components/AnalyticsDetails';

interface UserProfile {
  id: number;
  username: string;
  email: string;
  created_at: string;
}

interface LinkItem {
  id: number;
  original_url: string;
  short_code: string;
  custom_alias: string | null;
  created_at: string;
  expires_at: string | null;
  clicks_count: number;
  shortUrl: string;
  is_active: boolean;
  is_protected: boolean;
}

interface Toast {
  message: string;
  type: 'success' | 'error';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [selectedUrlId, setSelectedUrlId] = useState<number | null>(null);
  
  // Profile Modal state
  const [showProfileModal, setShowProfileModal] = useState(false);

  // QR Popover state
  const [activeQr, setActiveQr] = useState<{ id: number; code: string; dataUrl: string; shortUrl: string } | null>(null);
  const [serverConfig, setServerConfig] = useState<{ localIps: string[]; port: number; baseUrl: string } | null>(null);
  const [customQrHost, setCustomQrHost] = useState('');
  const [loadingQr, setLoadingQr] = useState(false);

  // Theme state
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'dark';
  });

  // Public Stats state
  const [publicStatsCode, setPublicStatsCode] = useState<string | null>(null);

  // Link Unlocking state (password protection)
  const [unlockCode, setUnlockCode] = useState<string | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  
  // Toast Alert System
  const [toast, setToast] = useState<Toast | null>(null);
  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  };

  // Apply Theme effect
  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      document.body.classList.add('light');
    } else {
      document.documentElement.removeAttribute('data-theme');
      document.body.classList.remove('light');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Fetch server config for local IPs
  const fetchServerConfig = async () => {
    try {
      const config = await apiRequest('/urls/server-config');
      setServerConfig(config);
    } catch (err) {
      console.warn('Failed to fetch server configuration:', err);
    }
  };

  // QR Code Display Helper
  const handleShowQr = async (link: LinkItem, overrideHost?: string) => {
    setLoadingQr(true);
    const hostParam = overrideHost !== undefined ? overrideHost : customQrHost;
    const query = hostParam ? `?host=${encodeURIComponent(hostParam)}` : '';
    
    // Show modal immediately with loading state
    setActiveQr({
      id: link.id,
      code: link.short_code,
      dataUrl: '',
      shortUrl: `${hostParam || 'http://localhost:5000'}/${link.short_code}`
    });

    try {
      const data = await apiRequest(`/urls/${link.id}/qr${query}`);
      setActiveQr({
        id: link.id,
        code: link.short_code,
        dataUrl: data.qrCode,
        shortUrl: data.shortUrl
      });
      if (overrideHost !== undefined) {
        setCustomQrHost(overrideHost);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to retrieve QR code', 'error');
      setActiveQr(null);
    } finally {
      setLoadingQr(false);
    }
  };

  // Download QR Code Helper
  const handleDownloadQr = (qrCodeDataUrl: string, code: string) => {
    if (qrCodeDataUrl.startsWith('data:')) {
      const link = document.createElement('a');
      link.href = qrCodeDataUrl;
      link.download = `qrcode-${code}.png`;
      link.click();
    } else {
      window.open(qrCodeDataUrl, '_blank');
    }
  };

  // Verify password for unlocking
  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockCode || !unlockPassword) return;

    setUnlocking(true);
    setUnlockError(null);

    try {
      const data = await apiRequest(`/urls/${unlockCode}/verify-password`, {
        method: 'POST',
        body: JSON.stringify({ password: unlockPassword })
      });
      
      // Verification succeeded, redirect browser directly to target URL
      window.location.href = data.originalUrl;
    } catch (err: any) {
      setUnlockError(err.message || 'Incorrect password. Please try again.');
    } finally {
      setUnlocking(false);
    }
  };

  // Restore session
  const verifySession = async () => {
    const token = getAuthToken();
    if (!token) {
      setLoadingSession(false);
      return;
    }

    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      fetchLinks();
      fetchServerConfig();
    } catch (err) {
      console.warn('Session verification failed, logging out...');
      localStorage.removeItem('token');
    } finally {
      setLoadingSession(false);
    }
  };

  // Fetch URL links
  const fetchLinks = async () => {
    setLoadingLinks(true);
    try {
      const data = await apiRequest('/urls');
      setLinks(data);
    } catch (err: any) {
      showToast(err.message || 'Failed to retrieve links list', 'error');
    } finally {
      setLoadingLinks(false);
    }
  };

  useEffect(() => {
    verifySession();

    // Check for redirect errors (e.g. not_found, expired, paused) or public stats request
    const params = new URLSearchParams(window.location.search);
    const errorParam = params.get('error');
    const statsParam = params.get('stats');
    const unlockParam = params.get('unlock');

    if (unlockParam) {
      setUnlockCode(unlockParam);
    }

    if (statsParam) {
      setPublicStatsCode(statsParam);
    }

    if (errorParam === 'not_found') {
      showToast('The short link you followed does not exist.', 'error');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (errorParam === 'expired') {
      showToast('The short link you followed has expired.', 'error');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (errorParam === 'paused') {
      showToast('The short link you followed is temporarily paused by the owner.', 'error');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handleAuthSuccess = (userData: UserProfile) => {
    setUser(userData);
    fetchLinks();
    fetchServerConfig();
  };

  const handleLogout = () => {
    setUser(null);
    setLinks([]);
    setSelectedUrlId(null);
    setShowProfileModal(false);
  };

  // Aggregated Statistics
  const totalLinks = links.length;
  const totalClicks = links.reduce((sum, link) => sum + (link.clicks_count || 0), 0);
  const activeLinks = links.filter((link) => {
    if (!link.expires_at) return true;
    return new Date(link.expires_at).getTime() > Date.now();
  }).length;

  if (loadingSession) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
        <Loader2 className="animate-spin" size={36} style={{ color: 'var(--primary)', animation: 'spin 1.5s linear infinite' }} />
        <p style={{ fontFamily: 'var(--font-heading)', color: 'var(--text-secondary)' }}>Loading session...</p>
      </div>
    );
  }

  // Render Password Unlock Screen
  if (unlockCode) {
    return (
      <div className="app-container">
        {toast && (
          <div className={`toast toast-${toast.type} glass-panel`}>
            {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{toast.message}</span>
          </div>
        )}
        <Navbar 
          user={null} 
          onLogout={() => {}} 
          onViewProfile={() => {}}
          theme={theme}
          onToggleTheme={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
        />
        <main className="main-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '75vh' }}>
          <div className="glass-panel animate-fade-in" style={{ padding: '36px', maxWidth: '450px', width: '100%', textAlign: 'center' }}>
            <div style={{ 
              width: '60px', 
              height: '60px', 
              borderRadius: '16px', 
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              margin: '0 auto 20px',
              boxShadow: '0 4px 20px rgba(99, 102, 241, 0.25)'
            }}>
              <Lock size={28} style={{ color: 'white' }} />
            </div>
            
            <h2 style={{ fontFamily: 'var(--font-heading)', marginBottom: '10px', fontSize: '1.5rem' }}>Protected Link</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '24px' }}>
              The short link <strong>/{unlockCode}</strong> is password protected. Enter the password below to gain access.
            </p>
            
            <form onSubmit={handleVerifyPassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ textAlign: 'left' }}>
                <label className="form-label" htmlFor="unlock-password">Password</label>
                <input
                  id="unlock-password"
                  type="password"
                  className="form-input"
                  placeholder="Enter link password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  required
                />
              </div>

              {unlockError && (
                <div style={{ color: 'var(--error)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <AlertTriangle size={14} />
                  <span>{unlockError}</span>
                </div>
              )}

              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ width: '100%', padding: '12px' }}
                disabled={unlocking}
              >
                {unlocking ? 'Verifying...' : 'Unlock & Redirect'}
              </button>

              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ width: '100%' }}
                onClick={() => {
                  setUnlockCode(null);
                  window.history.replaceState({}, document.title, '/');
                }}
              >
                Cancel
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // Render Public Stats Page View
  if (publicStatsCode) {
    return (
      <div className="app-container">
        {toast && (
          <div className={`toast toast-${toast.type} glass-panel`}>
            {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{toast.message}</span>
          </div>
        )}
        <Navbar 
          user={null} 
          onLogout={() => {}} 
          onViewProfile={() => {}}
          theme={theme}
          onToggleTheme={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
        />
        <main className="main-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '75vh' }}>
          <div className="glass-panel animate-fade-in" style={{ padding: '36px', maxWidth: '500px', width: '100%', textAlign: 'center' }}>
            <Globe size={48} style={{ color: 'var(--accent)', marginBottom: '16px' }} />
            <h2 style={{ fontFamily: 'var(--font-heading)', marginBottom: '10px' }}>Public Performance Board</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '24px' }}>
              Viewing statistics for link short code: <strong>/{publicStatsCode}</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button 
                className="btn btn-primary"
                onClick={() => setSelectedUrlId(null) /* force overlay open */}
              >
                Open Analytics Overlay
              </button>
              <button 
                className="btn btn-secondary"
                onClick={() => {
                  setPublicStatsCode(null);
                  window.history.replaceState({}, document.title, '/');
                }}
              >
                Go to Homepage / Sign In
              </button>
            </div>
          </div>
          
          <AnalyticsDetails 
            key={publicStatsCode} // Key forces clean repaint on click
            urlId={publicStatsCode} 
            onClose={() => {
              setPublicStatsCode(null);
              window.history.replaceState({}, document.title, '/');
            }} 
            showToast={showToast}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Toast Alert */}
      {toast && (
        <div className={`toast toast-${toast.type} glass-panel`}>
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      <Navbar 
        user={user} 
        onLogout={handleLogout} 
        onViewProfile={() => setShowProfileModal(true)}
        theme={theme}
        onToggleTheme={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
      />

      <main className="main-content">
        {!user ? (
          <Auth onAuthSuccess={handleAuthSuccess} />
        ) : (
          <div className="animate-fade-in">
            {/* KPI Stats Strip */}
            <div className="stats-strip">
              <div className="stat-card glass-panel">
                <div className="stat-icon">
                  <Link2 size={22} />
                </div>
                <div className="stat-info">
                  <h4>Total Links</h4>
                  <p>{totalLinks}</p>
                </div>
              </div>

              <div className="stat-card glass-panel">
                <div className="stat-icon">
                  <Globe size={22} />
                </div>
                <div className="stat-info">
                  <h4>Total Clicks</h4>
                  <p>{totalClicks}</p>
                </div>
              </div>

              <div className="stat-card glass-panel">
                <div className="stat-icon">
                  <Activity size={22} />
                </div>
                <div className="stat-info">
                  <h4>Active Links</h4>
                  <p>{activeLinks} <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 400 }}>/ {totalLinks}</span></p>
                </div>
              </div>
            </div>

            {/* Dashboard Workspace */}
            <div className="dashboard-grid">
              <UrlForm onUrlCreated={fetchLinks} showToast={showToast} />
              
              {loadingLinks ? (
                <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '200px' }}>
                  <Loader2 className="animate-spin" size={24} style={{ color: 'var(--primary)', animation: 'spin 1.5s linear infinite' }} />
                </div>
              ) : (
                <UrlList 
                  links={links} 
                  onRefresh={fetchLinks} 
                  onViewAnalytics={(id) => setSelectedUrlId(id)} 
                  showToast={showToast}
                  onShowQr={handleShowQr}
                />
              )}
            </div>

            {/* Detailed Analytics Slide-over Overlay */}
            {selectedUrlId !== null && (
              <AnalyticsDetails 
                key={selectedUrlId} // Key forces clean repaint on click
                urlId={selectedUrlId} 
                onClose={() => setSelectedUrlId(null)} 
                showToast={showToast}
                onRefreshList={fetchLinks}
              />
            )}
          </div>
        )}
      </main>

      {/* User Profile Modal Overlay */}
      {showProfileModal && user && (
        <>
          <div className="qr-overlay" onClick={() => setShowProfileModal(false)}></div>
          <div className="qr-popover glass-panel animate-fade-in" style={{ width: '400px', padding: '0', transform: 'translate(-50%, -50%)', overflow: 'hidden', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            {/* Gradient Header */}
            <div style={{
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)',
              padding: '28px 24px 44px',
              position: 'relative',
              textAlign: 'center',
              flexShrink: 0
            }}>
              <button 
                onClick={() => setShowProfileModal(false)}
                style={{ 
                  position: 'absolute', top: '12px', right: '12px',
                  background: 'rgba(255,255,255,0.15)', 
                  border: 'none', cursor: 'pointer', 
                  borderRadius: '8px', padding: '6px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.25)')}
                onMouseOut={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.15)')}
              >
                <X size={16} style={{ color: 'white' }} />
              </button>
              <h3 style={{ fontFamily: 'var(--font-heading)', color: 'white', fontSize: '1.1rem', fontWeight: 700, letterSpacing: '-0.01em' }}>My Account</h3>
            </div>

            {/* Avatar overlapping header */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '-32px', padding: '0 24px', flexShrink: 0 }}>
              <div style={{ 
                width: '68px', 
                height: '68px', 
                borderRadius: '18px', 
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                boxShadow: '0 4px 20px rgba(99, 102, 241, 0.35), 0 0 0 4px var(--bg-secondary)',
                border: '3px solid var(--bg-secondary)'
              }}>
                <User size={30} style={{ color: 'white' }} />
              </div>
              <div style={{ textAlign: 'center', marginTop: '12px' }}>
                <h4 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>{user.username}</h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '3px' }}>{user.email}</p>
              </div>
            </div>

            {/* Stats Grid */}
            <div style={{ padding: '20px 24px 24px', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' }}>
              {[
                { label: 'Member Since', value: new Date(user.created_at).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }), type: 'text' },
                { label: 'Shortened Links', value: totalLinks, type: 'success' },
                { label: 'Total Clicks', value: totalClicks, type: 'info' },
                { label: 'Active Links', value: activeLinks, type: 'secondary' },
              ].map((item, idx) => (
                <div key={idx} style={{ 
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 14px', borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.03)',
                  border: '1px solid var(--border-glass)',
                  fontSize: '0.85rem'
                }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{item.label}</span>
                  {item.type === 'text' ? (
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.83rem' }}>{item.value}</span>
                  ) : (
                    <span className={`badge badge-${item.type}`} style={{ padding: '3px 10px', fontSize: '0.72rem' }}>{item.value}</span>
                  )}
                </div>
              ))}

              <button 
                className="btn btn-secondary"
                style={{ width: '100%', marginTop: '10px', borderRadius: '12px' }}
                onClick={() => setShowProfileModal(false)}
              >
                Close Profile
              </button>
            </div>
          </div>
        </>
      )}

      {/* QR Code Popover Modal */}
      {activeQr && (
        <>
          <div className="qr-overlay" onClick={() => setActiveQr(null)}></div>
          <div className="qr-popover glass-panel animate-fade-in" style={{ width: '400px', padding: '24px', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <h4 style={{ color: 'var(--text-primary)', marginBottom: '4px' }}>QR Code for /{activeQr.code}</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', wordBreak: 'break-all' }}>
              Scan to open: <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{activeQr.shortUrl}</span>
            </p>
            
            <div className="qr-image" style={{ background: 'white', padding: '16px', borderRadius: '12px', margin: '14px 0', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              {loadingQr ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '200px', height: '200px' }}>
                  <Loader2 className="animate-spin" size={24} style={{ color: 'var(--primary)' }} />
                </div>
              ) : (
                <img 
                  src={activeQr.dataUrl || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>'} 
                  alt="QR Code" 
                  style={{ display: 'block', width: '200px', height: '200px' }}
                />
              )}
            </div>

            {/* Host customization section */}
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px', textAlign: 'left' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Target Domain / IP (for mobile scanning)
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  type="text" 
                  className="form-input" 
                  style={{ fontSize: '0.8rem', padding: '6px 10px', height: '36px', flex: 1 }}
                  placeholder="e.g. http://192.168.1.15:5000"
                  value={customQrHost}
                  onChange={(e) => setCustomQrHost(e.target.value)}
                />
                <button 
                  className="btn btn-primary btn-small"
                  style={{ height: '36px', padding: '0 12px' }}
                  onClick={() => {
                    const currentLink = links.find(l => l.id === activeQr.id);
                    if (currentLink) {
                      handleShowQr(currentLink, customQrHost);
                    }
                  }}
                >
                  Apply
                </button>
              </div>

              {/* Suggestions */}
              {serverConfig && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', width: '100%' }}>Suggestions:</span>
                  <button 
                    className="btn btn-secondary btn-small" 
                    style={{ fontSize: '0.7rem', padding: '2px 6px', background: 'none' }}
                    onClick={() => {
                      const currentLink = links.find(l => l.id === activeQr.id);
                      if (currentLink) {
                        handleShowQr(currentLink, serverConfig.baseUrl);
                      }
                    }}
                  >
                    Localhost
                  </button>
                  {serverConfig.localIps.map((ip) => {
                    const hostUrl = `http://${ip}:${serverConfig.port}`;
                    return (
                      <button 
                        key={ip}
                        className="btn btn-secondary btn-small" 
                        style={{ fontSize: '0.7rem', padding: '2px 6px', background: 'none' }}
                        onClick={() => {
                          const currentLink = links.find(l => l.id === activeQr.id);
                          if (currentLink) {
                            handleShowQr(currentLink, hostUrl);
                          }
                        }}
                      >
                        IP: {ip}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
              <button 
                className="btn btn-primary btn-small"
                style={{ flex: 1 }}
                onClick={() => handleDownloadQr(activeQr.dataUrl, activeQr.code)}
                disabled={!activeQr.dataUrl}
              >
                <Download size={14} /> Download
              </button>
              <button 
                className="btn btn-secondary btn-small"
                onClick={() => setActiveQr(null)}
              >
                Close
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
