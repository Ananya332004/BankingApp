// ─── Login Page Logic ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const errorMessage = document.getElementById('errorMessage');
    const loginBtn = document.getElementById('loginBtn');
    const btnText = loginBtn.querySelector('.btn-text');
    const btnLoader = loginBtn.querySelector('.btn-loader');
    const togglePassword = document.getElementById('togglePassword');

    // Check if already logged in
    fetch('/api/me', { credentials: 'include' })
        .then(res => {
            if (res.ok) window.location.href = '/dashboard';
        })
        .catch(() => { });

    // Toggle password visibility
    togglePassword.addEventListener('click', () => {
        const type = passwordInput.type === 'password' ? 'text' : 'password';
        passwordInput.type = type;
    });

    // Demo account buttons
    document.querySelectorAll('.demo-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            usernameInput.value = btn.dataset.user;
            passwordInput.value = btn.dataset.pass;
            usernameInput.focus();
        });
    });

    // Form submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorMessage.style.display = 'none';

        const username = usernameInput.value.trim();
        const password = passwordInput.value.trim();

        if (!username || !password) {
            showError('Please enter both username and password.');
            return;
        }

        setLoading(true);

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                showError(data.error || 'Login failed. Please try again.');
                setLoading(false);
                return;
            }

            // Success – redirect to dashboard
            loginBtn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
            btnText.textContent = '✓ Success';
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 600);
        } catch (err) {
            showError('Network error. Please check your connection.');
            setLoading(false);
        }
    });

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.style.display = 'block';
    }

    function setLoading(loading) {
        loginBtn.disabled = loading;
        btnText.style.display = loading ? 'none' : 'inline';
        btnLoader.style.display = loading ? 'inline-flex' : 'none';
    }
});
