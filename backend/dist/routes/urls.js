"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const qrcode_1 = __importDefault(require("qrcode"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const os_1 = __importDefault(require("os"));
const db_1 = require("../config/db");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
// Helper to validate a URL format
function isValidUrl(urlStr) {
    try {
        const parsed = new URL(urlStr);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    catch (_) {
        return false;
    }
}
// Helper to generate a random 6-character short code
function generateShortCode(length = 6) {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}
// GET /server-config (Protected - Retrieve local IPs for local network testing)
router.get('/server-config', auth_1.authMiddleware, async (req, res) => {
    try {
        const interfaces = os_1.default.networkInterfaces();
        const localIps = [];
        for (const name of Object.keys(interfaces)) {
            const iface = interfaces[name];
            if (!iface)
                continue;
            for (const entry of iface) {
                if (entry.family === 'IPv4' && !entry.internal) {
                    localIps.push(entry.address);
                }
            }
        }
        res.json({
            localIps,
            port: process.env.PORT || 5000,
            baseUrl: BASE_URL
        });
    }
    catch (err) {
        console.error('Server config error:', err);
        res.status(500).json({ error: 'Server error retrieving config' });
    }
});
// GET /public/:code/stats (Public - URL Analytics)
router.get('/public/:code/stats', async (req, res) => {
    const { code } = req.params;
    try {
        // Look up URL in DB (no ownership check, public data)
        const urlCheck = await db_1.pool.query('SELECT id, original_url, short_code, custom_alias, clicks_count, created_at, expires_at, is_active FROM urls WHERE short_code = $1', [code]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'URL not found' });
            return;
        }
        const urlData = urlCheck.rows[0];
        const fullShortUrl = `${BASE_URL}/${urlData.short_code}`;
        // Get last visited timestamp
        const lastVisitRes = await db_1.pool.query('SELECT visited_at FROM clicks WHERE url_id = $1 ORDER BY visited_at DESC LIMIT 1', [urlData.id]);
        const lastVisited = lastVisitRes.rows[0]?.visited_at || null;
        // Get daily click trends (last 30 days)
        const trendsRes = await db_1.pool.query(`SELECT TO_CHAR(visited_at, 'YYYY-MM-DD') as click_date, COUNT(*) as count
       FROM clicks
       WHERE url_id = $1 AND visited_at >= NOW() - INTERVAL '30 days'
       GROUP BY click_date
       ORDER BY click_date ASC`, [urlData.id]);
        // Get device browser distribution
        const browserRes = await db_1.pool.query(`SELECT COALESCE(browser, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [urlData.id]);
        // Get device OS distribution
        const osRes = await db_1.pool.query(`SELECT COALESCE(os, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [urlData.id]);
        // Get country distribution
        const countryRes = await db_1.pool.query(`SELECT COALESCE(country, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [urlData.id]);
        // Get last 20 clicks (detailed history, omitting IP for public privacy)
        const clicksHistory = await db_1.pool.query(`SELECT visited_at, browser, os, country
       FROM clicks
       WHERE url_id = $1
       ORDER BY visited_at DESC
       LIMIT 20`, [urlData.id]);
        res.json({
            url: {
                ...urlData,
                shortUrl: fullShortUrl
            },
            analytics: {
                totalClicks: parseInt(urlData.clicks_count) || 0,
                lastVisited,
                trends: trendsRes.rows.map(r => ({ date: r.click_date, clicks: parseInt(r.count) })),
                browsers: browserRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                os: osRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                countries: countryRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                recentClicks: clicksHistory.rows.map(r => ({ ...r, ip_address: 'Hidden' }))
            }
        });
    }
    catch (err) {
        console.error('Retrieve public URL analytics error:', err);
        res.status(500).json({ error: 'Server error retrieving public analytics' });
    }
});
// POST /shorten (Protected)
router.post('/shorten', auth_1.authMiddleware, async (req, res) => {
    const { originalUrl, customAlias, expiresAt, password } = req.body;
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
    }
    if (!originalUrl) {
        res.status(400).json({ error: 'Original URL is required' });
        return;
    }
    if (!isValidUrl(originalUrl)) {
        res.status(400).json({ error: 'Invalid URL. Must include http:// or https://' });
        return;
    }
    let shortCode = '';
    if (customAlias) {
        // Validate custom alias format
        const aliasRegex = /^[a-zA-Z0-9_-]{3,20}$/;
        if (!aliasRegex.test(customAlias)) {
            res.status(400).json({
                error: 'Custom alias must be 3-20 alphanumeric characters, underscores, or hyphens'
            });
            return;
        }
        try {
            // Check if custom alias is already taken (either as a short code or custom alias)
            const aliasCheck = await db_1.pool.query('SELECT id FROM urls WHERE short_code = $1 OR custom_alias = $2', [customAlias, customAlias]);
            if (aliasCheck.rowCount && aliasCheck.rowCount > 0) {
                res.status(400).json({ error: 'Custom alias is already taken' });
                return;
            }
            shortCode = customAlias;
        }
        catch (err) {
            console.error('Alias check error:', err);
            res.status(500).json({ error: 'Server error checking alias' });
            return;
        }
    }
    else {
        // Generate a unique short code
        let unique = false;
        let retries = 0;
        while (!unique && retries < 5) {
            shortCode = generateShortCode();
            const codeCheck = await db_1.pool.query('SELECT id FROM urls WHERE short_code = $1', [shortCode]);
            if (codeCheck.rowCount === 0) {
                unique = true;
            }
            retries++;
        }
        if (!unique) {
            res.status(500).json({ error: 'Could not generate unique short code. Please try again.' });
            return;
        }
    }
    let expiryDate = null;
    if (expiresAt) {
        expiryDate = new Date(expiresAt);
        if (isNaN(expiryDate.getTime())) {
            res.status(400).json({ error: 'Invalid expiry date format' });
            return;
        }
        if (expiryDate.getTime() <= Date.now()) {
            res.status(400).json({ error: 'Expiry date must be in the future' });
            return;
        }
    }
    try {
        let passwordHash = null;
        if (password) {
            const salt = await bcryptjs_1.default.genSalt(10);
            passwordHash = await bcryptjs_1.default.hash(password, salt);
        }
        const insertRes = await db_1.pool.query(`INSERT INTO urls (user_id, original_url, short_code, custom_alias, expires_at, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, original_url, short_code, custom_alias, created_at, expires_at, clicks_count, is_active, (password_hash IS NOT NULL) AS is_protected`, [userId, originalUrl, shortCode, customAlias || null, expiryDate, passwordHash]);
        const newUrl = insertRes.rows[0];
        const fullShortUrl = `${BASE_URL}/${newUrl.short_code}`;
        // Generate base64 QR Code
        const qrCodeDataUrl = await qrcode_1.default.toDataURL(fullShortUrl, { margin: 1, width: 250 });
        res.status(201).json({
            ...newUrl,
            shortUrl: fullShortUrl,
            qrCode: qrCodeDataUrl
        });
    }
    catch (err) {
        console.error('Shorten URL error:', err);
        res.status(500).json({ error: 'Server error saving URL' });
    }
});
// POST /bulk (Protected)
router.post('/bulk', auth_1.authMiddleware, async (req, res) => {
    const { urls } = req.body; // Array of { originalUrl, customAlias }
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
    }
    if (!urls || !Array.isArray(urls)) {
        res.status(400).json({ error: 'Payload must contain a "urls" array' });
        return;
    }
    const results = {
        success: [],
        failed: []
    };
    for (const item of urls) {
        const { originalUrl, customAlias } = item;
        if (!originalUrl || !isValidUrl(originalUrl)) {
            results.failed.push({
                originalUrl: originalUrl || 'Empty',
                error: 'Invalid URL format'
            });
            continue;
        }
        let code = '';
        if (customAlias) {
            const aliasRegex = /^[a-zA-Z0-9_-]{3,20}$/;
            if (!aliasRegex.test(customAlias)) {
                results.failed.push({
                    originalUrl,
                    error: 'Alias must be 3-20 alphanumeric characters'
                });
                continue;
            }
            // Check duplicate
            const aliasCheck = await db_1.pool.query('SELECT id FROM urls WHERE short_code = $1 OR custom_alias = $2', [customAlias, customAlias]);
            if (aliasCheck.rowCount && aliasCheck.rowCount > 0) {
                results.failed.push({
                    originalUrl,
                    error: `Alias "${customAlias}" is already taken`
                });
                continue;
            }
            code = customAlias;
        }
        else {
            let unique = false;
            let retries = 0;
            while (!unique && retries < 5) {
                code = generateShortCode();
                const codeCheck = await db_1.pool.query('SELECT id FROM urls WHERE short_code = $1', [code]);
                if (codeCheck.rowCount === 0)
                    unique = true;
                retries++;
            }
            if (!unique) {
                results.failed.push({
                    originalUrl,
                    error: 'Failed to generate unique short code'
                });
                continue;
            }
        }
        try {
            const insertRes = await db_1.pool.query(`INSERT INTO urls (user_id, original_url, short_code, custom_alias)
         VALUES ($1, $2, $3, $4)
         RETURNING id, original_url, short_code, custom_alias, created_at, clicks_count, is_active, FALSE AS is_protected`, [userId, originalUrl, code, customAlias || null]);
            const newUrl = insertRes.rows[0];
            const fullShortUrl = `${BASE_URL}/${newUrl.short_code}`;
            const qrCode = await qrcode_1.default.toDataURL(fullShortUrl, { margin: 1, width: 200 });
            results.success.push({
                ...newUrl,
                shortUrl: fullShortUrl,
                qrCode
            });
        }
        catch (err) {
            results.failed.push({
                originalUrl,
                error: 'Database error saving URL'
            });
        }
    }
    res.json(results);
});
// GET / (Protected - List User's URLs)
router.get('/', auth_1.authMiddleware, async (req, res) => {
    const userId = req.user?.id;
    try {
        const listRes = await db_1.pool.query(`SELECT id, original_url, short_code, custom_alias, created_at, expires_at, clicks_count, is_active, (password_hash IS NOT NULL) AS is_protected
       FROM urls
       WHERE user_id = $1
       ORDER BY created_at DESC`, [userId]);
        const formatted = listRes.rows.map(row => ({
            ...row,
            shortUrl: `${BASE_URL}/${row.short_code}`
        }));
        res.json(formatted);
    }
    catch (err) {
        console.error('List URLs error:', err);
        res.status(500).json({ error: 'Server error retrieving URLs' });
    }
});
// PATCH /:id (Protected - Edit destination URL)
router.patch('/:id', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const { originalUrl } = req.body;
    const userId = req.user?.id;
    if (!originalUrl) {
        res.status(400).json({ error: 'Original URL is required' });
        return;
    }
    if (!isValidUrl(originalUrl)) {
        res.status(400).json({ error: 'Invalid URL. Must include http:// or https://' });
        return;
    }
    try {
        const updateRes = await db_1.pool.query(`UPDATE urls
       SET original_url = $1
       WHERE id = $2 AND user_id = $3
       RETURNING id, original_url, short_code, custom_alias, created_at, expires_at, clicks_count, is_active, (password_hash IS NOT NULL) AS is_protected`, [originalUrl, id, userId]);
        if (updateRes.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        const updatedUrl = updateRes.rows[0];
        res.json({
            ...updatedUrl,
            shortUrl: `${BASE_URL}/${updatedUrl.short_code}`
        });
    }
    catch (err) {
        console.error('Update URL error:', err);
        res.status(500).json({ error: 'Server error updating URL' });
    }
});
// DELETE /:id (Protected - Delete URL)
router.delete('/:id', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.id;
    try {
        const deleteRes = await db_1.pool.query('DELETE FROM urls WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
        if (deleteRes.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        res.json({ message: 'URL deleted successfully', id });
    }
    catch (err) {
        console.error('Delete URL error:', err);
        res.status(500).json({ error: 'Server error deleting URL' });
    }
});
// GET /:id/analytics (Protected - URL Analytics)
router.get('/:id/analytics', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.id;
    try {
        // Verify ownership and get base link data
        const urlCheck = await db_1.pool.query('SELECT id, original_url, short_code, custom_alias, clicks_count, created_at, expires_at, is_active FROM urls WHERE id = $1 AND user_id = $2', [id, userId]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        const urlData = urlCheck.rows[0];
        const fullShortUrl = `${BASE_URL}/${urlData.short_code}`;
        // Get last visited timestamp
        const lastVisitRes = await db_1.pool.query('SELECT visited_at FROM clicks WHERE url_id = $1 ORDER BY visited_at DESC LIMIT 1', [id]);
        const lastVisited = lastVisitRes.rows[0]?.visited_at || null;
        // Get daily click trends (last 30 days)
        const trendsRes = await db_1.pool.query(`SELECT TO_CHAR(visited_at, 'YYYY-MM-DD') as click_date, COUNT(*) as count
       FROM clicks
       WHERE url_id = $1 AND visited_at >= NOW() - INTERVAL '30 days'
       GROUP BY click_date
       ORDER BY click_date ASC`, [id]);
        // Get device browser distribution
        const browserRes = await db_1.pool.query(`SELECT COALESCE(browser, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [id]);
        // Get device OS distribution
        const osRes = await db_1.pool.query(`SELECT COALESCE(os, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [id]);
        // Get country distribution
        const countryRes = await db_1.pool.query(`SELECT COALESCE(country, 'Unknown') as name, COUNT(*) as value
       FROM clicks
       WHERE url_id = $1
       GROUP BY name
       ORDER BY value DESC`, [id]);
        // Get last 20 clicks (detailed history)
        const clicksHistory = await db_1.pool.query(`SELECT visited_at, ip_address, browser, os, country
       FROM clicks
       WHERE url_id = $1
       ORDER BY visited_at DESC
       LIMIT 20`, [id]);
        res.json({
            url: {
                ...urlData,
                shortUrl: fullShortUrl
            },
            analytics: {
                totalClicks: parseInt(urlData.clicks_count) || 0,
                lastVisited,
                trends: trendsRes.rows.map(r => ({ date: r.click_date, clicks: parseInt(r.count) })),
                browsers: browserRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                os: osRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                countries: countryRes.rows.map(r => ({ name: r.name, count: parseInt(r.value) })),
                recentClicks: clicksHistory.rows
            }
        });
    }
    catch (err) {
        console.error('Retrieve URL analytics error:', err);
        res.status(500).json({ error: 'Server error retrieving analytics' });
    }
});
// PATCH /:id/toggle-active (Protected - Pause/Resume URL)
router.patch('/:id/toggle-active', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.id;
    try {
        const toggleRes = await db_1.pool.query(`UPDATE urls
       SET is_active = NOT is_active
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_active, short_code`, [id, userId]);
        if (toggleRes.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        res.json(toggleRes.rows[0]);
    }
    catch (err) {
        console.error('Toggle URL active status error:', err);
        res.status(500).json({ error: 'Server error toggling active status' });
    }
});
// POST /:id/reset-analytics (Protected - Reset analytics data)
router.post('/:id/reset-analytics', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.id;
    try {
        // Verify ownership
        const urlCheck = await db_1.pool.query('SELECT id FROM urls WHERE id = $1 AND user_id = $2', [id, userId]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        // Begin transaction
        await db_1.pool.query('BEGIN');
        // Delete clicks logs
        await db_1.pool.query('DELETE FROM clicks WHERE url_id = $1', [id]);
        // Reset counter to 0
        await db_1.pool.query('UPDATE urls SET clicks_count = 0 WHERE id = $1', [id]);
        await db_1.pool.query('COMMIT');
        res.json({ message: 'Analytics reset successfully', id });
    }
    catch (err) {
        await db_1.pool.query('ROLLBACK');
        console.error('Reset URL analytics error:', err);
        res.status(500).json({ error: 'Server error resetting analytics' });
    }
});
// POST /:id/simulate-clicks (Protected - Seed mock clicks)
router.post('/:id/simulate-clicks', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.id;
    try {
        // Verify ownership
        const urlCheck = await db_1.pool.query('SELECT id FROM urls WHERE id = $1 AND user_id = $2', [id, userId]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        const browsers = ['Chrome', 'Firefox', 'Safari', 'Edge', 'Opera'];
        const OSes = ['Windows', 'macOS', 'iOS', 'Android', 'Linux'];
        const countries = ['United States', 'Germany', 'India', 'Canada', 'United Kingdom', 'Australia', 'Japan'];
        const ips = ['192.168.1.10', '82.165.2.14', '106.51.242.12', '198.51.100.42', '203.0.113.195'];
        // Begin transaction
        await db_1.pool.query('BEGIN');
        for (let i = 0; i < 20; i++) {
            const date = new Date();
            // spread over past 15 days
            date.setDate(date.getDate() - Math.floor(Math.random() * 15));
            const browser = browsers[Math.floor(Math.random() * browsers.length)];
            const os = OSes[Math.floor(Math.random() * OSes.length)];
            const country = countries[Math.floor(Math.random() * countries.length)];
            const ip = ips[Math.floor(Math.random() * ips.length)];
            await db_1.pool.query('INSERT INTO clicks (url_id, visited_at, ip_address, browser, os, country) VALUES ($1, $2, $3, $4, $5, $6)', [id, date, ip, browser, os, country]);
        }
        // Update count in urls table
        await db_1.pool.query('UPDATE urls SET clicks_count = clicks_count + 20 WHERE id = $1', [id]);
        await db_1.pool.query('COMMIT');
        res.json({ message: '20 simulated clicks generated successfully!' });
    }
    catch (err) {
        await db_1.pool.query('ROLLBACK');
        console.error('Simulate clicks error:', err);
        res.status(500).json({ error: 'Server error generating simulated clicks' });
    }
});
// GET /:id/qr (Protected - Generate high-quality QR Code)
router.get('/:id/qr', auth_1.authMiddleware, async (req, res) => {
    const { id } = req.params;
    const { host } = req.query;
    const userId = req.user?.id;
    try {
        const urlCheck = await db_1.pool.query('SELECT short_code FROM urls WHERE id = $1 AND user_id = $2', [id, userId]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'URL not found or unauthorized' });
            return;
        }
        const shortCode = urlCheck.rows[0].short_code;
        // Support custom host override
        const baseUrl = (typeof host === 'string' && host.trim()) ? host.trim() : BASE_URL;
        const fullShortUrl = `${baseUrl}/${shortCode}`;
        const qrCodeDataUrl = await qrcode_1.default.toDataURL(fullShortUrl, {
            margin: 3,
            width: 400,
            errorCorrectionLevel: 'H',
            color: { dark: '#000000', light: '#ffffff' }
        });
        res.json({ qrCode: qrCodeDataUrl, shortUrl: fullShortUrl, shortCode });
    }
    catch (err) {
        console.error('QR Code generation error:', err);
        res.status(500).json({ error: 'Server error generating QR code' });
    }
});
// POST /:code/verify-password (Public - Verify password for a protected link)
router.post('/:code/verify-password', async (req, res) => {
    const { code } = req.params;
    const { password } = req.body;
    if (!password) {
        res.status(400).json({ error: 'Password is required' });
        return;
    }
    try {
        const urlCheck = await db_1.pool.query('SELECT original_url, password_hash, expires_at, is_active FROM urls WHERE short_code = $1', [code]);
        if (urlCheck.rowCount === 0) {
            res.status(404).json({ error: 'Short link not found' });
            return;
        }
        const urlData = urlCheck.rows[0];
        if (!urlData.is_active) {
            res.status(400).json({ error: 'This link is paused' });
            return;
        }
        if (urlData.expires_at) {
            const expires = new Date(urlData.expires_at);
            if (expires.getTime() <= Date.now()) {
                res.status(400).json({ error: 'This link has expired' });
                return;
            }
        }
        if (!urlData.password_hash) {
            // Not password protected, return original url immediately
            res.json({ originalUrl: urlData.original_url });
            return;
        }
        const isMatch = await bcryptjs_1.default.compare(password, urlData.password_hash);
        if (!isMatch) {
            res.status(401).json({ error: 'Incorrect password' });
            return;
        }
        res.json({ originalUrl: urlData.original_url });
    }
    catch (err) {
        console.error('Password verification error:', err);
        res.status(500).json({ error: 'Server error verifying password' });
    }
});
exports.default = router;
