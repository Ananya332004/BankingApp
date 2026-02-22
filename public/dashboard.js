// ─── Dashboard Logic ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const loadingScreen = document.getElementById('loadingScreen');
    const app = document.getElementById('app');
    const userGreeting = document.getElementById('userGreeting');
    const userAccount = document.getElementById('userAccount');

    const btnCheckBalance = document.getElementById('btnCheckBalance');
    const btnTransferMoney = document.getElementById('btnTransferMoney');
    const balancePanel = document.getElementById('balancePanel');
    const transferPanel = document.getElementById('transferPanel');

    const balanceAmount = document.getElementById('balanceAmount');
    const balanceAccountNo = document.getElementById('balanceAccountNo');
    const balanceAccountName = document.getElementById('balanceAccountName');
    const transactionsList = document.getElementById('transactionsList');

    const toAccountSelect = document.getElementById('toAccount');
    const transferForm = document.getElementById('transferForm');
    const transferAmountInput = document.getElementById('transferAmount');
    const transferDescInput = document.getElementById('transferDesc');
    const transferError = document.getElementById('transferError');
    const transferSuccess = document.getElementById('transferSuccess');
    const transferBtn = document.getElementById('transferBtn');

    const logoutBtn = document.getElementById('logoutBtn');

    let currentUser = null;

    // ─── Auth Check ─────────────────────────────────────────────────────────
    async function checkAuth() {
        try {
            const res = await fetch('/api/me', { credentials: 'include' });
            if (!res.ok) {
                window.location.href = '/';
                return;
            }
            const data = await res.json();
            currentUser = data.user;
            initDashboard();
        } catch {
            window.location.href = '/';
        }
    }

    function initDashboard() {
        // Greet the user
        const hour = new Date().getHours();
        let greeting = 'Good evening';
        if (hour < 12) greeting = 'Good morning';
        else if (hour < 17) greeting = 'Good afternoon';

        userGreeting.textContent = `${greeting}, ${currentUser.full_name}`;
        userAccount.textContent = currentUser.account_number;

        // Hide loading, show app
        loadingScreen.style.display = 'none';
        app.style.display = 'block';

        // Load balance by default
        loadBalance();
        loadAccounts();
    }

    // ─── Navigation ─────────────────────────────────────────────────────────
    btnCheckBalance.addEventListener('click', () => {
        showPanel('balance');
        loadBalance();
    });

    btnTransferMoney.addEventListener('click', () => {
        showPanel('transfer');
    });

    function showPanel(panel) {
        if (panel === 'balance') {
            balancePanel.style.display = 'block';
            transferPanel.style.display = 'none';
            btnCheckBalance.dataset.active = 'true';
            btnTransferMoney.dataset.active = '';
        } else {
            balancePanel.style.display = 'none';
            transferPanel.style.display = 'block';
            btnCheckBalance.dataset.active = '';
            btnTransferMoney.dataset.active = 'true';
        }
        // Re-trigger animation
        const activePanel = panel === 'balance' ? balancePanel : transferPanel;
        activePanel.style.animation = 'none';
        activePanel.offsetHeight; // trigger reflow
        activePanel.style.animation = 'panelFadeIn 0.4s ease-out';
    }

    // ─── Load Balance ───────────────────────────────────────────────────────
    async function loadBalance() {
        try {
            const res = await fetch('/api/balance', { credentials: 'include' });
            if (!res.ok) throw new Error('Failed to load balance');
            const data = await res.json();

            // Update balance card
            const amountEl = balanceAmount.querySelector('.amount');
            animateNumber(amountEl, data.balance);
            balanceAccountNo.textContent = `Account: ${data.account_number}`;
            balanceAccountName.textContent = data.full_name;

            // Render transactions
            renderTransactions(data.transactions, data.account_number);
        } catch (err) {
            showToast('Failed to load balance', 'error');
        }
    }

    function animateNumber(el, target) {
        const duration = 800;
        const start = performance.now();
        const from = 0;
        const formatter = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        function update(now) {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
            const current = from + (target - from) * eased;
            el.textContent = formatter.format(current);
            if (progress < 1) requestAnimationFrame(update);
        }
        requestAnimationFrame(update);
    }

    function renderTransactions(transactions, myAccount) {
        if (!transactions || transactions.length === 0) {
            transactionsList.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.3">
            <rect x="2" y="3" width="20" height="18" rx="2"/>
            <line x1="2" y1="9" x2="22" y2="9"/>
            <line x1="6" y1="14" x2="10" y2="14"/>
          </svg>
          <p>No transactions yet</p>
        </div>
      `;
            return;
        }

        transactionsList.innerHTML = transactions.map(tx => {
            const isSent = tx.from_account === myAccount;
            const icon = isSent ? '↗' : '↙';
            const iconClass = isSent ? 'sent' : 'received';
            const amountClass = isSent ? 'negative' : 'positive';
            const amountPrefix = isSent ? '-' : '+';
            const otherAccount = isSent ? tx.to_account : tx.from_account;
            const date = new Date(tx.created_at).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });

            return `
        <div class="transaction-item">
          <div class="tx-left">
            <div class="tx-icon ${iconClass}">${icon}</div>
            <div class="tx-details">
              <span class="tx-desc">${tx.description || 'Fund Transfer'}</span>
              <span class="tx-date">${date}</span>
            </div>
          </div>
          <div class="tx-right">
            <span class="tx-amount ${amountClass}">${amountPrefix}₹${tx.amount.toFixed(2)}</span>
            <span class="tx-account">${isSent ? 'To' : 'From'}: ${otherAccount}</span>
          </div>
        </div>
      `;
        }).join('');
    }

    // ─── Load Accounts for Transfer ─────────────────────────────────────────
    async function loadAccounts() {
        try {
            const res = await fetch('/api/accounts', { credentials: 'include' });
            if (!res.ok) return;
            const data = await res.json();

            toAccountSelect.innerHTML = '<option value="">Select recipient account</option>';
            data.accounts.forEach(acc => {
                const option = document.createElement('option');
                option.value = acc.account_number;
                option.textContent = `${acc.full_name} (${acc.account_number})`;
                toAccountSelect.appendChild(option);
            });
        } catch (err) {
            console.error('Failed to load accounts:', err);
        }
    }

    // ─── Transfer Logic ────────────────────────────────────────────────────
    transferForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        transferError.style.display = 'none';
        transferSuccess.style.display = 'none';

        const to_account = toAccountSelect.value;
        const amount = transferAmountInput.value;
        const description = transferDescInput.value.trim();

        if (!to_account) {
            showTransferError('Please select a recipient account.');
            return;
        }

        if (!amount || parseFloat(amount) <= 0) {
            showTransferError('Please enter a valid amount.');
            return;
        }

        transferBtn.disabled = true;
        transferBtn.textContent = 'Processing...';

        try {
            const res = await fetch('/api/transfer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ to_account, amount, description }),
            });

            const data = await res.json();

            if (!res.ok) {
                showTransferError(data.error || 'Transfer failed.');
                return;
            }

            transferSuccess.textContent = data.message;
            transferSuccess.style.display = 'block';
            showToast('Transfer successful!', 'success');

            // Reset form
            transferForm.reset();

            // Refresh balance
            loadBalance();
        } catch (err) {
            showTransferError('Network error. Please try again.');
        } finally {
            transferBtn.disabled = false;
            transferBtn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="22" y1="2" x2="11" y2="13"/>
          <polygon points="22 2 15 22 11 13 2 9 22 2"/>
        </svg>
        Send Money
      `;
        }
    });

    function showTransferError(msg) {
        transferError.textContent = msg;
        transferError.style.display = 'block';
    }

    // ─── Logout ─────────────────────────────────────────────────────────────
    logoutBtn.addEventListener('click', async () => {
        try {
            await fetch('/api/logout', { method: 'POST', credentials: 'include' });
        } catch { }
        window.location.href = '/';
    });

    // ─── Toast ──────────────────────────────────────────────────────────────
    function showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = `toast ${type}`;
        toast.style.display = 'block';
        requestAnimationFrame(() => {
            toast.classList.add('show');
        });
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => { toast.style.display = 'none'; }, 400);
        }, 3000);
    }

    // ─── AI Chat Widget ──────────────────────────────────────────────────────
    const chatToggle = document.getElementById('chatToggle');
    const chatWindow = document.getElementById('chatWindow');
    const chatMinimize = document.getElementById('chatMinimize');
    const chatMessages = document.getElementById('chatMessages');
    const chatForm = document.getElementById('chatForm');
    const chatInput = document.getElementById('chatInput');
    const chatSendBtn = document.getElementById('chatSendBtn');
    const chatBadge = document.getElementById('chatBadge');
    const chatIconOpen = chatToggle.querySelector('.chat-icon-open');
    const chatIconClose = chatToggle.querySelector('.chat-icon-close');

    let chatOpen = false;
    let chatHistory = []; // { role, content }
    let isStreaming = false;

    // Toggle chat window
    chatToggle.addEventListener('click', () => {
        chatOpen = !chatOpen;
        chatWindow.style.display = chatOpen ? 'flex' : 'none';
        chatIconOpen.style.display = chatOpen ? 'none' : 'block';
        chatIconClose.style.display = chatOpen ? 'block' : 'none';
        chatBadge.style.display = chatOpen ? 'none' : 'block';
        if (chatOpen) {
            chatInput.focus();
            scrollToBottom();
        }
    });

    chatMinimize.addEventListener('click', () => {
        chatOpen = false;
        chatWindow.style.display = 'none';
        chatIconOpen.style.display = 'block';
        chatIconClose.style.display = 'none';
        chatBadge.style.display = 'block';
    });

    // Quick suggestion buttons
    document.querySelectorAll('.suggestion-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const msg = btn.dataset.msg;
            if (msg && !isStreaming) {
                sendMessage(msg);
            }
        });
    });

    // Form submit
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const msg = chatInput.value.trim();
        if (msg && !isStreaming) {
            sendMessage(msg);
        }
    });

    async function sendMessage(text) {
        // Remove welcome screen if present
        const welcome = chatMessages.querySelector('.chat-welcome');
        if (welcome) welcome.remove();

        // Add user message
        appendMessage('user', text);
        chatHistory.push({ role: 'user', content: text });
        chatInput.value = '';

        // Show typing indicator
        const typingEl = showTyping();
        isStreaming = true;
        chatSendBtn.disabled = true;
        chatInput.disabled = true;

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ messages: chatHistory }),
            });

            // Remove typing indicator
            if (typingEl) typingEl.remove();

            if (!res.ok) {
                let errMsg = 'Failed to get response.';
                try {
                    const errData = await res.json();
                    errMsg = errData.error || errMsg;
                } catch { }
                appendMessage('assistant', errMsg, true);
                return;
            }

            // Stream the response via SSE
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let assistantContent = '';
            let msgEl = null;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.slice(6).trim();
                        if (data === '[DONE]') continue;

                        try {
                            const parsed = JSON.parse(data);
                            if (parsed.error) {
                                if (!msgEl) {
                                    appendMessage('assistant', parsed.error, true);
                                }
                                continue;
                            }
                            if (parsed.content) {
                                assistantContent += parsed.content;
                                if (!msgEl) {
                                    msgEl = appendMessage('assistant', assistantContent);
                                } else {
                                    updateMessageContent(msgEl, assistantContent);
                                }
                                scrollToBottom();
                            }
                        } catch { }
                    }
                }
            }

            if (assistantContent) {
                chatHistory.push({ role: 'assistant', content: assistantContent });
            }
        } catch (err) {
            if (typingEl && typingEl.parentNode) typingEl.remove();
            appendMessage('assistant', 'Connection error. Please try again.', true);
        } finally {
            isStreaming = false;
            chatSendBtn.disabled = false;
            chatInput.disabled = false;
            chatInput.focus();
        }
    }

    function appendMessage(role, content, isError = false) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `chat-msg ${role}${isError ? ' chat-error-msg' : ''}`;

        const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

        msgDiv.innerHTML = `
            <div class="msg-bubble">${formatMessage(content)}</div>
            <div class="msg-time">${time}</div>
        `;

        chatMessages.appendChild(msgDiv);
        scrollToBottom();
        return msgDiv;
    }

    function updateMessageContent(msgEl, content) {
        const bubble = msgEl.querySelector('.msg-bubble');
        if (bubble) {
            bubble.innerHTML = formatMessage(content);
        }
    }

    function formatMessage(text) {
        // Basic markdown-like formatting
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code style="background:rgba(124,108,240,0.15);padding:2px 6px;border-radius:4px;font-size:0.8em;">$1</code>')
            .replace(/\n/g, '<br>');
    }

    function showTyping() {
        const typingDiv = document.createElement('div');
        typingDiv.className = 'typing-indicator';
        typingDiv.innerHTML = `
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        `;
        chatMessages.appendChild(typingDiv);
        scrollToBottom();
        return typingDiv;
    }

    function scrollToBottom() {
        requestAnimationFrame(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        });
    }

    // Start
    checkAuth();
});
