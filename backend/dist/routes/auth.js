"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../config/db");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
const JWT_SECRET = process.env.JWT_SECRET || 'cyber_secret_shortener_key_2026_safe';
// Simple validation function for email format
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}
// POST /register
router.post('/register', async (req, res) => {
    const { username, email, password } = req.body;
    // Validation
    if (!username || !email || !password) {
        res.status(400).json({ error: 'Username, email, and password are required' });
        return;
    }
    if (username.length < 3) {
        res.status(400).json({ error: 'Username must be at least 3 characters long' });
        return;
    }
    if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
    }
    if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long' });
        return;
    }
    try {
        // Check if user already exists
        const userCheck = await db_1.pool.query('SELECT id FROM users WHERE username = $1 OR email = $2', [username, email]);
        if (userCheck.rowCount && userCheck.rowCount > 0) {
            res.status(400).json({ error: 'Username or email already registered' });
            return;
        }
        // Hash password
        const salt = await bcryptjs_1.default.genSalt(10);
        const passwordHash = await bcryptjs_1.default.hash(password, salt);
        // Insert user
        const insertRes = await db_1.pool.query('INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email, created_at', [username, email, passwordHash]);
        const user = insertRes.rows[0];
        // Generate JWT
        const token = jsonwebtoken_1.default.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
        res.status(201).json({
            message: 'User registered successfully',
            token,
            user
        });
    }
    catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({ error: 'Server error during registration' });
    }
});
// POST /login
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
    }
    try {
        // Find user
        const userQuery = await db_1.pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (userQuery.rowCount === 0) {
            res.status(400).json({ error: 'Invalid email or password' });
            return;
        }
        const user = userQuery.rows[0];
        // Verify password
        const isMatch = await bcryptjs_1.default.compare(password, user.password_hash);
        if (!isMatch) {
            res.status(400).json({ error: 'Invalid email or password' });
            return;
        }
        // Generate JWT
        const token = jsonwebtoken_1.default.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                created_at: user.created_at
            }
        });
    }
    catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Server error during login' });
    }
});
// GET /me (Protected)
router.get('/me', auth_1.authMiddleware, async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Not authenticated' });
            return;
        }
        const userQuery = await db_1.pool.query('SELECT id, username, email, created_at FROM users WHERE id = $1', [req.user.id]);
        if (userQuery.rowCount === 0) {
            res.status(404).json({ error: 'User not found' });
            return;
        }
        res.json({ user: userQuery.rows[0] });
    }
    catch (err) {
        console.error('Auth verification error:', err);
        res.status(500).json({ error: 'Server error verifying session' });
    }
});
exports.default = router;
