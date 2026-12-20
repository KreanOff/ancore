(function () {
    if (window.ancoreWorkLoaded) return;
    window.ancoreWorkLoaded = true;
    let controller, boardArrival, taskQueryArrival;

    function syncToolbarCount(toolbar, count) {
        const label = toolbar.querySelector('[data-toolbar-selection-count]');
        label.querySelector('[data-toolbar-list-count-value]').textContent = count;
        label.hidden = count === 0;
    }

    function setSelectionLink(link, url) {
        if (!link) return;
        if (url) link.href = url;
        else link.removeAttribute('href');
        link.setAttribute('aria-disabled', String(!url));
    }

    function bindTaskQueryPopup(details, panel, titleId, restore, prepareOpen, signal) {
        const trigger = details.querySelector('summary');
        const layer = window.AncoreDropdownLayer;
        let open = false;
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-labelledby', titleId);
        trigger.setAttribute('aria-haspopup', 'dialog');
        trigger.setAttribute('aria-controls', panel.id);

        function synchronize(arrival) {
            trigger.setAttribute('aria-expanded', String(details.open));
            if (details.open === open) return;
            open = details.open;
            if (!open) {
                layer?.hide(panel);
                return;
            }
            const focus = prepareOpen(arrival);
            layer?.open(panel, trigger, () => { details.open = false; });
            focus?.focus({ preventScroll: true });
        }

        details.addEventListener('toggle', () => synchronize(), { signal });
        details.addEventListener('keydown', event => {
            if (event.key === 'Enter' && event.target.matches('input[type="search"]')) {
                event.preventDefault();
                return;
            }
            if (event.key === 'Escape' && details.open) {
                event.preventDefault();
                details.open = false;
                trigger.focus({ preventScroll: true });
                return;
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            const button = event.target.closest('button');
            const list = button?.closest('.tasks-project-filter-field-list, .tasks-project-filter-choice-list');
            if (!list) return;
            const visible = [...list.querySelectorAll('button:not([hidden])')];
            const index = visible.indexOf(button);
            const step = event.key === 'ArrowDown' ? 1 : -1;
            const next = event.key === 'Home' ? 0
                : event.key === 'End' ? visible.length - 1
                    : (index + step + visible.length) % visible.length;
            event.preventDefault();
            visible[next]?.focus();
        }, { signal });
        signal.addEventListener('abort', () => layer?.hide(panel), { once: true });
        if (restore) details.open = restore.open;
        synchronize(restore);
        if (restore?.focus === 'trigger' && !details.open) trigger.focus({ preventScroll: true });
    }

    function initTaskQueries(page, signal) {
        const content = page.querySelector('.work-content--items');
        if (!content) return;
        const arrival = taskQueryArrival;
        taskQueryArrival = null;
        const panels = {};
        let request, desiredUrl;

        async function refresh(source, change) {
            request?.abort();
            const active = new AbortController();
            request = active;
            const requestSignal = AbortSignal.any([signal, active.signal, AbortSignal.timeout(20000)]);
            const url = new URL(desiredUrl || location.href);
            url.searchParams.delete('page');
            url.searchParams.delete('timeline_limit');
            [...url.searchParams.keys()].filter(key => /^(?:list_limit_|backlog_limit_|board_limit_|backlog_page_)/.test(key))
                .forEach(key => url.searchParams.delete(key));
            change(url.searchParams);
            desiredUrl = url;
            Object.values(panels).forEach(({ status }) => { status.hidden = true; });
            try {
                const response = await fetch(url.href, { credentials: 'same-origin', signal: requestSignal });
                const html = await response.text();
                requestSignal.throwIfAborted();
                const nextDocument = new DOMParser().parseFromString(html, 'text/html');
                const nextContent = nextDocument.querySelector('[data-work-page] .work-content--items');
                const form = content.querySelector('.space-task-filter__apply')?.form;
                const nextForm = nextContent?.querySelector('.space-task-filter__apply')?.form;
                if (!response.ok || response.redirected || !nextForm) {
                    throw new Error('Nie udało się odświeżyć wyników.');
                }
                for (const name of ['q', 'report_period', 'report_sprint']) {
                    const input = form?.elements.namedItem(name);
                    const nextInput = nextForm.elements.namedItem(name);
                    if (input && nextInput) nextInput.value = input.value;
                }
                taskQueryArrival = Object.fromEntries(Object.entries(panels).map(([key, { capture }]) => [key, capture()]));
                const bootstrap = document.getElementById('ancore-page-data');
                const nextBootstrap = nextDocument.getElementById('ancore-page-data');
                if (bootstrap && nextBootstrap) bootstrap.textContent = nextBootstrap.textContent;
                content.replaceWith(nextContent);
                if (window.AncoreApp?.setLocation) window.AncoreApp.setLocation(url.href, false);
                else window.history.replaceState(window.history.state, '', url.href);
                window.AncoreIcons?.render(nextContent);
                document.dispatchEvent(new CustomEvent('ancore:content-loaded', { detail: { url: url.href } }));
            } catch (error) {
                if (signal.aborted || request !== active || error.name === 'AbortError') return;
                desiredUrl = null;
                Object.values(panels).forEach(({ reset }) => reset());
                panels[source].status.hidden = false;
            }
        }

        const query = { arrival, panels, refresh };
        initTaskFilters(content.querySelector('[data-space-task-filters]'), query, signal);
        initTaskSort(content.querySelector('[data-space-task-sort]'), query, signal);
    }

    function initTaskFilters(details, query, signal) {
        if (!details) return;
        const trigger = details.querySelector('summary');
        const panel = details.querySelector('.tasks-project-query-panel');
        const native = panel.querySelector('[data-space-filter-native]');
        const fieldList = panel.querySelector('[data-space-filter-fields]');
        const optionList = panel.querySelector('[data-space-filter-options]');
        const optionPane = optionList.closest('.space-task-query__options');
        const optionSearch = panel.querySelector('[data-space-filter-search="options"]');
        const optionHeader = panel.querySelector('[data-space-filter-options-header]');
        const optionTitle = optionHeader.querySelector('strong');
        const apply = panel.querySelector('.space-task-filter__apply');
        const clear = panel.querySelector('.tasks-project-query-panel__clear');
        const status = panel.querySelector('[data-space-query-status]');
        const form = apply.form;
        const summary = form.elements.namedItem('summary');
        const back = panel.querySelector('.space-task-query__back');
        let current;
        let keepSummary = Boolean(summary?.value);

        const element = (tag, text, className) => {
            const node = document.createElement(tag);
            if (text) node.textContent = text;
            if (className) node.className = className;
            return node;
        };
        const icon = name => {
            const node = element('i');
            node.dataset.icon = name;
            node.setAttribute('aria-hidden', 'true');
            return node;
        };
        const optionEmpty = element('p', 'Brak pasujących opcji', 'tasks-project-filter-menu-empty');
        optionEmpty.setAttribute('role', 'status');
        const normalized = value => value.trim().toLocaleLowerCase('pl');

        const fields = [...native.querySelectorAll('select')].map(select => {
            const label = select.getAttribute('aria-label');
            const button = element('button');
            button.type = 'button';
            button.setAttribute('aria-label', `Filtr: ${label}`);
            button.setAttribute('aria-controls', optionPane.id);
            const symbol = element('span', '', 'tasks-project-query-field-icon');
            const name = element('span');
            symbol.append(icon(select.dataset.spaceFilterIcon));
            name.append(element('strong', label));
            button.append(symbol, name, icon('chevron-right'));
            const field = { select, label, button, values: new Set() };
            button.addEventListener('click', () => showField(field, true), { signal });
            return field;
        });
        if (!fields.length) return;

        function resetSelections() {
            fields.forEach(field => {
                field.values = new Set([...field.select.selectedOptions].map(option => option.value).filter(Boolean));
            });
            keepSummary = Boolean(summary?.value);
        }

        function syncSelection() {
            const active = keepSummary || fields.some(({ values }) => values.size > 0);
            clear.setAttribute('aria-disabled', String(!active));
            optionList.querySelectorAll('[data-space-filter-value]').forEach(button => {
                const value = button.dataset.spaceFilterValue;
                const checked = value ? current.values.has(value) : current.values.size === 0;
                button.setAttribute('aria-checked', String(checked));
                button.classList.toggle('is-active', checked);
            });
        }

        function capturePanel() {
            const focus = document.activeElement;
            return {
                open: details.open,
                field: current?.select.name,
                search: optionSearch.value,
                scroll: optionList.scrollTop,
                options: optionPane.hasAttribute('data-space-query-show-options'),
                focus: focus === trigger ? 'trigger' : focus === optionSearch ? 'search' : focus === clear ? 'clear'
                    : focus === back ? 'back' : null,
                focusField: fields.find(({ button }) => button === focus)?.select.name,
                focusValue: (focus instanceof HTMLElement && optionList.contains(focus)) ? focus.dataset.spaceFilterValue : undefined,
            };
        }

        function refreshResults() {
            void query.refresh('filter', params => {
                fields.forEach(({ select, values }) => {
                    params.delete(select.name);
                    values.forEach(value => params.append(select.name, value));
                });
                if (!keepSummary) params.delete('summary');
            });
        }

        function searchOptions() {
            const term = normalized(optionSearch.value);
            const options = [...optionList.querySelectorAll('button')];
            options.forEach(option => { option.hidden = !normalized(option.textContent).includes(term); });
            optionEmpty.hidden = options.some(option => !option.hidden);
            optionList.scrollTop = 0;
        }

        function showField(field, explicit = false) {
            current = field;
            fields.forEach(({ button }) => {
                const active = button === field.button;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-pressed', String(active));
            });
            optionTitle.textContent = field.label;
            optionSearch.placeholder = field.select.dataset.spaceFilterPlaceholder;
            optionSearch.setAttribute('aria-label', optionSearch.placeholder);
            optionSearch.value = '';
            const options = [...field.select.options].filter(option => !option.hidden).map(option => {
                const button = element('button', '', 'tasks-project-filter-choice');
                button.type = 'button';
                button.dataset.spaceFilterValue = option.value;
                button.setAttribute('role', 'checkbox');
                const indicator = element('span', '', 'space-task-query__indicator');
                indicator.setAttribute('aria-hidden', 'true');
                const previewId = option.dataset.ancoreOptionPreview;
                const preview = previewId ? document.getElementById(previewId)?.content : null;
                const badge = preview?.querySelector('.tasks-status-badge');
                const title = badge ? badge.cloneNode(true) : element('span');
                if (!badge) {
                    if (preview?.firstElementChild) title.append(preview.firstElementChild.cloneNode(true));
                    title.append(element('span', option.label));
                }
                button.append(indicator, title);
                return button;
            });
            optionList.replaceChildren(...options, optionEmpty);
            syncSelection();
            searchOptions();
            window.AncoreIcons?.render(optionList);
            optionPane.toggleAttribute('data-space-query-show-options', explicit);
            if (explicit) optionSearch.focus({ preventScroll: true });
        }

        function prepareOpen(restore) {
            showField(fields.find(({ select }) => select.name === restore?.field)
                || fields.find(({ values }) => values.size > 0) || fields[0]);
            if (restore) {
                optionPane.toggleAttribute('data-space-query-show-options', restore.options);
                optionSearch.value = restore.search;
                searchOptions();
                optionList.scrollTop = restore.scroll;
            }
            const initialControl = optionSearch.getClientRects().length ? optionSearch : current.button;
            if (!restore) return initialControl;
            const targets = { trigger, search: optionSearch, clear, back };
            const option = [...optionList.querySelectorAll('button')].find(button => button.dataset.spaceFilterValue === restore.focusValue);
            const field = fields.find(({ select }) => select.name === restore.focusField)?.button;
            return targets[restore.focus] || option || field;
        }

        resetSelections();
        fieldList.replaceChildren(...fields.map(({ button }) => button));
        native.hidden = true;
        apply.hidden = true;
        [fieldList, optionList, optionHeader, optionSearch.parentElement, clear]
            .forEach(node => { node.hidden = false; });
        panel.classList.add('space-task-query', 'space-task-filter');
        clear.setAttribute('role', 'button');
        window.AncoreIcons?.render(fieldList);
        back.addEventListener('click', () => {
            optionPane.removeAttribute('data-space-query-show-options');
            current.button.focus({ preventScroll: true });
        }, { signal });
        optionSearch.addEventListener('input', searchOptions, { signal });
        clear.addEventListener('click', event => {
            event.preventDefault();
            if (clear.getAttribute('aria-disabled') === 'true') return;
            fields.forEach(({ values }) => values.clear());
            keepSummary = false;
            syncSelection();
            refreshResults();
        }, { signal });
        clear.addEventListener('keydown', event => {
            if (event.key !== ' ') return;
            event.preventDefault();
            clear.click();
        }, { signal });
        optionList.addEventListener('click', event => {
            const option = event.target.closest('[data-space-filter-value]');
            if (!option) return;
            const value = option.dataset.spaceFilterValue;
            if (!value && current.values.size === 0) return;
            if (!value) current.values.clear();
            else if (!current.values.delete(value)) current.values.add(value);
            syncSelection();
            refreshResults();
        }, { signal });
        query.panels.filter = {
            status, capture: capturePanel,
            reset() { resetSelections(); syncSelection(); },
        };
        bindTaskQueryPopup(details, panel, 'space-item-filter-title', query.arrival?.filter, prepareOpen, signal);
    }

    function initTaskSort(details, query, signal) {
        if (!details) return;
        const trigger = details.querySelector('summary');
        const panel = details.querySelector('.tasks-project-query-panel');
        const fieldsPane = panel.querySelector('.space-task-query__fields');
        const fieldList = fieldsPane.querySelector('.tasks-project-filter-field-list');
        const options = panel.querySelector('.space-task-query__options');
        const search = panel.querySelector('[data-space-sort-search]');
        const empty = panel.querySelector('[data-space-sort-empty]');
        const back = panel.querySelector('.space-task-query__back');
        const clear = panel.querySelector('.tasks-project-query-panel__clear');
        const status = panel.querySelector('[data-space-query-status]');
        const fields = [...panel.querySelectorAll('[data-space-sort-field]')];
        const directions = [...panel.querySelectorAll('[data-space-sort-direction]')];
        const controls = { trigger, search, clear, back };
        const initialField = details.dataset.spaceSortFieldCurrent;
        const initialDirection = details.dataset.spaceSortDirectionCurrent;
        const defaultSort = details.dataset.spaceSortDefault;
        const separator = defaultSort.lastIndexOf('_');
        const defaultField = defaultSort.slice(0, separator);
        const defaultDirection = defaultSort.slice(separator + 1);
        let field = initialField;
        let direction = initialDirection;

        function searchFields() {
            const term = search.value.trim().toLocaleLowerCase('pl');
            fields.forEach(button => { button.hidden = !button.textContent.toLocaleLowerCase('pl').includes(term); });
            empty.hidden = fields.some(button => !button.hidden);
        }

        function syncSort() {
            fields.forEach(button => {
                const checked = button.dataset.spaceSortField === field;
                button.setAttribute('aria-checked', String(checked));
                button.classList.toggle('is-active', checked);
            });
            directions.forEach(button => {
                const checked = button.dataset.spaceSortDirection === direction;
                button.setAttribute('aria-checked', String(checked));
                button.classList.toggle('is-active', checked);
            });
            clear.setAttribute('aria-disabled', String(field === defaultField && direction === defaultDirection));
        }

        function focusField() {
            const selected = fields.find(button => button.dataset.spaceSortField === field && !button.hidden) || search;
            selected.focus({ preventScroll: true });
        }

        function applySort() {
            syncSort();
            void query.refresh('sort', params => params.set('sort', `${field}_${direction}`));
        }

        query.panels.sort = {
            status,
            capture() {
                const focus = document.activeElement;
                return {
                    open: details.open,
                    options: options.hasAttribute('data-space-query-show-options'),
                    search: search.value,
                    scroll: fieldList.scrollTop,
                    focus: Object.keys(controls).find(key => controls[key] === focus),
                    field: fields.find(button => button === focus)?.dataset.spaceSortField,
                    direction: directions.find(button => button === focus)?.dataset.spaceSortDirection,
                };
            },
            reset() {
                field = initialField;
                direction = initialDirection;
                syncSort();
            },
        };

        panel.classList.add('space-task-query', 'space-task-sort');
        panel.querySelector('[data-space-sort-native]').hidden = true;
        fieldsPane.hidden = false;
        options.hidden = false;
        clear.setAttribute('role', 'button');
        syncSort();
        search.addEventListener('input', searchFields, { signal });
        fields.forEach(button => button.addEventListener('click', () => {
            options.setAttribute('data-space-query-show-options', '');
            if (field !== button.dataset.spaceSortField) {
                field = button.dataset.spaceSortField;
                applySort();
            }
            if (!button.getClientRects().length) {
                directions.find(item => item.dataset.spaceSortDirection === direction)?.focus({ preventScroll: true });
            }
        }, { signal }));
        directions.forEach(button => button.addEventListener('click', () => {
            if (direction === button.dataset.spaceSortDirection) return;
            direction = button.dataset.spaceSortDirection;
            applySort();
        }, { signal }));
        clear.addEventListener('click', event => {
            event.preventDefault();
            if (clear.getAttribute('aria-disabled') === 'true') return;
            field = defaultField;
            direction = defaultDirection;
            syncSort();
            void query.refresh('sort', params => params.delete('sort'));
        }, { signal });
        clear.addEventListener('keydown', event => {
            if (event.key !== ' ') return;
            event.preventDefault();
            clear.click();
        }, { signal });
        back.addEventListener('click', () => {
            options.removeAttribute('data-space-query-show-options');
            focusField();
        }, { signal });

        bindTaskQueryPopup(details, panel, 'space-item-sort-title', query.arrival?.sort, restore => {
            options.toggleAttribute('data-space-query-show-options', Boolean(restore?.options));
            search.value = restore?.search || '';
            searchFields();
            fieldList.scrollTop = restore?.scroll || 0;
            if (!restore) return search;
            return controls[restore.focus]
                || fields.find(button => button.dataset.spaceSortField === restore.field)
                || directions.find(button => button.dataset.spaceSortDirection === restore.direction);
        }, signal);
    }

    function initListSelection(page, toolbar, signal) {
        if (!toolbar) return;
        const edit = toolbar.querySelector('[data-space-selection-edit]');
        const remove = toolbar.querySelector('[data-space-selection-delete]');
        const removeForm = toolbar.querySelector('[data-space-selection-delete-form]');
        const removeButton = removeForm?.querySelector('button[type="submit"]');
        const all = page.querySelector('[data-space-selection-all]');
        const rows = [...page.querySelectorAll('[data-space-selection-edit-url]')]
            .map(row => ({ row, box: row.querySelector('.tasks-row-checkbox') }));
        const available = ({ row, box }) => box && !box.disabled && !row.hidden;
        let current;

        function sync() {
            const visible = rows.filter(available);
            const selected = visible.filter(({ box }) => box.checked);
            rows.forEach(({ row, box }) => row.classList.toggle('checked', available({ row, box }) && box.checked));
            if (all) {
                all.checked = selected.length > 0 && selected.length === visible.length;
                all.indeterminate = selected.length > 0 && selected.length < visible.length;
                all.disabled = visible.length === 0;
            }
            current = selected.length === 1 ? selected[0].row : null;
            const deleteUrl = current?.dataset.spaceSelectionDeleteUrl;
            syncToolbarCount(toolbar, selected.length);
            setSelectionLink(edit, current?.dataset.spaceSelectionEditUrl);
            setSelectionLink(remove, deleteUrl);
            if (removeForm) {
                removeButton.disabled = !deleteUrl;
                if (deleteUrl) removeForm.action = deleteUrl;
                else removeForm.removeAttribute('action');
            }
        }

        all?.addEventListener('change', () => rows.filter(available).forEach(({ box }) => { box.checked = all.checked; }), { signal });
        page.addEventListener('change', sync, { signal });
        removeForm?.addEventListener('submit', event => {
            event.preventDefault();
            const url = current?.dataset.spaceSelectionDeleteUrl;
            if (!url) return;
            window.showConfirmModal({
                title: 'Usuń zadanie',
                messageText: `Usunąć zadanie „${current.dataset.spaceSelectionName}” razem z jego podzadaniami?`,
                confirmText: 'Usuń',
                cancelText: 'Anuluj',
                onConfirm: () => {
                    if (signal.aborted) return;
                    removeForm.action = url;
                    removeForm.submit();
                },
            });
        }, { signal });
        sync();
        return sync;
    }

    function initConfigurationList(page, signal) {
        const toolbar = page.querySelector('[data-space-configuration-toolbar]');
        if (!toolbar) return;
        const section = toolbar.closest('[data-configuration-section]');
        const syncSelection = initListSelection(section, toolbar, signal);
        const list = section.querySelector('[data-space-configuration-rows]');
        const rows = [...list.querySelectorAll('[data-space-selection-edit-url]')];
        const boxes = rows.map(row => row.querySelector('.tasks-row-checkbox'));
        const empty = section.querySelector('[data-space-configuration-empty]');
        const filter = toolbar.querySelector('[data-space-configuration-filter]');
        const fields = [...filter.querySelectorAll('[data-space-configuration-filter-key]')];
        const search = toolbar.querySelector('[data-space-configuration-search]');
        const sort = toolbar.querySelector('[data-space-configuration-sort]');
        const options = [...sort.querySelectorAll('[data-space-configuration-order]')];
        const cellValue = (row, key) => row.querySelector(`[data-column="${key}"]`)?.title || '';
        const matches = (text, query) => text.toLocaleLowerCase('pl').includes(query);

        function filterRows() {
            const query = search.value.trim().toLocaleLowerCase('pl');
            const active = fields.filter(field => field.value);
            rows.forEach((row, index) => {
                row.hidden = !matches(row.textContent, query) || !active.every(field =>
                    cellValue(row, field.dataset.spaceConfigurationFilterKey) === field.value);
                boxes[index].checked = false;
            });
            const count = rows.filter(row => !row.hidden).length;
            toolbar.querySelector('.app-toolbar__list-count [data-toolbar-list-count-value]').textContent = count;
            empty.hidden = count > 0 || rows.length === 0;
            filter.querySelector('summary').classList.toggle('is-active', active.length > 0);
            syncSelection();
        }

        const fallback = section.querySelector('.space-settings-table-fallback');
        if (fallback) fallback.hidden = true;
        filter.addEventListener('change', filterRows, { signal });
        search.addEventListener('input', filterRows, { signal });
        sort.addEventListener('click', event => {
            const option = event.target.closest('[data-space-configuration-order]');
            if (!option) return;
            const { spaceConfigurationOrder: key, spaceConfigurationDirection: direction } = option.dataset;
            const ordered = key ? [...rows].sort((a, b) => Number(direction) *
                cellValue(a, key).localeCompare(cellValue(b, key), 'pl', { numeric: true })) : rows;
            list.append(...ordered);
            options.forEach(button => {
                button.classList.toggle('is-active', button === option);
                button.setAttribute('aria-pressed', String(button === option));
            });
            sort.querySelector('.tasks-project-sort-current').textContent = option.textContent.trim();
            sort.open = false;
            sort.querySelector('summary').focus();
        }, { signal });
    }

    function initTaskAttachmentUpload(page, signal) {
        const form = page.querySelector('[data-space-task-attachment-form]');
        if (!form) return;
        const upload = form.elements.files;
        const choose = form.querySelector('[data-space-task-choose-files]');
        const status = form.querySelector('[data-space-task-upload-status]');
        const errorBox = page.querySelector('[data-space-task-upload-error]');
        const errorMessage = errorBox.querySelector('[data-space-task-upload-message]');
        const retry = errorBox.querySelector('[data-space-task-retry-upload]');
        const attachments = page.querySelector('[data-space-task-attachments]');
        let pending;

        upload.hidden = true;
        form.querySelector('[data-space-task-submit-files]').hidden = true;
        choose.hidden = false;
        choose.addEventListener('click', () => upload.click(), { signal });

        async function send() {
            if (pending || !upload.files.length) return;
            errorBox.hidden = true;
            choose.disabled = true;
            status.textContent = 'Dodawanie załączników…';
            pending = (async () => {
                try {
                    const response = await fetch(window.location.href, {
                        method: 'POST',
                        body: new FormData(form),
                        credentials: 'same-origin',
                        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
                        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
                    });
                    const payload = await response.json();
                    if (!response.ok || payload.status !== 'success') {
                        throw new Error(payload.message || 'Nie udało się dodać załączników.');
                    }
                    if (signal.aborted) return;
                    form.reset();
                    attachments.innerHTML = payload.attachments_html;
                    window.AncoreIcons?.render(attachments);
                    if (payload.activity_html) {
                        page.dispatchEvent(new CustomEvent('ancore:task-history-added', { detail: payload.activity_html }));
                    }
                    status.textContent = 'Dodano załączniki.';
                } catch (error) {
                    if (signal.aborted) return;
                    status.textContent = '';
                    errorMessage.textContent = error instanceof SyntaxError
                        ? 'Nie udało się dodać załączników.'
                        : error.message;
                    errorBox.hidden = false;
                } finally {
                    choose.disabled = false;
                    pending = undefined;
                }
            })();
        }

        upload.addEventListener('change', send, { signal });
        retry.addEventListener('click', send, { signal });
        document.addEventListener('ancore:before-navigate', event => {
            if (pending) event.detail.waitUntil(pending);
        }, { signal });
        window.addEventListener('beforeunload', event => {
            if (pending) event.preventDefault();
        }, { signal });
    }

    function initTaskDetail(page, signal) {
        if (!page.matches('.work-task-page')) return;
        initTaskAttachmentUpload(page, signal);
        const toolbar = page.querySelector('.tasks-subtasks-toolbar');
        if (!toolbar) return;
        const selectionActions = toolbar.querySelector('[data-space-subtasks-selection-actions]');
        const editSubtask = toolbar.querySelector('[data-space-subtasks-edit]');
        const filter = toolbar.querySelector('[data-space-subtasks-filter]');
        const search = toolbar.querySelector('[data-space-subtasks-search]');
        const empty = page.querySelector('[data-space-subtasks-empty]');
        const sort = toolbar.querySelector('[data-space-subtasks-sort]');
        const lists = [...page.querySelectorAll('.tasks-subtasks-board .tasks-issue-list')];
        const originalRows = lists.map(list => [...list.children]);
        const sortOptions = sort?.querySelectorAll('[data-space-subtasks-order]');
        const checkedSubtasks = () => [...page.querySelectorAll('.tasks-subtasks-board .tasks-row-checkbox:checked:enabled')];

        function updateSubtaskSelection() {
            if (!selectionActions) return;
            const checked = checkedSubtasks();
            const count = checked.length;
            const editUrl = count === 1
                ? checked[0].closest('.tasks-issue-row').querySelector('.tasks-row-title[data-work-open]')?.getAttribute('href')
                : null;
            setSelectionLink(editSubtask, editUrl);
            syncToolbarCount(toolbar, count);
            selectionActions.hidden = count === 0;
        }
        function filterSubtasks() {
            const query = search.value.trim().toLocaleLowerCase('pl');
            let count = 0;
            lists.forEach((list, index) => {
                const group = list.closest('[data-space-subtasks-status]');
                const matchesStatus = !filter.value || group.dataset.spaceSubtasksStatus === filter.value;
                let groupCount = 0;
                originalRows[index].forEach(row => {
                    const checkbox = row.querySelector('.tasks-row-checkbox');
                    const key = row.querySelector('.work-item-key').textContent.trim();
                    const title = row.querySelector('.tasks-row-title-text').textContent.trim();
                    row.hidden = !matchesStatus || !`${key} ${title}`.toLocaleLowerCase('pl').includes(query);
                    checkbox.checked = false;
                    row.classList.remove('checked');
                    if (!row.hidden) groupCount += 1;
                });
                group.hidden = groupCount === 0;
                group.querySelector('.tasks-rail-count').textContent = groupCount;
                count += groupCount;
            });
            toolbar.querySelector('.app-toolbar__list-count [data-toolbar-list-count-value]').textContent = count;
            empty.hidden = count > 0 || lists.length === 0;
            filter.closest('details').querySelector('summary').classList.toggle('is-active', Boolean(filter.value));
            updateSubtaskSelection();
        }
        filter?.addEventListener('change', filterSubtasks, { signal });
        search?.addEventListener('input', filterSubtasks, { signal });
        page.addEventListener('change', event => {
            if (event.target.matches('.tasks-subtasks-board .tasks-row-checkbox')) {
                event.target.closest('.tasks-issue-row').classList.toggle('checked', event.target.checked);
                updateSubtaskSelection();
            }
        }, { signal });
        updateSubtaskSelection();
        sort?.addEventListener('click', event => {
            const option = event.target.closest('[data-space-subtasks-order]');
            if (!option) return;
            const order = option.dataset.spaceSubtasksOrder;
            lists.forEach((list, index) => {
                const initial = originalRows[index];
                const rows = order === 'default' ? initial : [...initial].sort((a, b) => {
                    const titleA = a.querySelector('.tasks-row-title').textContent.trim();
                    const titleB = b.querySelector('.tasks-row-title').textContent.trim();
                    return (order === 'asc' ? 1 : -1) * titleA.localeCompare(titleB, 'pl', { numeric: true });
                });
                list.append(...rows);
            });
            sortOptions.forEach(button => {
                button.classList.toggle('is-active', button === option);
                button.setAttribute('aria-pressed', String(button === option));
            });
            sort.querySelector('.tasks-project-sort-current').textContent = option.textContent.trim();
            sort.open = false;
            sort.querySelector('summary').focus();
        }, { signal });
        document.querySelector('.work-task-sidebar')?.addEventListener('click', async event => {
            const copy = event.target.closest('[data-space-task-copy]');
            if (!copy) return;
            try {
                await navigator.clipboard.writeText(copy.dataset.spaceTaskCopy);
                window.showNotification?.('Skopiowano ID zadania.', 'success');
            } catch (error) {
                window.showNotification?.('Nie udało się skopiować ID zadania.', 'error');
            }
        }, { signal });
        page.addEventListener('ancore:task-history-added', event => {
            const feed = page.querySelector('[data-activity-feed="history"]');
            feed.querySelector('[data-activity-empty-initial]')?.remove();
            feed.insertAdjacentHTML('afterbegin', event.detail || '');
            window.AncoreIcons?.render(feed);
        }, { signal });
        const subtaskModal = document.getElementById('space-subtask-modal');
        let background = [];
        function openSubtask() {
            for (let node = subtaskModal; node && node !== document.body; node = node.parentElement) {
                [...node.parentElement.children].forEach(sibling => {
                    if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) { sibling.inert = true; background.push(sibling); }
                });
            }
            window.AncoreTaskModals.open(subtaskModal, subtaskModal.querySelector('[name="subtask-title"]'));
        }
        function restoreBackground() { background.forEach(node => { node.inert = false; }); background = []; }
        subtaskModal?.addEventListener('ancore:task-modal-closed', restoreBackground, { signal });
        signal.addEventListener('abort', restoreBackground, { once: true });
        page.addEventListener('click', event => {
            if (event.target.closest('[data-space-subtask-open]')) openSubtask();
            if (event.target.closest('[data-space-subtasks-delete]')) {
                const selected = checkedSubtasks().map(input => input.value);
                if (!selected.length) return;
                window.showConfirmModal({ title: 'Usuń podzadania', message: `Czy na pewno chcesz usunąć zaznaczone podzadania (${selected.length})?`, confirmText: 'Usuń', onConfirm: () => {
                    const post = document.createElement('form'); post.method = 'post';
                    const params = [['csrfmiddlewaretoken', subtaskModal.querySelector('[name=csrfmiddlewaretoken]').value], ['action', 'delete_subtasks'], ...selected.map(id => ['subtask_ids', id])];
                    params.forEach(([name, value]) => { const input = document.createElement('input'); input.type = 'hidden'; input.name = name; input.value = value; post.append(input); });
                    document.body.append(post); post.submit();
                } });
            }
        }, { signal });
        if (subtaskModal?.classList.contains('is-open')) openSubtask();
    }

    function init() {
        controller?.abort();
        if (boardArrival && boardArrival.url !== window.location.href) boardArrival = null;
        controller = new AbortController();
        const active = controller;
        const { signal } = active;
        const page = document.querySelector('[data-work-page]');
        if (!page) return;
        const reactHost = page.closest('[data-react-root="page"]');
        if (reactHost) {
            const mount = new MutationObserver(() => { if (!page.isConnected) active.abort(); });
            mount.observe(reactHost, { childList: true });
            mount.observe(reactHost.parentNode, { childList: true });
            signal.addEventListener('abort', () => mount.disconnect(), { once: true });
        }
        initTaskQueries(page, signal);
        initConfigurationList(page, signal);
        const host = document.querySelector('[data-work-modal-host]');
        if (!host) return;
        initTaskDetail(page, signal);
        const syncListSelection = initListSelection(page, page.querySelector('[data-space-directory-toolbar], [data-space-list-toolbar]'), signal);
        let pending = false, discard = false, initial = '', previousFocus, background = [], previewUrl;
        const modal = () => host.querySelector('[data-work-modal]');
        const values = () => JSON.stringify([...new FormData(host.querySelector('form'))].map(([key, value]) => [key, value instanceof File ? (value.name ? [value.name, value.size, value.lastModified] : null) : value]));
        const dirty = () => modal() && values() !== initial;
        const restore = () => { background.forEach(element => { element.inert = false; }); background = []; };
        const clearPreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null; };
        function inertBackground() {
            for (let node = host; node && node !== document.body; node = node.parentElement) {
                [...node.parentElement.children].forEach(sibling => {
                    if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
                        sibling.inert = true; background.push(sibling);
                    }
                });
            }
        }
        async function request(url, options = {}, header = 'X-Work-Modal') {
            const response = await fetch(url, { ...options, credentials: 'same-origin', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), headers: { [header]: 'true' } });
            if (response.redirected || (!response.ok && response.status !== 400)) throw new Error('Nie udało się zapisać zmian. Odśwież stronę i spróbuj ponownie.');
            return response.json();
        }
        async function navigate(url) {
            if (!await window.AncoreApp?.navigate(url, { replace: true })) window.location.href = url;
        }
        function configureWizard() {
            const wizard = host.querySelector('[data-space-wizard]');
            if (!wizard) return;
            const kind = wizard.querySelector('[name=kind]'), template = wizard.querySelector('[name=template]');
            const picker = wizard.querySelector('[data-space-template-picker]');
            const details = wizard.querySelector('[data-space-details]');
            const fields = wizard.querySelector('[data-space-fields]');
            const submit = wizard.querySelector('[data-space-create]');
            const cards = [...picker.querySelectorAll('[data-space-template]')];
            const name = fields.querySelector('[name=name]');
            function showDetails(show, focus = false) {
                picker.hidden = show; details.hidden = !show;
                fields.disabled = !show; submit.hidden = !show;
                window.AncoreCustomSelect?.refresh(host);
                if (focus) {
                    wizard.querySelector('.tasks-modal__body').scrollTop = 0;
                    (show ? name : cards.find(card => card.dataset.spaceTemplate === template.value) || cards[0])?.focus();
                }
            }
            function selectTemplate(card, focus = false) {
                template.value = card.dataset.spaceTemplate; kind.value = card.dataset.spaceKind;
                cards.forEach(option => option.setAttribute('aria-pressed', String(option === card)));
                const art = wizard.querySelector('[data-space-selected-art]');
                art.src = card.querySelector('img').src; art.hidden = false;
                wizard.querySelector('[data-space-selected-label]').textContent = card.querySelector('[data-space-template-label]').textContent;
                wizard.querySelector('[data-space-selected-kind]').textContent = card.querySelector('.work-caption').textContent;
                showDetails(true, focus);
            }
            const selected = cards.find(card => card.dataset.spaceTemplate === template.value);
            if (selected) selectTemplate(selected);
            else showDetails(false);
            picker.addEventListener('click', event => {
                const card = event.target.closest('[data-space-template]');
                if (card && !pending) selectTemplate(card, true);
            }, { signal });
            wizard.querySelector('[data-space-change-template]').addEventListener('click', () => {
                if (!pending) showDetails(false, true);
            }, { signal });
            const management = host.querySelector('[name=management]'), config = host.querySelector('[name=configuration]');
            const sync = () => { if (management && config) { config.disabled = management.value !== 'company'; if (config.disabled) config.value = ''; window.AncoreCustomSelect?.refresh(host); } };
            management?.addEventListener('change', sync, { signal }); sync();
        }
        function configureAvatarPicker() {
            const picker = host.querySelector('[data-space-avatar-picker]');
            if (!picker) return;
            const file = picker.querySelector('[data-space-avatar-file]');
            const preview = picker.querySelector('[data-space-avatar-preview]');
            const filename = picker.querySelector('[data-space-avatar-filename]');
            const error = picker.querySelector('[data-space-avatar-upload-error]');
            const drop = picker.querySelector('[data-space-avatar-drop]');
            file.setAttribute('aria-describedby', 'space-avatar-upload-help');
            function updateFile() {
                const selected = file.files[0];
                if (!selected) return;
                error.hidden = true;
                if (selected.size > 5 * 1024 * 1024 || !/\.(png|jpe?g|webp)$/i.test(selected.name)) {
                    error.textContent = 'Wybierz obraz PNG, JPG lub WebP o rozmiarze do 5 MB.';
                    error.hidden = false; file.value = ''; return;
                }
                clearPreview();
                previewUrl = URL.createObjectURL(selected);
                const img = document.createElement('img');
                img.src = previewUrl; img.alt = 'Podgląd własnego awatara';
                preview.replaceChildren(img); preview.hidden = false;
                filename.textContent = selected.name;
                picker.querySelector('[name=avatar][value=upload]').checked = true;
            }
            file.addEventListener('change', updateFile, { signal });
            picker.addEventListener('change', event => {
                if (event.target.name === 'avatar' && event.target.value !== 'upload') {
                    file.value = ''; filename.textContent = ''; error.hidden = true;
                    // Keep a saved photo available until the new selection is saved.
                    clearPreview();
                    const savedPreview = picker.dataset.savedPreview;
                    if (savedPreview) { preview.querySelector('img').src = savedPreview; preview.hidden = false; }
                    else { preview.replaceChildren(); preview.hidden = true; }
                }
            }, { signal });
            picker.dataset.savedPreview = preview.querySelector('img')?.getAttribute('src') || '';
            drop.addEventListener('dragover', event => { event.preventDefault(); if (!pending) drop.classList.add('is-drag-over'); }, { signal });
            drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-drag-over'); }, { signal });
            drop.addEventListener('drop', event => {
                event.preventDefault(); drop.classList.remove('is-drag-over');
                if (pending) return;
                if (event.dataTransfer.files.length !== 1) {
                    error.textContent = 'Wybierz jeden obraz.'; error.hidden = false; return;
                }
                file.files = event.dataTransfer.files; updateFile();
            }, { signal });
            updateFile();
        }
        function display(html, preserve = false) {
            const oldFile = preserve ? host.querySelector('[data-space-avatar-file]') : null;
            clearPreview();
            restore(); host.innerHTML = html;
            if (!modal()) throw new Error('Brak formularza.');
            const newFile = host.querySelector('[data-space-avatar-file]');
            if (oldFile?.files.length && newFile) newFile.files = oldFile.files;
            configureWizard();
            configureAvatarPicker();
            if (!preserve) initial = values();
            window.AncoreIcons?.render(host);
            const focusTarget = host.querySelector('[aria-invalid=true]:not([type=hidden]):not(:disabled)')
                || host.querySelector('input:checked:not(:disabled)')
                || host.querySelector('input:not([type=hidden]):not(:disabled)')
                || host.querySelector('[data-space-template][aria-pressed=true]')
                || host.querySelector('[data-space-template]');
            window.AncoreTaskModals.open(modal(), focusTarget);
            inertBackground();
        }
        document.addEventListener('click', async event => {
            const trigger = event.target.closest('[data-work-open]');
            if (!trigger || (!page.contains(trigger) && !trigger.closest('.sidebar, [data-sidebar-collapsed-flyout]')) || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (pending || modal() || trigger.getAttribute('aria-disabled') === 'true') return;
            pending = true;
            previousFocus = trigger.closest('[data-sidebar-collapsed-flyout]')
                ? document.querySelector('[data-sidebar-group="spaces"] [data-sidebar-group-toggle]')
                : trigger.closest('[data-row-actions]')?.querySelector('[data-row-actions-toggle]') || trigger;
            trigger.setAttribute('aria-busy', 'true');
            try { const result = await request(trigger.href); if (!signal.aborted) display(result.html); }
            catch (error) { if (!signal.aborted) window.showNotification?.(error.message, 'error'); }
            finally { pending = false; trigger.removeAttribute('aria-busy'); }
        }, { signal, capture: true });
        host.addEventListener('submit', async event => {
            const form = event.target.closest('[data-work-form]');
            if (!form) return;
            event.preventDefault(); if (pending) return;
            if (form.querySelector('[data-space-template-picker]:not([hidden])')) return;
            const body = new FormData(form), buttons = [...form.querySelectorAll('button')];
            pending = true; buttons.forEach(button => { button.disabled = true; });
            const errorBox = form.querySelector('[data-work-error]'); errorBox.hidden = true;
            try {
                const result = await request(form.getAttribute('action'), { method: 'POST', body });
                if (signal.aborted) return;
                if (result.saved) { pending = false; discard = true; window.AncoreTaskModals.close(modal()); await navigate(result.url); }
                else display(result.html, true);
            } catch (error) { if (!signal.aborted) { errorBox.textContent = error.message; errorBox.hidden = false; } }
            finally { pending = false; buttons.forEach(button => { button.disabled = false; }); }
        }, { signal });
        host.addEventListener('ancore:task-modal-before-close', event => {
            if (pending) { event.preventDefault(); return; }
            if (discard || !dirty()) return;
            event.preventDefault();
            window.showConfirmModal({ title: 'Niezapisane zmiany', message: 'Zamknąć okno bez zapisania zmian?', confirmText: 'Zamknij bez zapisu', cancelText: 'Wróć do edycji', onConfirm: () => { if (!signal.aborted) { discard = true; window.AncoreTaskModals.close(modal()); } } });
        }, { signal });
        host.addEventListener('ancore:task-modal-closed', () => {
            clearPreview(); restore(); host.replaceChildren(); discard = false;
            previousFocus?.focus({ preventScroll: true });
            const directory = host.dataset.workDirectoryUrl;
            if (directory) window.history.replaceState(window.history.state, '', directory);
        }, { signal });
        document.addEventListener('ancore:before-navigate', event => { if (modal() && (pending || dirty())) { event.preventDefault(); window.AncoreTaskModals.close(modal()); } }, { signal });
        window.addEventListener('beforeunload', event => { if (dirty()) { event.preventDefault(); event.returnValue = ''; } }, { signal });
        signal.addEventListener('abort', restore, { once: true });
        signal.addEventListener('abort', clearPreview, { once: true });

        async function action(url, body) {
            if (pending) return;
            pending = true;
            try {
                const result = await request(url, { method: 'POST', body }, 'X-Work-Action');
                if (result.error) throw new Error(result.error);
                if (!signal.aborted) await navigate(window.location.href);
                return true;
            } catch (error) {
                if (!signal.aborted) window.showNotification?.(
                    ['TypeError', 'TimeoutError'].includes(error.name) ? 'Nie udało się zapisać zmian. Spróbuj ponownie.' : error.message, 'error');
            } finally { pending = false; }
            return false;
        }
        page.addEventListener('submit', event => { const form = event.target.closest('[data-work-action]'); if (form) { event.preventDefault(); action(form.getAttribute('action'), new FormData(form)); } }, { signal });
        const board = page.querySelector('[data-work-board]');
        const arrival = boardArrival;
        boardArrival = null;
        if (board) {
            let dragged, dragPreview, dropPosition, pointerPoint, scrollFrame, scrollTime, startedOnControl = false;
            const marker = document.createElement('span');
            marker.className = 'work-board-drop-marker';
            marker.setAttribute('aria-hidden', 'true');
            const status = message => { const live = document.querySelector('[data-work-page] [data-board-status]'); if (live) live.textContent = message; };
            const controls = 'button, input, select, textarea, [data-row-actions]';
            board.querySelectorAll('[data-work-card] a, [data-work-card] img').forEach(element => { element.draggable = false; });
            if (arrival?.url === window.location.href) {
                const card = [...board.querySelectorAll('[data-work-card]')].find(element =>
                    element.dataset.itemId === arrival.itemId && element.closest('[data-work-column]').dataset.workColumn === arrival.column);
                if (card) {
                    card.classList.add('is-board-arriving');
                    card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                    const timer = window.setTimeout(() => card.classList.remove('is-board-arriving'), 600);
                    signal.addEventListener('abort', () => { window.clearTimeout(timer); card.classList.remove('is-board-arriving'); }, { once: true });
                }
            }
            function moveBoardDragPreview(event) {
                if (!dragPreview || (!event.clientX && !event.clientY)) return;
                const { element, offsetX, offsetY, scale, width, height } = dragPreview;
                const left = Math.max(8, Math.min(event.clientX - offsetX, window.innerWidth - width - 8));
                const top = Math.max(8, Math.min(event.clientY - offsetY, window.innerHeight - height - 8));
                element.style.transform = `translate3d(${left / scale}px, ${top / scale}px, 0)`;
            }
            function createBoardDragPreview(card, event) {
                const bounds = card.getBoundingClientRect(), style = window.getComputedStyle(card);
                const element = card.cloneNode(true), image = document.createElement('canvas');
                element.classList.remove('is-dragging', 'is-board-arriving');
                element.classList.add('work-board-drag-preview');
                element.removeAttribute('draggable');
                element.removeAttribute('data-work-card');
                element.removeAttribute('data-item-id');
                element.removeAttribute('data-action-url');
                element.querySelectorAll('[data-row-actions-panel]').forEach(panel => panel.remove());
                [element, ...element.querySelectorAll('*')].forEach(node => {
                    ['id', 'for', 'aria-controls', 'aria-labelledby', 'popovertarget', 'data-row-actions', 'data-row-actions-toggle', 'data-work-open', 'data-work-action'].forEach(attribute => node.removeAttribute(attribute));
                });
                element.inert = true;
                element.setAttribute('aria-hidden', 'true');
                element.style.width = `${card.offsetWidth}px`;
                element.style.minHeight = `${card.offsetHeight}px`;
                element.style.font = style.font;
                element.style.color = style.color;
                element.style.setProperty('--tasks-kanban-header-radius', style.getPropertyValue('--tasks-kanban-header-radius') || '5px');
                image.width = image.height = 1;
                image.className = 'work-board-native-drag-image';
                image.setAttribute('aria-hidden', 'true');
                const scale = bounds.width / card.offsetWidth || 1;
                dragPreview = { element, image, scale, width: bounds.width, height: bounds.height, offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top };
                element.style.transformOrigin = `${dragPreview.offsetX / scale}px ${dragPreview.offsetY / scale}px`;
                moveBoardDragPreview(event);
                document.body.append(element, image);
                event.dataTransfer.setDragImage(image, 0, 0);
            }
            function clearBoardDrop() {
                board.querySelectorAll('.is-drag-over').forEach(column => column.classList.remove('is-drag-over'));
                marker.remove();
                dropPosition = null;
            }
            function positionBoardDrop(column, y) {
                if (!column || !board.contains(column) || !dragged || pending) { clearBoardDrop(); return; }
                board.querySelectorAll('.is-drag-over').forEach(target => { if (target !== column) target.classList.remove('is-drag-over'); });
                const list = column.querySelector('.tasks-kanban-column__list');
                const cards = [...list.querySelectorAll('[data-work-card]')].filter(card => card !== dragged);
                const collapsed = column.classList.contains('is-collapsed');
                const index = collapsed ? -1 : cards.findIndex(card => { const rect = card.getBoundingClientRect(); return y < rect.top + rect.height / 2; });
                const insertion = index < 0 ? cards.length : index;
                const before = cards[insertion] || null, after = cards[insertion - 1] || null;
                dropPosition = { column, before, after };
                column.classList.add('is-drag-over');
                const bounds = column.getBoundingClientRect(), listBounds = list.getBoundingClientRect();
                const scale = bounds.width / column.offsetWidth || 1;
                const gap = (parseFloat(getComputedStyle(list).rowGap) || 8) * scale;
                const header = column.querySelector('header').getBoundingClientRect();
                const top = collapsed ? header.bottom + gap / 2 : before ? before.getBoundingClientRect().top - gap / 2 : after ? after.getBoundingClientRect().bottom + gap / 2 : listBounds.top + gap / 2;
                const minimum = collapsed ? header.bottom : listBounds.top;
                const maximum = collapsed ? bounds.bottom : listBounds.bottom;
                marker.style.top = `${(Math.max(minimum + 2, Math.min(top, maximum - 2)) - bounds.top) / scale}px`;
                if (marker.parentNode !== column) column.append(marker);
            }
            function edgeSpeed(point, start, end) {
                const edge = Math.min(48, (end - start) / 4);
                if (point < start || point > end) return 0;
                return point < start + edge ? -600 * (start + edge - point) / edge : point > end - edge ? 600 * (point - end + edge) / edge : 0;
            }
            function scrollBoard(time) {
                if (!dragged) return;
                const elapsed = Math.min(time - (scrollTime || time), 32) / 1000;
                scrollTime = time;
                if (pointerPoint) {
                    const bounds = board.getBoundingClientRect();
                    if (pointerPoint.y >= bounds.top && pointerPoint.y <= bounds.bottom) board.scrollLeft += edgeSpeed(pointerPoint.x, Math.max(0, bounds.left), Math.min(innerWidth, bounds.right)) * elapsed;
                    const column = document.elementFromPoint(pointerPoint.x, pointerPoint.y)?.closest('[data-work-column]');
                    if (column && board.contains(column)) {
                        const list = column.querySelector('.tasks-kanban-column__list'), rect = list.getBoundingClientRect();
                        if (!column.classList.contains('is-collapsed')) list.scrollTop += edgeSpeed(pointerPoint.y, rect.top, rect.bottom) * elapsed;
                        positionBoardDrop(column, pointerPoint.y);
                    } else clearBoardDrop();
                }
                scrollFrame = requestAnimationFrame(scrollBoard);
            }
            function resetBoardDrag() {
                dragged?.classList.remove('is-dragging');
                dragged = null;
                dragPreview?.element.remove();
                dragPreview?.image.remove();
                dragPreview = null;
                pointerPoint = null;
                cancelAnimationFrame(scrollFrame);
                scrollFrame = scrollTime = null;
                startedOnControl = false;
                board.classList.remove('is-board-dragging');
                clearBoardDrop();
            }
            board.addEventListener('pointerdown', event => {
                startedOnControl = Boolean(event.target.closest(controls));
            }, { signal });
            board.addEventListener('dragstart', event => {
                const card = event.target.closest('[data-work-card][draggable=true]');
                if (!card) return;
                if (pending || startedOnControl || event.target.closest(controls)) { event.preventDefault(); return; }
                dragged = card;
                event.dataTransfer.clearData();
                event.dataTransfer.setData('text/plain', card.dataset.itemId);
                event.dataTransfer.effectAllowed = 'move';
                createBoardDragPreview(card, event);
                board.classList.add('is-board-dragging');
                card.classList.add('is-dragging');
                status('Przeciągnij zadanie na wybraną pozycję. Przerywana linia wskazuje miejsce wstawienia. Escape anuluje.');
                scrollFrame = requestAnimationFrame(scrollBoard);
            }, { signal });
            document.addEventListener('dragover', event => {
                moveBoardDragPreview(event);
                if (dragged) pointerPoint = { x: event.clientX, y: event.clientY };
            }, { signal });
            board.addEventListener('dragenter', event => {
                if (dragged && !pending && event.target.closest('[data-work-column]')) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                }
            }, { signal });
            board.addEventListener('dragover', event => {
                if (!dragged || pending) return;
                const column = event.target.closest('[data-work-column]');
                positionBoardDrop(column, event.clientY);
                if (dropPosition) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }
            }, { signal });
            board.addEventListener('dragleave', event => {
                const column = event.target.closest('[data-work-column]');
                if (column && !column.contains(event.relatedTarget) && dropPosition?.column === column) clearBoardDrop();
            }, { signal });
            board.addEventListener('drop', async event => {
                const column = event.target.closest('[data-work-column]');
                if (!dragged || !column) return;
                event.preventDefault();
                positionBoardDrop(column, event.clientY);
                if (!dropPosition || pending) { resetBoardDrag(); return; }
                const card = dragged, position = dropPosition, source = card.closest('[data-work-column]');
                const original = [...source.querySelectorAll('[data-work-card]')];
                const index = original.indexOf(card);
                if (source === column && (original[index + 1] || null) === position.before && (original[index - 1] || null) === position.after) { resetBoardDrag(); return; }
                const body = new FormData(page.querySelector('[data-board-csrf]'));
                body.set('action', 'position'); body.set('status', column.dataset.workColumn); body.set('return_view', 'board');
                body.set('space', board.dataset.spaceId);
                body.set('source_status', card.dataset.status); body.set('source_sprint', card.dataset.sprintId); body.set('source_rank', card.dataset.rank);
                body.set('before', position.before?.dataset.itemId || ''); body.set('after', position.after?.dataset.itemId || '');
                body.set('before_rank', position.before?.dataset.rank || ''); body.set('after_rank', position.after?.dataset.rank || '');
                resetBoardDrag();
                board.setAttribute('aria-busy', 'true');
                status('Zapisuję położenie zadania.');
                const nextArrival = { itemId: card.dataset.itemId, column: column.dataset.workColumn, url: window.location.href };
                boardArrival = nextArrival;
                const saved = await action(card.dataset.actionUrl, body);
                if (!signal.aborted) board.removeAttribute('aria-busy');
                status(saved ? 'Zapisano położenie zadania.' : 'Nie zapisano położenia zadania. Spróbuj ponownie.');
                if (!saved && boardArrival === nextArrival) boardArrival = null;
            }, { signal });
            board.addEventListener('dragend', resetBoardDrag, { signal });
            document.addEventListener('keydown', event => { if (event.key === 'Escape' && dragged) { resetBoardDrag(); status('Anulowano przeciąganie zadania.'); } }, { signal });
            signal.addEventListener('abort', resetBoardDrag, { once: true });
        }
        const backlog = page.querySelector('[data-work-backlog]');
        if (backlog) {
            const bulk = page.querySelector('[data-backlog-bulk]');
            const boxes = () => [...backlog.querySelectorAll('[data-work-backlog-row] > .tasks-row-checkbox:not(:disabled)')];
            const selected = () => boxes().filter(box => box.checked);
            function syncSelection() {
                const checked = selected();
                if (bulk) {
                    const wasHidden = bulk.hidden;
                    bulk.hidden = !checked.length;
                    if (wasHidden && checked.length) window.AncoreCustomSelect?.refresh(bulk);
                }
            }
            backlog.addEventListener('change', syncSelection, { signal });
            bulk?.querySelector('[data-backlog-clear-selection]').addEventListener('click', () => {
                const focus = selected()[0] || boxes()[0];
                boxes().forEach(box => { box.checked = false; });
                syncSelection(); syncListSelection?.(); focus?.focus();
            }, { signal });
            bulk?.addEventListener('submit', async event => {
                event.preventDefault();
                if (pending || !selected().length) return;
                const body = new FormData(bulk), positions = {};
                selected().forEach(box => {
                    const row = box.closest('[data-work-backlog-row]');
                    body.append('item_ids', row.dataset.itemId);
                    positions[row.dataset.itemId] = [row.dataset.sprintId ? Number(row.dataset.sprintId) : null, Number(row.dataset.rank)];
                });
                body.set('positions', JSON.stringify(positions));
                bulk.setAttribute('aria-busy', 'true');
                const saved = await action(bulk.getAttribute('action'), body);
                if (!signal.aborted) bulk.removeAttribute('aria-busy');
                if (saved) window.showNotification?.('Zapisano planowanie zaznaczonych zadań.', 'success');
            }, { signal });
            syncSelection();
            let draggedRow, dropPosition, pointer, scrollFrame, pointerPoint;
            const content = backlog.closest('.work-content');
            const status = message => {
                const live = document.querySelector('[data-backlog-status]');
                if (live) live.textContent = message;
            };
            function clearIndicators() {
                backlog.querySelectorAll('.is-backlog-drop-target, .is-backlog-drop-before, .is-backlog-drop-after').forEach(element => {
                    element.classList.remove('is-backlog-drop-target', 'is-backlog-drop-before', 'is-backlog-drop-after');
                });
                dropPosition = null;
            }
            function resetDrag() {
                draggedRow?.classList.remove('is-dragging');
                draggedRow = null;
                clearIndicators();
                cancelAnimationFrame(scrollFrame);
                scrollFrame = null;
            }
            function positionAt(target, y) {
                const group = target?.closest('[data-work-backlog-group]');
                clearIndicators();
                if (!group || !backlog.contains(group) || !draggedRow || pending) return;
                const rows = [...group.querySelectorAll('[data-work-backlog-row]')].filter(row => row !== draggedRow);
                // A collapsed section accepts a move to the end of its visible group.
                const index = group.classList.contains('is-collapsed') ? rows.length : rows.findIndex(row => {
                    const rect = row.getBoundingClientRect();
                    return y < rect.top + rect.height / 2;
                });
                const insertion = index === -1 ? rows.length : index;
                const before = rows[insertion] || null, after = rows[insertion - 1] || null;
                group.classList.add('is-backlog-drop-target');
                if (before) before.classList.add('is-backlog-drop-before');
                else if (after) after.classList.add('is-backlog-drop-after');
                dropPosition = { group, before, after };
            }
            async function commitDrop() {
                if (!draggedRow || !dropPosition || pending) { resetDrag(); return; }
                const row = draggedRow, position = dropPosition;
                const body = new FormData(backlog.querySelector('[data-backlog-csrf]'));
                body.set('action', 'plan'); body.set('return_view', 'backlog');
                body.set('space', backlog.dataset.spaceId);
                body.set('source_sprint', row.dataset.sprintId); body.set('source_rank', row.dataset.rank);
                body.set('sprint', position.group.dataset.sprintId);
                body.set('before', position.before?.dataset.itemId || '');
                body.set('after', position.after?.dataset.itemId || '');
                const label = position.group.dataset.groupLabel;
                resetDrag();
                backlog.setAttribute('aria-busy', 'true');
                status('Zapisuję położenie zadania.');
                const saved = await action(row.dataset.actionUrl, body);
                if (!signal.aborted) backlog.removeAttribute('aria-busy');
                status(saved ? `Zapisano położenie zadania. ${label}.` : 'Nie zapisano położenia zadania. Spróbuj ponownie.');
            }
            backlog.addEventListener('dragstart', event => {
                const row = event.target.closest('[data-work-backlog-row][draggable=true]');
                if (!row) return;
                if (pending || event.target.closest('a, button, input, select, textarea')) { event.preventDefault(); return; }
                draggedRow = row;
                row.classList.add('is-dragging');
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('application/x-ancore-backlog', row.dataset.itemId);
                event.dataTransfer.setData('text/plain', row.dataset.itemId);
                status('Przeciągnij zadanie na inną pozycję lub do wybranej sekcji. Escape anuluje.');
            }, { signal });
            backlog.addEventListener('dragover', event => {
                if (!draggedRow || pending) return;
                positionAt(event.target, event.clientY);
                if (dropPosition) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }
            }, { signal });
            backlog.addEventListener('dragleave', event => {
                if (!backlog.contains(event.relatedTarget)) clearIndicators();
            }, { signal });
            backlog.addEventListener('drop', event => {
                if (!draggedRow) return;
                event.preventDefault();
                positionAt(event.target, event.clientY);
                commitDrop();
            }, { signal });
            backlog.addEventListener('dragend', resetDrag, { signal });
            // Touch starts on the existing priority icon; ordinary swipes still scroll.
            backlog.addEventListener('pointerdown', event => {
                const handle = event.target.closest('[data-work-backlog-row][draggable=true] > .tasks-row-priority');
                if (!handle || event.pointerType === 'mouse' || !event.isPrimary || pending) return;
                event.preventDefault();
                pointer = { id: event.pointerId, handle, row: handle.closest('[data-work-backlog-row]'), x: event.clientX, y: event.clientY };
                handle.setPointerCapture(event.pointerId);
            }, { signal });
            function scrollTouch() {
                if (!pointer || !draggedRow || !pointerPoint) { scrollFrame = null; return; }
                const rect = content.getBoundingClientRect();
                const step = pointerPoint.y < rect.top + 40 ? -10 : pointerPoint.y > rect.bottom - 40 ? 10 : 0;
                if (step) content.scrollTop += step;
                positionAt(document.elementFromPoint(pointerPoint.x, pointerPoint.y), pointerPoint.y);
                scrollFrame = requestAnimationFrame(scrollTouch);
            }
            backlog.addEventListener('pointermove', event => {
                if (!pointer || event.pointerId !== pointer.id) return;
                if (!draggedRow && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
                event.preventDefault();
                draggedRow = pointer.row;
                draggedRow.classList.add('is-dragging');
                pointerPoint = { x: event.clientX, y: event.clientY };
                positionAt(document.elementFromPoint(event.clientX, event.clientY), event.clientY);
                if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollTouch);
            }, { signal });
            function releasePointer() {
                if (pointer?.handle.hasPointerCapture(pointer.id)) pointer.handle.releasePointerCapture(pointer.id);
                pointer = null;
                pointerPoint = null;
            }
            backlog.addEventListener('pointerup', event => {
                if (!pointer || event.pointerId !== pointer.id) return;
                releasePointer();
                commitDrop();
            }, { signal });
            backlog.addEventListener('pointercancel', event => {
                if (!pointer || event.pointerId !== pointer.id) return;
                releasePointer(); resetDrag();
            }, { signal });
            document.addEventListener('keydown', event => {
                if (event.key === 'Escape' && draggedRow) {
                    releasePointer(); resetDrag(); status('Anulowano przeciąganie zadania.');
                }
            }, { signal });
            signal.addEventListener('abort', () => { releasePointer(); resetDrag(); }, { once: true });
        }
        if (modal()) display(host.innerHTML);
    }
    if (!window.AncoreTaskModals) document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
    document.addEventListener('ancore:content-loaded', init);
})();
