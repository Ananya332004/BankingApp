// ─── Signup Page Logic ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('signupForm');
    const fullNameInput = document.getElementById('fullName');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const confirmPasswordInput = document.getElementById('confirmPassword');
    const errorMessage = document.getElementById('errorMessage');
    const successMessage = document.getElementById('successMessage');
    const signupBtn = document.getElementById('signupBtn');
    const btnText = signupBtn.querySelector('.btn-text');
    const btnLoader = signupBtn.querySelector('.btn-loader');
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

    // Form submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorMessage.style.display = 'none';
        successMessage.style.display = 'none';

        const full_name = fullNameInput.value.trim();
        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        // Validation
        if (!full_name || !username || !password || !confirmPassword) {
            showError('Please fill in all fields.');
            return;
        }

        if (username.length < 3) {
            showError('Username must be at least 3 characters.');
            return;
        }

        if (password.length < 6) {
            showError('Password must be at least 6 characters.');
            return;
        }

        if (password !== confirmPassword) {
            showError('Passwords do not match.');
            return;
        }

        setLoading(true);

        try {
            const res = await fetch('/api/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username, password, full_name }),
            });

            const data = await res.json();

            if (!res.ok) {
                showError(data.error || 'Registration failed. Please try again.');
                setLoading(false);
                return;
            }

            // Success – show message then redirect
            signupBtn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
            btnText.textContent = '✓ Account Created!';
            btnText.style.display = 'inline';
            btnLoader.style.display = 'none';

            successMessage.textContent = `Welcome, ${data.user.full_name}! Your account ${data.user.account_number} has been created. Redirecting...`;
            successMessage.style.display = 'block';

            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 1500);
        } catch (err) {
            showError('Network error. Please check your connection.');
            setLoading(false);
        }
    });

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.style.display = 'block';
        successMessage.style.display = 'none';
    }

    function setLoading(loading) {
        signupBtn.disabled = loading;
        btnText.style.display = loading ? 'none' : 'inline';
        btnLoader.style.display = loading ? 'inline-flex' : 'none';
    }
});
