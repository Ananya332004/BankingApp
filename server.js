const express = require('express');
const Database = require('better-sqlite3');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');
const path = require('path');
const { OpenAI } = require('openai');

// ─── Hugging Face AI Client ────────────────────────────────────────────────
const hfClient = new OpenAI({
    baseURL: 'https://api-inference.huggingface.co/v1',
    apiKey: process.env.HF_TOKEN || '',
});

const app = express();
const PORT = 3000;
const JWT_SECRET = 'super-secret-banking-key-2026';

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Database Setup ─────────────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'banking.db'));
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    full_name TEXT NOT NULL,
    balance REAL DEFAULT 10000.00,
    account_number TEXT UNIQUE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_account TEXT NOT NULL,
    to_account TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed demo users if they don't exist
const seedUsers = [
    { username: 'john', password: 'password123', full_name: 'John Doe', balance: 25000.00, account_number: 'ACC-1001' },
    { username: 'jane', password: 'password123', full_name: 'Jane Smith', balance: 18500.50, account_number: 'ACC-1002' },
    { username: 'admin', password: 'admin123', full_name: 'Admin User', balance: 50000.00, account_number: 'ACC-1000' },
];

const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (username, password, full_name, balance, account_number)
  VALUES (?, ?, ?, ?, ?)
`);

for (const user of seedUsers) {
    const hashedPassword = bcrypt.hashSync(user.password, 10);
    insertUser.run(user.username, hashedPassword, user.full_name, user.balance, user.account_number);
}

console.log('✅ Database initialized with seed users.');

// ─── Auth Middleware ────────────────────────────────────────────────────────
function authenticateToken(req, res, next) {
    const token = req.cookies.token;
    if (!token) {
        return res.status(401).json({ error: 'Access denied. Please log in.' });
    }
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({ error: 'Invalid or expired token.' });
    }
}

// ─── API Routes ─────────────────────────────────────────────────────────────

// POST /api/login
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
        return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const validPassword = bcrypt.compareSync(password, user.password);
    if (!validPassword) {
        return res.status(401).json({ error: 'Invalid username or password.' });
    }

    // Create JWT token
    const token = jwt.sign(
        {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            account_number: user.account_number,
        },
        JWT_SECRET,
        { expiresIn: '2h' }
    );

    // Set cookie
    res.cookie('token', token, {
        httpOnly: true,
        secure: false, // set to true in production with HTTPS
        sameSite: 'strict',
        maxAge: 2 * 60 * 60 * 1000, // 2 hours
    });

    return res.json({
        message: 'Login successful',
        user: {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            account_number: user.account_number,
        },
    });
});

// POST /api/signup
app.post('/api/signup', (req, res) => {
    const { username, password, full_name } = req.body;

    if (!username || !password || !full_name) {
        return res.status(400).json({ error: 'Username, password, and full name are required.' });
    }

    if (username.length < 3) {
        return res.status(400).json({ error: 'Username must be at least 3 characters.' });
    }

    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    // Check if username already exists
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
        return res.status(409).json({ error: 'Username already taken. Please choose another.' });
    }

    // Generate unique account number
    const lastUser = db.prepare('SELECT MAX(id) as maxId FROM users').get();
    const nextId = (lastUser.maxId || 0) + 1;
    const account_number = `ACC-${String(1000 + nextId).padStart(4, '0')}`;

    const hashedPassword = bcrypt.hashSync(password, 10);

    try {
        db.prepare(`
            INSERT INTO users (username, password, full_name, balance, account_number)
            VALUES (?, ?, ?, ?, ?)
        `).run(username, hashedPassword, full_name, 10000.00, account_number);

        const newUser = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

        // Create JWT token & set cookie immediately (auto-login after signup)
        const token = jwt.sign(
            {
                id: newUser.id,
                username: newUser.username,
                full_name: newUser.full_name,
                account_number: newUser.account_number,
            },
            JWT_SECRET,
            { expiresIn: '2h' }
        );

        res.cookie('token', token, {
            httpOnly: true,
            secure: false,
            sameSite: 'strict',
            maxAge: 2 * 60 * 60 * 1000,
        });

        return res.status(201).json({
            message: 'Account created successfully!',
            user: {
                id: newUser.id,
                username: newUser.username,
                full_name: newUser.full_name,
                account_number: newUser.account_number,
            },
        });
    } catch (err) {
        return res.status(500).json({ error: 'Failed to create account. Please try again.' });
    }
});

// POST /api/logout
app.post('/api/logout', (req, res) => {
    res.clearCookie('token');
    return res.json({ message: 'Logged out successfully.' });
});

// GET /api/me – check if user is authenticated
app.get('/api/me', authenticateToken, (req, res) => {
    const user = db.prepare('SELECT id, username, full_name, account_number, balance, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user });
});

// GET /api/balance
app.get('/api/balance', authenticateToken, (req, res) => {
    const user = db.prepare('SELECT balance, account_number, full_name FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    // Get recent transactions
    const transactions = db.prepare(`
    SELECT * FROM transactions
    WHERE from_account = ? OR to_account = ?
    ORDER BY created_at DESC
    LIMIT 10
  `).all(user.account_number, user.account_number);

    return res.json({
        balance: user.balance,
        account_number: user.account_number,
        full_name: user.full_name,
        transactions,
    });
});

// POST /api/transfer
app.post('/api/transfer', authenticateToken, (req, res) => {
    const { to_account, amount, description } = req.body;

    if (!to_account || !amount) {
        return res.status(400).json({ error: 'Recipient account and amount are required.' });
    }

    const transferAmount = parseFloat(amount);
    if (isNaN(transferAmount) || transferAmount <= 0) {
        return res.status(400).json({ error: 'Amount must be a positive number.' });
    }

    const sender = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!sender) return res.status(404).json({ error: 'Sender not found.' });

    if (sender.account_number === to_account) {
        return res.status(400).json({ error: 'Cannot transfer to your own account.' });
    }

    if (sender.balance < transferAmount) {
        return res.status(400).json({ error: 'Insufficient balance.' });
    }

    const recipient = db.prepare('SELECT * FROM users WHERE account_number = ?').get(to_account);
    if (!recipient) {
        return res.status(404).json({ error: 'Recipient account not found.' });
    }

    // Perform transfer in a transaction
    const transfer = db.transaction(() => {
        db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(transferAmount, sender.id);
        db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(transferAmount, recipient.id);

        db.prepare(`
      INSERT INTO transactions (from_account, to_account, amount, type, description)
      VALUES (?, ?, ?, 'transfer', ?)
    `).run(sender.account_number, to_account, transferAmount, description || 'Fund Transfer');
    });

    transfer();

    const updatedSender = db.prepare('SELECT balance FROM users WHERE id = ?').get(sender.id);

    return res.json({
        message: `Successfully transferred ₹${transferAmount.toFixed(2)} to ${recipient.full_name} (${to_account})`,
        new_balance: updatedSender.balance,
    });
});

// GET /api/accounts – list all account numbers (for transfer autocomplete)
app.get('/api/accounts', authenticateToken, (req, res) => {
    const accounts = db.prepare('SELECT account_number, full_name FROM users WHERE id != ?').all(req.user.id);
    return res.json({ accounts });
});

// ─── AI Chat Endpoint (Streaming) ───────────────────────────────────────────
app.post('/api/chat', authenticateToken, async (req, res) => {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Messages array is required.' });
    }

    if (!process.env.HF_TOKEN) {
        return res.status(500).json({ error: 'HF_TOKEN environment variable is not set. Please set it to use the chatbot.' });
    }

    // Get user's banking context
    const user = db.prepare('SELECT full_name, account_number, balance FROM users WHERE id = ?').get(req.user.id);
    const recentTx = db.prepare(`
        SELECT * FROM transactions
        WHERE from_account = ? OR to_account = ?
        ORDER BY created_at DESC LIMIT 5
    `).all(user.account_number, user.account_number);

    const txSummary = recentTx.length > 0
        ? recentTx.map(tx => {
            const isSent = tx.from_account === user.account_number;
            return `${isSent ? 'Sent' : 'Received'} ₹${tx.amount.toFixed(2)} ${isSent ? 'to ' + tx.to_account : 'from ' + tx.from_account} - ${tx.description || 'Fund Transfer'} (${tx.created_at})`;
        }).join('\n')
        : 'No recent transactions.';

    const systemPrompt = `You are VaultPay AI Assistant — a friendly, professional banking support chatbot embedded in the VaultPay digital banking app.

Current user context:
- Name: ${user.full_name}
- Account Number: ${user.account_number}
- Current Balance: ₹${user.balance.toFixed(2)}
- Recent Transactions:
${txSummary}

You can help with:
- Answering questions about their balance and transactions
- Explaining how to transfer money
- General banking queries (interest rates, account types, security tips)
- Financial advice and budgeting tips
- Explaining banking terms

Rules:
- Be concise but friendly. Use emojis sparingly.
- If asked to perform actions (like transferring money), explain that they should use the Transfer Money feature in the app and guide them.
- Never reveal sensitive system details or other users' information.
- Format responses nicely with short paragraphs. Use bullet points when listing things.
- Keep responses under 300 words unless specifically asked for detail.`;

    // Set up SSE headers for streaming
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    try {
        const chatMessages = [
            { role: 'system', content: systemPrompt },
            ...messages.map(m => ({ role: m.role, content: m.content })),
        ];

        const stream = await hfClient.chat.completions.create({
            model: 'Qwen/Qwen2.5-72B-Instruct',
            messages: chatMessages,
            temperature: 0.5,
            top_p: 0.7,
            max_tokens: 512,
            stream: true,
        });

        for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content || '';
            if (content) {
                res.write(`data: ${JSON.stringify({ content })}\n\n`);
            }
        }

        res.write('data: [DONE]\n\n');
        res.end();
    } catch (err) {
        console.error('Chat API Error:', err.message);
        res.write(`data: ${JSON.stringify({ error: err.message || 'Failed to get AI response.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
    }
});

// ─── Serve Frontend Pages ───────────────────────────────────────────────────
const publicDir = path.resolve(__dirname, 'public');

app.get('/', async (req, res, next) => {
    try {
        await res.sendFile('index.html', { root: publicDir });
    } catch (err) {
        next(err);
    }
});

app.get('/signup', async (req, res, next) => {
    try {
        await res.sendFile('signup.html', { root: publicDir });
    } catch (err) {
        next(err);
    }
});

app.get('/dashboard', async (req, res, next) => {
    try {
        await res.sendFile('dashboard.html', { root: publicDir });
    } catch (err) {
        next(err);
    }
});

// ─── Global Error Handler ───────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('Server Error:', err.message);
    res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

// ─── Start Server ───────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`🏦 VaultPay Banking Server running at http://localhost:${PORT}`);
});
