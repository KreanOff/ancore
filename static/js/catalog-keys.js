(function () {
    const selector = 'input[data-catalog-key]';
    const automatic = new WeakMap();
    const digitInitials = 'ZJDTCPSCOD';

    // Same candidate order as core.catalog_keys. Configuration drafts already
    // know their siblings and need a usable key before drawing transitions.
    function preview(name, fallback, taken) {
        const limit = Math.min(5, Array.from(name.trim().normalize('NFC')).length - 1);
        if (limit < 1) return '';
        const plain = name.replaceAll('Ł', 'L').replaceAll('ł', 'l')
            .normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();
        const words = plain.match(/[A-Z]+/g) || [];
        const initials = words.map(word => word[0]).join('');
        const digits = (plain.match(/[0-9]/g) || []).map(digit => digitInitials[Number(digit)]).join('');
        const source = words.length > 1
            ? initials + words.map(word => word.slice(1)).join('')
            : words[0] || digits || fallback;
        const base = (words.length > 1 ? initials : source.slice(0, 3)).slice(0, limit);
        if (!taken) return base;
        const occupied = new Set(taken.toUpperCase().split(' '));
        for (let length = base.length; length <= Math.min(limit, source.length); length++) {
            const key = source.slice(0, length);
            if (!occupied.has(key)) return key;
        }
        const lengths = Array.from({ length: limit }, (_, index) => index + 1);
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (const length of [...lengths.slice(base.length - 1), ...lengths.slice(0, base.length - 1).reverse()]) {
            if (length <= source.length) {
                for (const letter of alphabet) {
                    const key = source.slice(0, length - 1) + letter;
                    if (!occupied.has(key)) return key;
                }
            }
            // At most occupied.size + 1 distinct candidates need to be tried.
            for (let i = 0; i < Math.min(26 ** length, occupied.size + 1); i++) {
                let key = '';
                for (let n = 0; n < length; n++) key = alphabet[Math.floor(i / 26 ** n) % 26] + key;
                if (!occupied.has(key)) return key;
            }
        }
        return '';
    }

    function nameInput(key) {
        const prefix = key.name.slice(0, key.name.lastIndexOf('-') + 1);
        return key.form?.elements.namedItem(prefix + (key.dataset.catalogKeyName || 'name'));
    }

    function update(key, name) {
        if (!(name instanceof HTMLInputElement) || key.matches(':disabled')) return;
        if (!automatic.has(key)) automatic.set(key, !key.value);
        if (automatic.get(key)) key.value = preview(name.value, key.dataset.catalogKey, key.form?.dataset?.catalogKeyTaken);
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
            if (!automatic.get(key) || !event.formData.has(key.name)) continue;
            const draft = event.target.dataset?.catalogKeyTaken !== undefined;
            if (draft) update(key, nameInput(key));
            event.formData.set(key.name, draft ? key.value : '');
        }
    }, true);

    function init() {
        for (const key of document.querySelectorAll(selector)) update(key, nameInput(key));
    }

    document.addEventListener('ancore:content-loaded', init);
    init();
}());
