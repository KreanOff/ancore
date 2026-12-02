(() => {
    const disclosureSelector = '.app-toolbar__search-disclosure';
    const inputSelector = '.app-toolbar__search-body input:not([type="hidden"])';
    let pagePath = location.pathname;
    let searchFocus = null;

    document.addEventListener('click', event => {
        if (event.defaultPrevented || !(event.target instanceof Element)) return;

        const toggle = event.target.closest('.app-toolbar__search-toggle');
        if (!toggle) return;

        const disclosure = toggle.parentElement;
        event.preventDefault();
        disclosure.open = !disclosure.open;

        const input = disclosure.open && disclosure.querySelector(inputSelector);
        (input || toggle).focus({ preventScroll: true });
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || !(event.target instanceof Element)) return;

        const disclosure = event.target.closest(`${disclosureSelector}[open]`);
        if (!disclosure) return;

        event.preventDefault();
        event.stopPropagation();
        disclosure.open = false;
        disclosure.querySelector('summary').focus({ preventScroll: true });
    }, true);

    // A search can refresh the current screen while the user is still typing.
    document.addEventListener('ancore:content-unloading', () => {
        const input = document.activeElement;
        searchFocus = input?.matches(`${disclosureSelector}[open] ${inputSelector}`) ? {
            path: pagePath,
            placeholder: input.placeholder,
            start: input.selectionStart,
            end: input.selectionEnd
        } : null;
    }, true);

    document.addEventListener('ancore:content-loaded', () => {
        pagePath = location.pathname;
        const previous = searchFocus;
        searchFocus = null;
        if (previous?.path !== pagePath) return;

        const input = Array.from(document.querySelectorAll(inputSelector))
            .find(field => field.placeholder === previous.placeholder);
        if (!input) return;

        input.closest(disclosureSelector).open = true;
        input.focus({ preventScroll: true });
        if (previous.start !== null && previous.end !== null) {
            input.setSelectionRange(previous.start, previous.end);
        }
    });
})();
