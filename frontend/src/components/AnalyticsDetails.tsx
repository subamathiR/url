import { useEffect, useState } from 'react';
import { X, BarChart3, Clock, Globe, Laptop, RefreshCw, Download } from 'lucide-react';

import { apiRequest } from '../utils/api';

interface AnalyticsData {
  url: {
    id: number;
    original_url: string;
    short_code: string;
    custom_alias: string | null;
    clicks_count: number;
    created_at: string;
  };
  analytics: {
    totalClicks: number;
    lastVisited: string | null;
    trends: { date: string; clicks: number }[];
    browsers: { name: string; count: number }[];
    os: { name: string; count: number }[];
    countries: { name: string; count: number }[];
    recentClicks: {
      visited_at: string;
      ip_address: string;
      browser: string;
      os: string;
      country: string;
    }[];
  };
}

interface AnalyticsDetailsProps {
  urlId: number | string | null;
  onClose: () => void;
  showToast: (message: string, type: 'success' | 'error') => void;
  onRefreshList?: () => void;
}

export default function AnalyticsDetails({ urlId, onClose, showToast, onRefreshList }: AnalyticsDetailsProps) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const isPublic = typeof urlId === 'string';

  const fetchAnalytics = async () => {
    if (!urlId) return;
    setLoading(true);
    try {
      const endpoint = isPublic ? `/urls/public/${urlId}/stats` : `/urls/${urlId}/analytics`;
      const res = await apiRequest(endpoint);
      setData(res);
    } catch (err: any) {
      showToast(err.message || 'Failed to load analytics', 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleResetAnalytics = async () => {
    if (isPublic) return;
    if (!window.confirm('Are you sure you want to reset all analytics for this link? This will permanently delete all click logs and reset count to 0.')) return;

    try {
      await apiRequest(`/urls/${urlId}/reset-analytics`, { method: 'POST' });
      showToast('Analytics reset successfully!', 'success');
      fetchAnalytics();
      if (onRefreshList) onRefreshList();
    } catch (err: any) {
      showToast(err.message || 'Failed to reset analytics', 'error');
    }
  };

  // Export click history as CSV
  const handleExportCsv = () => {
    if (!data) return;
    const clicks = data.analytics.recentClicks;
    if (clicks.length === 0) {
      showToast('No click data to export', 'error');
      return;
    }
    const headers = 'Visited At,IP Address,Browser,OS,Country';
    const rows = clicks.map(c =>
      `"${new Date(c.visited_at).toLocaleString()}","${c.ip_address}","${c.browser}","${c.os}","${c.country}"`
    );
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `analytics-${data.url.short_code}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('CSV downloaded successfully!', 'success');
  };

  // Export click history as JSON
  const handleExportJson = () => {
    if (!data) return;
    const clicks = data.analytics.recentClicks;
    if (clicks.length === 0) {
      showToast('No click data to export', 'error');
      return;
    }
    const json = JSON.stringify({
      shortCode: data.url.short_code,
      originalUrl: data.url.original_url,
      totalClicks: data.analytics.totalClicks,
      exportedAt: new Date().toISOString(),
      clicks
    }, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `analytics-${data.url.short_code}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('JSON downloaded successfully!', 'success');
  };

  useEffect(() => {
    fetchAnalytics();
  }, [urlId]);

  if (!urlId) return null;

  // Custom SVG Line Chart Generator
  const renderLineChart = (trends: { date: string; clicks: number }[]) => {
    if (!trends || trends.length === 0) {
      return (
        <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
          No trend data available yet
        </div>
      );
    }

    const width = 500;
    const height = 150;
    const paddingX = 40;
    const paddingY = 20;

    const maxClicks = Math.max(...trends.map(t => t.clicks), 5);
    const totalPoints = trends.length;

    // Generate path points
    const points = trends.map((item, index) => {
      const x = paddingX + (index / (totalPoints - 1 || 1)) * (width - 2 * paddingX);
      const y = height - paddingY - (item.clicks / maxClicks) * (height - 2 * paddingY);
      return { x, y, clicks: item.clicks, date: item.date };
    });

    const pathData = points.reduce((acc, p, i) => {
      return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
    }, '');

    // Area path closed to bottom for gradient fill
    const areaData = points.length > 0
      ? `${pathData} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`
      : '';

    return (
      <div className="chart-container">
        <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart">
          <defs>
            <linearGradient id="chart-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--primary)" />
            </linearGradient>
            <linearGradient id="area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Grid Lines */}
          <line x1={paddingX} y1={paddingY} x2={width - paddingX} y2={paddingY} className="chart-grid-line" />
          <line x1={paddingX} y1={height / 2} x2={width - paddingX} y2={height / 2} className="chart-grid-line" />
          <line x1={paddingX} y1={height - paddingY} x2={width - paddingX} y2={height - paddingY} className="chart-grid-line" />

          {/* Y-Axis Label Max & Min */}
          <text x={paddingX - 10} y={paddingY + 4} textAnchor="end" className="chart-text">{maxClicks}</text>
          <text x={paddingX - 10} y={height / 2 + 4} textAnchor="end" className="chart-text">{Math.round(maxClicks / 2)}</text>
          <text x={paddingX - 10} y={height - paddingY + 4} textAnchor="end" className="chart-text">0</text>

          {/* Area Fill */}
          {areaData && <path d={areaData} className="chart-area" />}

          {/* Line */}
          {pathData && <path d={pathData} className="chart-line" />}

          {/* Data Dots & Tooltips */}
          {points.map((p, idx) => (
            <g key={idx}>
              <circle cx={p.x} cy={p.y} r="4" className="chart-dot" />
              <title>{`${p.date}: ${p.clicks} clicks`}</title>
            </g>
          ))}

          {/* X-Axis Labels (First & Last Date) */}
          {trends.length > 0 && (
            <>
              <text x={paddingX} y={height - 4} className="chart-text">{trends[0].date.split('-').slice(1).join('/')}</text>
              <text x={width - paddingX} y={height - 4} textAnchor="end" className="chart-text">{trends[trends.length - 1].date.split('-').slice(1).join('/')}</text>
            </>
          )}
        </svg>
      </div>
    );
  };

  return (
    <>
      <div className="qr-overlay" onClick={onClose}></div>
      <div className="analytics-panel glass-panel">
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
            <RefreshCw className="animate-spin" size={32} style={{ color: 'var(--primary)', animation: 'spin 1.5s linear infinite' }} />
            <p style={{ color: 'var(--text-secondary)' }}>Loading analytics...</p>
          </div>
        ) : !data ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <p>Failed to load analytics details</p>
          </div>
        ) : (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="analytics-header">
              <div>
                <h2 style={{ fontSize: '1.4rem', color: 'var(--text-primary)' }}>
                  {isPublic ? `Public Stats (/${data.url.short_code})` : 'Link Performance'}
                </h2>
                <a
                  href={data.url.original_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    marginTop: '4px',
                    maxWidth: '450px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Destination: {data.url.original_url}
                </a>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {!isPublic && (
                  <button
                    className="btn btn-danger btn-small"
                    onClick={handleResetAnalytics}
                    style={{ padding: '6px 10px', fontSize: '0.75rem' }}
                  >
                    Reset Stats
                  </button>
                )}
                <button
                  className="btn btn-secondary btn-icon"
                  onClick={onClose}
                  style={{ padding: '6px', borderRadius: '50%' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>


            {/* Top Stats Cards */}
            <div className="stats-strip" style={{ gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="stat-card glass-panel" style={{ background: 'rgba(255,255,255,0.02)' }}>
                <div className="stat-icon">
                  <BarChart3 size={20} />
                </div>
                <div className="stat-info">
                  <h4>Total Clicks</h4>
                  <p>{data.analytics.totalClicks}</p>
                </div>
              </div>

              <div className="stat-card glass-panel" style={{ background: 'rgba(255,255,255,0.02)' }}>
                <div className="stat-icon" style={{ background: 'rgba(6, 182, 212, 0.1)', color: 'var(--accent)', borderColor: 'rgba(6, 182, 212, 0.2)' }}>
                  <Clock size={20} />
                </div>
                <div className="stat-info">
                  <h4>Last Visited</h4>
                  <p style={{ fontSize: '0.9rem', fontWeight: 600, marginTop: '8px' }}>
                    {data.analytics.lastVisited
                      ? new Date(data.analytics.lastVisited).toLocaleDateString() + ' ' + new Date(data.analytics.lastVisited).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : 'Never'}
                  </p>
                </div>
              </div>
            </div>

            {/* Click Trend Chart */}
            <div className="glass-panel" style={{ padding: '16px', background: 'var(--bg-tertiary)' }}>
              <div className="analytics-section-title">
                <BarChart3 size={16} style={{ color: 'var(--accent)' }} /> Click Trend (Last 30 Days)
              </div>
              {renderLineChart(data.analytics.trends)}
            </div>

            {/* User Agents Breakdown (OS & Browser Side-by-Side) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              {/* Browsers */}
              <div className="glass-panel" style={{ padding: '16px', background: 'var(--bg-tertiary)' }}>
                <div className="analytics-section-title">
                  <Globe size={16} style={{ color: 'var(--primary)' }} /> Top Browsers
                </div>
                <div className="distribution-list">
                  {data.analytics.browsers.length === 0 ? (
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No data yet</span>
                  ) : (
                    data.analytics.browsers.map((item, idx) => {
                      const pct = data.analytics.totalClicks > 0 ? (item.count / data.analytics.totalClicks) * 100 : 0;
                      return (
                        <div className="dist-item" key={idx}>
                          <div className="dist-info">
                            <span>{item.name}</span>
                            <span style={{ fontWeight: 600 }}>{item.count} ({Math.round(pct)}%)</span>
                          </div>
                          <div className="dist-bar-track">
                            <div className="dist-bar-fill" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* OS */}
              <div className="glass-panel" style={{ padding: '16px', background: 'var(--bg-tertiary)' }}>
                <div className="analytics-section-title">
                  <Laptop size={16} style={{ color: 'var(--secondary)' }} /> Operating Systems
                </div>
                <div className="distribution-list">
                  {data.analytics.os.length === 0 ? (
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No data yet</span>
                  ) : (
                    data.analytics.os.map((item, idx) => {
                      const pct = data.analytics.totalClicks > 0 ? (item.count / data.analytics.totalClicks) * 100 : 0;
                      return (
                        <div className="dist-item" key={idx}>
                          <div className="dist-info">
                            <span>{item.name}</span>
                            <span style={{ fontWeight: 600 }}>{item.count} ({Math.round(pct)}%)</span>
                          </div>
                          <div className="dist-bar-track">
                            <div className="dist-bar-fill" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Countries Breakdown */}
            <div className="glass-panel" style={{ padding: '16px', background: 'var(--bg-tertiary)' }}>
              <div className="analytics-section-title">
                <Globe size={16} style={{ color: 'var(--accent)' }} /> Visitors Countries
              </div>
              <div className="distribution-list">
                {data.analytics.countries.length === 0 ? (
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No data yet</span>
                ) : (
                  data.analytics.countries.map((item, idx) => {
                    const pct = data.analytics.totalClicks > 0 ? (item.count / data.analytics.totalClicks) * 100 : 0;
                    return (
                      <div className="dist-item" key={idx}>
                        <div className="dist-info">
                          <span>{item.name}</span>
                          <span style={{ fontWeight: 600 }}>{item.count} ({Math.round(pct)}%)</span>
                        </div>
                        <div className="dist-bar-track">
                          <div className="dist-bar-fill" style={{ width: `${pct}%`, background: 'linear-gradient(90deg, var(--accent) 0%, var(--primary) 100%)' }}></div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Recent Click Logs */}
            <div className="glass-panel" style={{ padding: '16px', background: 'var(--bg-tertiary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div className="analytics-section-title" style={{ marginBottom: 0 }}>
                  <Clock size={16} style={{ color: 'var(--primary)' }} /> Recent Visits
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    className="btn btn-secondary btn-small"
                    style={{ padding: '4px 10px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    onClick={handleExportCsv}
                    title="Export as CSV"
                  >
                    <Download size={12} /> CSV
                  </button>
                  <button
                    className="btn btn-secondary btn-small"
                    style={{ padding: '4px 10px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    onClick={handleExportJson}
                    title="Export as JSON"
                  >
                    <Download size={12} /> JSON
                  </button>
                </div>
              </div>

              {data.analytics.recentClicks.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No visit logs recorded yet.
                </div>
              ) : (
                <div className="table-container" style={{ maxHeight: '250px', overflowY: 'auto' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>IP Address</th>
                        <th>Device</th>
                        <th>Location</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.analytics.recentClicks.map((click, idx) => (
                        <tr key={idx}>
                          <td>
                            {new Date(click.visited_at).toLocaleDateString()} {new Date(click.visited_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{click.ip_address}</td>
                          <td>
                            {click.os} ({click.browser})
                          </td>
                          <td>
                            <span className="badge badge-secondary" style={{ textTransform: 'none', fontSize: '0.75rem' }}>
                              {click.country}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
