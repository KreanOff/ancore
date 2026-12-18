(function () {
    // The same server-rendered control is used in settings and dynamically opened forms.
    function update(input) {
        const picker = input.closest('[data-document-color-picker]');
        const icon = picker?.querySelector('[data-document-color-preview] > svg');
        if (icon && /^#[0-9a-f]{6}$/i.test(input.value)) {
            icon.style.setProperty('--documents-icon-color', input.value);
        }
    }

    document.addEventListener('input', event => {
        if (event.target.matches('[data-document-color-input]')) update(event.target);
    });
    document.addEventListener('click', event => {
        const picker = event.target.closest('[data-document-color-reset]')?.closest('[data-document-color-picker]');
        const input = picker?.querySelector('[data-document-color-input]');
        if (!input) return;
        input.value = picker.dataset.defaultColor;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}());
