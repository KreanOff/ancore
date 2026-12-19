(function () {
    const t = source => window.AncoreMessages?.[source] ?? source;
    const restoreForms = new Set();

    function initializeLoadingForms() {
        const overlay = document.querySelector('[data-auth-loading-overlay]');
        if (!overlay) return;
        document.querySelectorAll('form[data-auth-loading]').forEach((form) => {
            if (form.closest('[data-react-screen]') || form.dataset.loadingReady === 'true') return;
            form.dataset.loadingReady = 'true';
            const shell = form.closest('.auth-shell');
            const label = form.querySelector('.auth-submit-label');
            const originalLabel = label?.textContent;
            let pending = false;
            let wasInert = false;
            let buttons = [];
            const restore = () => {
                if (!pending) return;
                pending = false;
                form.removeAttribute('aria-busy');
                buttons.forEach((button) => { button.disabled = false; });
                if (shell) shell.inert = wasInert;
                if (label) label.textContent = originalLabel;
                overlay.dataset.loadingActive = 'false';
                overlay.setAttribute('aria-hidden', 'true');
                overlay.querySelector('[data-auth-loading-status]').textContent = '';
                restoreForms.delete(restore);
            };
            form.addEventListener('submit', (event) => {
                if (event.defaultPrevented) return;
                if (pending) {
                    event.preventDefault();
                    return;
                }
                pending = true;
                form.setAttribute('aria-busy', 'true');
                // Keep native field values enabled so the POST retains its complete payload.
                buttons = [...form.querySelectorAll('button:not(:disabled)')];
                buttons.forEach((button) => { button.disabled = true; });
                wasInert = Boolean(shell?.inert);
                if (shell) shell.inert = true;
                if (label) label.textContent = form.dataset.authLoading;
                overlay.querySelector('[data-auth-loading-status]').textContent = form.dataset.authLoading;
                overlay.dataset.loadingActive = 'true';
                overlay.setAttribute('aria-hidden', 'false');
                restoreForms.add(restore);
            });
        });
    }

    function initializePasswordToggles() {
        document.querySelectorAll('[data-password-toggle]').forEach((toggle) => {
            if (toggle.closest('[data-react-root]')) return;
            if (toggle.dataset.passwordToggleReady === 'true') return;

            const inputId = toggle.getAttribute('aria-controls');
            const input = inputId ? document.getElementById(inputId) : null;
            if (!input) return;

            toggle.dataset.passwordToggleReady = 'true';
            toggle.addEventListener('click', () => {
                const shouldShow = input.type === 'password';
                input.type = shouldShow ? 'text' : 'password';
                toggle.setAttribute('aria-pressed', String(shouldShow));
                toggle.setAttribute('aria-label', shouldShow ? t('Ukryj hasło') : t('Pokaż hasło'));
                input.focus({ preventScroll: true });
            });
        });
    }

    function initializeWorkspaceNameValidation() {
        document.querySelectorAll('[data-workspace-name-errors]').forEach((errors) => {
            if (errors.dataset.validationReady === 'true') return;
            const field = errors.closest('.auth-field');
            const input = field.querySelector('input');
            if (!input) return;

            errors.dataset.validationReady = 'true';
            const clearError = () => {
                const value = input.value.trim();
                if (!value || value.length > input.maxLength) return;
                errors.remove();
                input.removeAttribute('aria-invalid');
                if (input.getAttribute('aria-describedby') === errors.id) {
                    input.removeAttribute('aria-describedby');
                }
                field.classList.remove('auth-field--invalid');
                input.form.querySelector('[data-workspace-name-alert]')?.remove();
                input.removeEventListener('input', clearError);
            };
            input.addEventListener('input', clearError);
        });
    }

    function initialize() {
        initializePasswordToggles();
        initializeLoadingForms();
        initializeWorkspaceNameValidation();
    }

    window.addEventListener('pageshow', (event) => {
        if (event.persisted) restoreForms.forEach((restore) => restore());
    });
    document.addEventListener('ancore:content-loaded', initialize);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
        initialize();
    }
})();
