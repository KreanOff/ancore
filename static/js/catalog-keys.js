(function () {
    const selector = 'input[data-catalog-key]';
    const automatic = new WeakMap();
    const digitInitials = 'ZJDTCPSCOD';

    function preview(name, fallback) {
        const limit = Math.min(5, Array.from(name.trim().normalize('NFC')).length - 1);
        if (limit < 1) return '';
        const plain = name.replaceAll('Ł', 'L').replaceAll('ł', 'l')
            .normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();
        const words = plain.match(/[A-Z]+/g) || [];
        if (words.length > 1) return words.map(word => word[0]).join('').slice(0, limit);
        if (words.length) return words[0].slice(0, Math.min(3, limit));
        const digits = (plain.match(/[0-9]/g) || []).map(digit => digitInitials[Number(digit)]);
        return (digits.join('') || fallback).slice(0, Math.min(3, limit));
    }

    function nameInput(key) {
        const name = key.dataset.catalogKeyName || key.name.replace(/key$/, 'name');
        return key.form?.elements.namedItem(name);
    }

    function update(key, name) {
        if (!(name instanceof HTMLInputElement) || key.matches(':disabled')) return;
        if (!automatic.has(key)) automatic.set(key, !key.value);
        if (automatic.get(key)) key.value = preview(name.value, key.dataset.catalogKey);
    }

    document.addEventListener('input', event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.form) return;
        if (input.matches(selector)) {
            const { value, selectionStart, selectionEnd, selectionDirection } = input;
            automatic.set(input, !value.trim());
            const uppercase = value.toUpperCase();
            if (value === uppercase) return;
            input.value = uppercase;
            if (selectionStart !== null && selectionEnd !== null) {
                input.setSelectionRange(
                    value.slice(0, selectionStart).toUpperCase().length,
                    value.slice(0, selectionEnd).toUpperCase().length,
                    selectionDirection
                );
            }
            return;
        }
        for (const key of input.form.querySelectorAll(selector)) {
            if (input === nameInput(key)) update(key, input);
        }
    });

    document.addEventListener('focusin', event => {
        const form = event.target.closest?.('form');
        for (const key of form?.querySelectorAll(selector) || []) update(key, nameInput(key));
    });

    document.addEventListener('formdata', event => {
        for (const key of event.target.querySelectorAll(selector)) {
            if (automatic.get(key) && event.formData.has(key.name)) event.formData.set(key.name, '');
        }
    }, true);

    function init() {
        for (const key of document.querySelectorAll(selector)) update(key, nameInput(key));
    }

    document.addEventListener('ancore:content-loaded', init);
    init();
}());
