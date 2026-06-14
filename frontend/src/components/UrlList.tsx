import { useState } from 'react';
import { Copy, QrCode, BarChart3, Edit2, Trash2, Check, X, ExternalLink, Play, Pause, Globe, Search, Zap, Lock } from 'lucide-react';

import { apiRequest } from '../utils/api';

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

interface UrlListProps {
  links: LinkItem[];
  onRefresh: () => void;
  onViewAnalytics: (id: number) => void;
  showToast: (message: string, type: 'success' | 'error') => void;
  onShowQr: (link: LinkItem) => void;
}

export default function UrlList({ links, onRefresh, onViewAnalytics, showToast, onShowQr }: UrlListProps) {
  const [copyingId, setCopyingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingUrl, setEditingUrl] = useState('');
  
  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'paused'>('all');
  
  // Sorting state
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'clicks_desc' | 'clicks_asc' | 'alias'>('newest');

  // Copy to clipboard helper
  const handleCopy = async (id: number, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyingId(id);
      showToast('Copied short URL to clipboard!', 'success');
      setTimeout(() => setCopyingId(null), 2000);
    } catch (err) {
      showToast('Failed to copy URL', 'error');
    }
  };

  // Inline edit handler
  const handleStartEdit = (link: LinkItem) => {
    setEditingId(link.id);
    setEditingUrl(link.original_url);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingUrl('');
  };

  const handleSaveEdit = async (id: number) => {
    if (!editingUrl) return;

    try {
      await apiRequest(`/urls/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ originalUrl: editingUrl })
      });
      showToast('Destination URL updated!', 'success');
      setEditingId(null);
      onRefresh();
    } catch (err: any) {
      showToast(err.message || 'Failed to update URL', 'error');
    }
  };

  // Delete handler
  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this shortened URL?')) return;

    try {
      await apiRequest(`/urls/${id}`, {
        method: 'DELETE'
      });
      showToast('URL deleted successfully', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete URL', 'error');
    }
  };

  // Toggle Active/Inactive handler
  const handleToggleActive = async (id: number) => {
    try {
      await apiRequest(`/urls/${id}/toggle-active`, {
        method: 'PATCH'
      });
      showToast('Link status updated successfully!', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message || 'Failed to update link status', 'error');
    }
  };

  // QR Code Display Helper
  const handleShowQr = (link: LinkItem) => {
    onShowQr(link);
  };

  // Simulate Clicks Helper
  const handleSimulateClicks = async (id: number) => {
    try {
      await apiRequest(`/urls/${id}/simulate-clicks`, {
        method: 'POST'
      });
      showToast('Generated 20 simulated visitor clicks!', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message || 'Failed to simulate clicks', 'error');
    }
  };


  // Filtering and Sorting Logic
  const filteredLinks = links
    .filter((link) => {
      const matchesSearch = 
        link.original_url.toLowerCase().includes(searchQuery.toLowerCase()) ||
        link.short_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (link.custom_alias && link.custom_alias.toLowerCase().includes(searchQuery.toLowerCase()));
        
      const isExpired = link.expires_at ? new Date(link.expires_at).getTime() <= Date.now() : false;
      const isPaused = !link.is_active;
      
      let matchesStatus = true;
      if (statusFilter === 'active') {
        matchesStatus = link.is_active && !isExpired;
      } else if (statusFilter === 'expired') {
        matchesStatus = isExpired;
      } else if (statusFilter === 'paused') {
        matchesStatus = isPaused;
      }
      
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      } else if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else if (sortBy === 'clicks_desc') {
        return (b.clicks_count || 0) - (a.clicks_count || 0);
      } else if (sortBy === 'clicks_asc') {
        return (a.clicks_count || 0) - (b.clicks_count || 0);
      } else if (sortBy === 'alias') {
        const nameA = a.custom_alias || a.short_code;
        const nameB = b.custom_alias || b.short_code;
        return nameA.localeCompare(nameB);
      }
      return 0;
    });

  return (
    <div className="glass-panel" style={{ padding: '24px', flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '20px' }}>
        <h3 style={{ fontFamily: 'var(--font-heading)' }}>Your Shortened Links</h3>
        
        {/* Search & Filter Workspace */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Search Bar */}
          <div style={{ position: 'relative', flex: '1', minWidth: '200px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '38px', paddingTop: '8px', paddingBottom: '8px', fontSize: '0.85rem' }}
              placeholder="Search original URL or short code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Filter Tabs */}
          <div style={{ display: 'flex', gap: '4.8px', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-glass)', flexWrap: 'wrap' }}>
            {(['all', 'active', 'expired', 'paused'] as const).map((tab) => (
              <button
                key={tab}
                className="btn btn-secondary btn-small"
                style={{ 
                  padding: '4px 10px', 
                  fontSize: '0.75rem', 
                  background: statusFilter === tab ? 'var(--primary)' : 'none',
                  borderColor: statusFilter === tab ? 'var(--primary)' : 'transparent',
                  color: statusFilter === tab ? 'white' : 'var(--text-secondary)'
                }}
                onClick={() => setStatusFilter(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          {/* Sorting Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Sort:</span>
            <select
              className="form-input"
              style={{ 
                padding: '4px 10px', 
                fontSize: '0.75rem', 
                width: 'auto', 
                height: '32px',
                background: 'var(--bg-glass)',
                border: '1px solid var(--border-glass)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
            >
              <option value="newest" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Newest</option>
              <option value="oldest" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Oldest</option>
              <option value="clicks_desc" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Clicks (High-Low)</option>
              <option value="clicks_asc" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Clicks (Low-High)</option>
              <option value="alias" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Alias / Code</option>
            </select>
          </div>
        </div>
      </div>

      {links.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '1rem', marginBottom: '8px' }}>No shortened links yet.</p>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Use the form on the left to create your first link.</p>
        </div>
      ) : filteredLinks.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '1rem', marginBottom: '8px' }}>No matching links found.</p>
        </div>
      ) : (
        <div className="table-container">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Original Link</th>
                <th>Short Link</th>
                <th>Created</th>
                <th>Clicks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLinks.map((link) => {
                const isEditing = editingId === link.id;
                const isExpired = link.expires_at ? new Date(link.expires_at).getTime() <= Date.now() : false;

                return (
                  <tr key={link.id} style={{ opacity: !link.is_active ? 0.6 : 1 }}>
                    <td>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                          <input
                            type="text"
                            className="form-input"
                            style={{ padding: '6px 10px', fontSize: '0.85rem' }}
                            value={editingUrl}
                            onChange={(e) => setEditingUrl(e.target.value)}
                          />
                          <button 
                            className="btn btn-primary btn-small btn-icon"
                            onClick={() => handleSaveEdit(link.id)}
                            title="Save"
                          >
                            <Check size={14} />
                          </button>
                          <button 
                            className="btn btn-secondary btn-small btn-icon"
                            onClick={handleCancelEdit}
                            title="Cancel"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span 
                            className="original-url-cell" 
                            title={link.original_url}
                            style={{ 
                              color: isExpired ? 'var(--text-muted)' : 'var(--text-primary)',
                              textDecoration: !link.is_active ? 'line-through' : 'none'
                            }}
                          >
                            {link.original_url}
                          </span>
                          <button 
                            className="btn btn-secondary btn-small btn-icon"
                            style={{ padding: '4px', background: 'none', border: 'none' }}
                            onClick={() => handleStartEdit(link)}
                            title="Edit URL"
                          >
                            <Edit2 size={12} style={{ color: 'var(--text-secondary)' }} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <a 
                          href={link.shortUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          style={{ 
                            color: !link.is_active || isExpired ? 'var(--text-muted)' : 'var(--accent)',
                            textDecoration: !link.is_active ? 'line-through' : 'none',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          /{link.short_code}
                          <ExternalLink size={12} />
                        </a>
                        {link.is_protected && (
                          <span title="Password Protected Link" style={{ display: 'inline-flex', alignItems: 'center' }}>
                            <Lock 
                              size={12} 
                              style={{ color: 'var(--warning)' }} 
                            />
                          </span>
                        )}
                        {link.expires_at && (
                          <span 
                            className={`badge ${isExpired ? 'badge-secondary' : 'badge-info'}`} 
                            style={{ fontSize: '0.65rem', padding: '2px 4px' }}
                            title={`Expires: ${new Date(link.expires_at).toLocaleString()}`}
                          >
                            {isExpired ? 'Expired' : 'Expiring'}
                          </span>
                        )}
                        {!link.is_active && (
                          <span 
                            className="badge badge-secondary" 
                            style={{ fontSize: '0.65rem', padding: '2px 4px', background: 'rgba(244,63,94,0.15)', color: '#ff4a6b', borderColor: 'rgba(244,63,94,0.3)' }}
                            title="This link is paused by owner"
                          >
                            Paused
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {new Date(link.created_at).toLocaleDateString()}
                    </td>
                    <td>
                      <span className={`badge ${link.clicks_count > 0 ? 'badge-success' : 'badge-secondary'}`}>
                        {link.clicks_count} {link.clicks_count === 1 ? 'click' : 'clicks'}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn btn-secondary btn-small btn-icon"
                          onClick={() => handleCopy(link.id, link.shortUrl)}
                          title="Copy short link"
                        >
                          <Copy size={14} style={{ color: copyingId === link.id ? 'var(--success)' : 'inherit' }} />
                        </button>
                        
                        <button
                          className={`btn btn-small btn-icon ${link.is_active ? 'btn-secondary' : 'btn-danger'}`}
                          onClick={() => handleToggleActive(link.id)}
                          title={link.is_active ? "Pause Short Link" : "Resume Short Link"}
                          style={{ 
                            background: !link.is_active ? 'rgba(244, 63, 94, 0.15)' : '',
                            color: !link.is_active ? '#ff4a6b' : ''
                          }}
                        >
                          {link.is_active ? <Pause size={14} /> : <Play size={14} style={{ fill: 'currentColor' }} />}
                        </button>

                        <button
                          className="btn btn-secondary btn-small btn-icon"
                          onClick={() => handleShowQr(link)}
                          title="Show QR Code"
                        >
                          <QrCode size={14} />
                        </button>
                        
                        <a
                          href={`/?stats=${link.short_code}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-small btn-icon"
                          title="View Public Stats Page"
                        >
                          <Globe size={14} style={{ color: 'var(--accent)' }} />
                        </a>

                        <button
                          className="btn btn-secondary btn-small btn-icon"
                          onClick={() => handleSimulateClicks(link.id)}
                          title="Simulate 20 Clicks (Demo Data)"
                          style={{ color: 'var(--warning)' }}
                        >
                          <Zap size={14} fill="currentColor" />
                        </button>

                        <button
                          className="btn btn-secondary btn-small btn-icon"
                          onClick={() => onViewAnalytics(link.id)}
                          title="View Private Performance Panel"
                        >
                          <BarChart3 size={14} style={{ color: 'var(--primary)' }} />
                        </button>

                        
                        <button
                          className="btn btn-danger btn-small btn-icon"
                          onClick={() => handleDelete(link.id)}
                          title="Delete short link"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

    </div>
  );
}
