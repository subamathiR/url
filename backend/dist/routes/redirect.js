"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../config/db");
const router = (0, express_1.Router)();
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
// Helper to parse User Agent
function parseUserAgent(uaString) {
    if (!uaString)
        return { browser: 'Unknown', os: 'Unknown' };
    let browser = 'Other';
    let os = 'Other';
    const ua = uaString.toLowerCase();
    // Detect OS
    if (ua.includes('windows'))
        os = 'Windows';
    else if (ua.includes('macintosh') || ua.includes('mac os'))
        os = 'macOS';
    else if (ua.includes('linux'))
        os = 'Linux';
    else if (ua.includes('android'))
        os = 'Android';
    else if (ua.includes('iphone') || ua.includes('ipad'))
        os = 'iOS';
    // Detect Browser
    if (ua.includes('firefox'))
        browser = 'Firefox';
    else if (ua.includes('chrome') && !ua.includes('chromium') && !ua.includes('edg'))
        browser = 'Chrome';
    else if (ua.includes('safari') && !ua.includes('chrome'))
        browser = 'Safari';
    else if (ua.includes('edg'))
        browser = 'Edge';
    else if (ua.includes('opr') || ua.includes('opera'))
        browser = 'Opera';
    return { browser, os };
}
// Redirect short code endpoint
router.get('/:code', async (req, res) => {
    const { code } = req.params;
    try {
        // 1. Look up URL in DB
        const urlQuery = await db_1.pool.query('SELECT id, original_url, expires_at, is_active, password_hash FROM urls WHERE short_code = $1', [code]);
        if (urlQuery.rowCount === 0) {
            // Short code not found, redirect to frontend with error query param
            res.redirect(`${FRONTEND_URL}/?error=not_found`);
            return;
        }
        const urlData = urlQuery.rows[0];
        // Check if URL is paused (inactive)
        if (!urlData.is_active) {
            res.redirect(`${FRONTEND_URL}/?error=paused`);
            return;
        }
        // 2. Check if URL has expired
        if (urlData.expires_at) {
            const expires = new Date(urlData.expires_at);
            if (expires.getTime() <= Date.now()) {
                res.redirect(`${FRONTEND_URL}/?error=expired`);
                return;
            }
        }
        // 3. Check if password protected
        if (urlData.password_hash) {
            res.redirect(`${FRONTEND_URL}/?unlock=${code}`);
            return;
        }
        // 3. Collect Analytics
        const ipRaw = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
        const ipAddress = Array.isArray(ipRaw) ? ipRaw[0] : ipRaw.split(',')[0].trim();
        // Parse OS & Browser
        const userAgent = req.headers['user-agent'];
        const { browser, os } = parseUserAgent(userAgent);
        // Determine Country (mocking for local dev, otherwise general label)
        let country = 'International';
        if (ipAddress === '::1' || ipAddress === '127.0.0.1' || ipAddress.startsWith('192.168.') || ipAddress.startsWith('10.')) {
            country = 'Local Dev';
        }
        else {
            // Mock some countries based on hash value of IP for simulated analytics visual appeal
            const countriesList = ['United States', 'United Kingdom', 'Germany', 'India', 'Canada', 'Australia', 'Japan'];
            const sum = ipAddress.split('.').reduce((acc, octet) => acc + (parseInt(octet) || 0), 0);
            country = countriesList[sum % countriesList.length];
        }
        // 4. Update Database (clicks table and click counter) - Async to not delay redirection
        db_1.pool.query('UPDATE urls SET clicks_count = clicks_count + 1 WHERE id = $1', [urlData.id])
            .catch(err => console.error('Error updating click count:', err));
        db_1.pool.query('INSERT INTO clicks (url_id, ip_address, browser, os, country) VALUES ($1, $2, $3, $4, $5)', [urlData.id, ipAddress || 'Unknown', browser, os, country])
            .catch(err => console.error('Error inserting click log:', err));
        // 5. Perform the Redirect
        res.redirect(302, urlData.original_url);
    }
    catch (err) {
        console.error('Redirect handler error:', err);
        res.status(500).send('Server Error redirecting to destination URL');
    }
});
exports.default = router;
