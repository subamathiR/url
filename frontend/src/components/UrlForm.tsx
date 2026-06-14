import { useState, useRef } from 'react';
import { Link, Settings, Calendar, Upload, Lock } from 'lucide-react';


import { apiRequest } from '../utils/api';

interface UrlFormProps {
  onUrlCreated: () => void;
  showToast: (message: string, type: 'success' | 'error') => void;
}

export default function UrlForm({ onUrlCreated, showToast }: UrlFormProps) {
  const [originalUrl, setOriginalUrl] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  
  // States
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // CSV Upload States
  const [csvPreview, setCsvPreview] = useState<{ originalUrl: string; customAlias?: string }[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalUrl) {
      showToast('Please enter a destination URL', 'error');
      return;
    }

    setLoading(true);

    try {
      await apiRequest('/urls/shorten', {
        method: 'POST',
        body: JSON.stringify({
          originalUrl,
          customAlias: customAlias.trim() || undefined,
          expiresAt: expiresAt || undefined,
          password: password || undefined
        })
      });

      showToast('URL shortened successfully!', 'success');
      setOriginalUrl('');
      setCustomAlias('');
      setExpiresAt('');
      setPassword('');
      onUrlCreated();
    } catch (err: any) {
      showToast(err.message || 'Failed to shorten URL', 'error');
    } finally {
      setLoading(false);
    }
  };

  // CSV Drag and Drop Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      parseCsvFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      parseCsvFile(e.target.files[0]);
    }
  };

  const parseCsvFile = (file: File) => {
    if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
      showToast("Please upload a valid CSV file", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/);
      const parsed: { originalUrl: string; customAlias?: string }[] = [];

      // Check if first line contains headers
      const hasHeader = lines[0].toLowerCase().includes("url") || lines[0].toLowerCase().includes("alias");
      const startIdx = hasHeader ? 1 : 0;

      for (let i = startIdx; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Support standard comma separated columns
        const cols = line.split(",");
        const urlPart = cols[0]?.trim();
        const aliasPart = cols[1]?.trim();

        if (urlPart) {
          parsed.push({
            originalUrl: urlPart,
            customAlias: aliasPart || undefined
          });
        }
      }

      setCsvPreview(parsed);
      showToast(`Parsed ${parsed.length} rows from CSV`, 'success');
    };
    reader.readAsText(file);
  };

  const handleBulkSubmit = async () => {
    if (csvPreview.length === 0) {
      showToast('No URLs loaded to upload', 'error');
      return;
    }

    setLoading(true);
    try {
      const result = await apiRequest('/urls/bulk', {
        method: 'POST',
        body: JSON.stringify({ urls: csvPreview })
      });

      const successCount = result.success.length;
      const failCount = result.failed.length;

      if (successCount > 0) {
        showToast(`Successfully shortened ${successCount} URLs!`, 'success');
      }
      if (failCount > 0) {
        showToast(`Failed to shorten ${failCount} URLs. Check logs.`, 'error');
        console.error('Bulk upload failures:', result.failed);
      }

      setCsvPreview([]);
      onUrlCreated();
      setIsBulkMode(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to complete bulk import', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', height: 'fit-content' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h3 style={{ fontFamily: 'var(--font-heading)' }}>
          {isBulkMode ? 'Bulk URL Shortener' : 'Shorten a Link'}
        </h3>
        <button 
          className="btn btn-secondary btn-small"
          onClick={() => {
            setIsBulkMode(!isBulkMode);
            setCsvPreview([]);
          }}
        >
          {isBulkMode ? 'Single Mode' : 'Bulk CSV Mode'}
        </button>
      </div>

      {!isBulkMode ? (
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="original-url">Destination URL</label>
            <div style={{ position: 'relative' }}>
              <Link 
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
                id="original-url"
                type="text"
                className="form-input"
                style={{ paddingLeft: '44px' }}
                placeholder="https://example.com/very/long/path/to/resource"
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
              />
            </div>
          </div>

          {/* Advanced toggle */}
          <button
            type="button"
            className="btn btn-secondary btn-small"
            style={{ 
              width: '100%', 
              marginBottom: '20px', 
              justifyContent: 'space-between',
              padding: '10px 14px'
            }}
            onClick={() => setShowAdvanced(!showAdvanced)}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Settings size={16} /> Advanced Options
            </span>
            <span>{showAdvanced ? '▲' : '▼'}</span>
          </button>

          {showAdvanced && (
            <div className="animate-fade-in" style={{ 
              borderLeft: '2px solid var(--primary)', 
              paddingLeft: '16px', 
              marginBottom: '20px' 
            }}>
              <div className="form-group">
                <label className="form-label" htmlFor="custom-alias">Custom Alias (Optional)</label>
                <input
                  id="custom-alias"
                  type="text"
                  className="form-input"
                  placeholder="my-cool-link"
                  value={customAlias}
                  onChange={(e) => setCustomAlias(e.target.value)}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Alphanumeric, dashes, or underscores (3-20 chars).
                </span>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="expiry-date">Link Expiry Date (Optional)</label>
                <div style={{ position: 'relative' }}>
                  <Calendar 
                    size={16} 
                    style={{ 
                      position: 'absolute', 
                      left: '14px', 
                      top: '50%', 
                      transform: 'translateY(-50%)', 
                      color: 'var(--text-muted)' 
                    }} 
                  />
                  <input
                    id="expiry-date"
                    type="datetime-local"
                    className="form-input"
                    style={{ paddingLeft: '40px' }}
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="link-password">Password Protection (Optional)</label>
                <div style={{ position: 'relative' }}>
                  <Lock 
                    size={16} 
                    style={{ 
                      position: 'absolute', 
                      left: '14px', 
                      top: '50%', 
                      transform: 'translateY(-50%)', 
                      color: 'var(--text-muted)' 
                    }} 
                  />
                  <input
                    id="link-password"
                    type="password"
                    className="form-input"
                    style={{ paddingLeft: '40px' }}
                    placeholder="Enter password to restrict access"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? 'Shortening...' : 'Shorten Link'}
          </button>
        </form>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            className={`csv-upload-zone ${dragActive ? 'active' : ''}`}
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={32} style={{ color: 'var(--accent)' }} />
            <p style={{ fontWeight: 500, fontSize: '0.95rem' }}>
              Drag & Drop your CSV file here
            </p>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Or click to browse from device
            </p>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', border: '1px solid var(--border-glass)', padding: '2px 8px', borderRadius: '4px' }}>
              CSV template: destinationUrl, customAlias
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>

          {csvPreview.length > 0 && (
            <div className="animate-fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Preview ({csvPreview.length} links)
                </span>
                <button 
                  className="btn btn-secondary btn-small" 
                  style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                  onClick={() => setCsvPreview([])}
                >
                  Clear
                </button>
              </div>

              <div className="bulk-preview">
                {csvPreview.map((item, index) => (
                  <div className="bulk-preview-item" key={index}>
                    <span title={item.originalUrl}>{item.originalUrl}</span>
                    {item.customAlias && (
                      <span className="alias" title="Custom Alias">
                        /{item.customAlias}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <button
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '16px' }}
                onClick={handleBulkSubmit}
                disabled={loading}
              >
                {loading ? 'Uploading...' : `Shorten ${csvPreview.length} Links`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
