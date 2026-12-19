(function () {
    const t = source => window.AncoreMessages?.[source] ?? source;
    const DEFAULT_DURATION = 5000;
    const EXIT_DURATION = 150;
    const notifications = new WeakMap();

    function getNotificationsContainer() {
        const host = document.getElementById('app-notifications') || document.body;
        let container = host.querySelector('.notifications-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'notifications-container';
            host.appendChild(container);
        }
        return container;
    }

    function removeNotification(notification) {
        const container = notification.closest('.notifications-container');
        notification.remove();
        if (container && container.childElementCount === 0) container.remove();
    }

    function hideNotification(notification, animate = true) {
        if (!notification?.isConnected) return;
        if (notification.classList.contains('hiding')) {
            if (!animate) removeNotification(notification);
            return;
        }
        const state = notifications.get(notification);
        clearTimeout(state?.timer);
        notification.classList.add('hiding');
        const previousFocus = state?.previousFocus;
        if (previousFocus?.isConnected && notification.contains(document.activeElement)) {
            previousFocus.focus({ preventScroll: true });
        }
        if (state) state.close.disabled = true;
        if (animate) {
            setTimeout(() => removeNotification(notification), EXIT_DURATION);
        } else {
            removeNotification(notification);
        }
    }

    function initNotification(notification, duration) {
        if (notifications.has(notification)) return;

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'notification__close';
        close.setAttribute('aria-label', t('Zamknij powiadomienie'));
        notification.appendChild(close);

        const state = {
            close,
            remaining: duration,
            hovered: notification.matches(':hover'),
            focused: false,
            previousFocus: null,
        };
        notifications.set(notification, state);

        function updateTimer() {
            if (duration <= 0 || notification.classList.contains('hiding')) return;
            if (state.hovered || state.focused) {
                if (state.timer === undefined) return;
                clearTimeout(state.timer);
                state.timer = undefined;
                state.remaining = Math.max(0, state.expiresAt - performance.now());
            } else if (state.timer === undefined) {
                state.expiresAt = performance.now() + state.remaining;
                state.timer = setTimeout(() => hideNotification(notification), state.remaining);
            }
        }

        close.addEventListener('click', () => hideNotification(notification));
        notification.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'touch') return;
            state.hovered = true;
            updateTimer();
        });
        notification.addEventListener('pointerleave', () => {
            state.hovered = false;
            updateTimer();
        });
        notification.addEventListener('focusin', (event) => {
            if (!notification.contains(event.relatedTarget)) {
                state.previousFocus = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
            }
            state.focused = true;
            updateTimer();
        });
        notification.addEventListener('focusout', (event) => {
            if (notification.contains(event.relatedTarget)) return;
            state.focused = false;
            updateTimer();
        });
        updateTimer();
    }

    function showNotification(message, type = 'info', options = {}) {
        if (!message) return null;

        const container = getNotificationsContainer();
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        const content = document.createElement('span');
        content.className = 'notification__message';
        content.setAttribute('role', notification.classList.contains('error') ? 'alert' : 'status');
        content.textContent = message;
        notification.appendChild(content);
        container.appendChild(notification);
        if (options.dedupeKey) {
            notification.dataset.notificationKey = options.dedupeKey;
            Array.from(container.children)
                .filter((item) => item !== notification && item.dataset.notificationKey === notification.dataset.notificationKey)
                .forEach((item) => hideNotification(item, false));
        }

        const duration = Number.isFinite(options.duration) ? options.duration : DEFAULT_DURATION;
        initNotification(notification, duration);
        return notification;
    }

    function initNotifications() {
        document.querySelectorAll('#app-notifications .notification').forEach((notification, index) => {
            initNotification(notification, DEFAULT_DURATION + (index * 500));
        });
    }

    window.showNotification = showNotification;
    window.hideNotification = hideNotification;
    window.closeNotification = hideNotification;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initNotifications, { once: true });
    } else {
        initNotifications();
    }
    document.addEventListener('ancore:content-loaded', initNotifications);
})();
