(function () {
    'use strict';
    if (window.ancoreWorkplaceTeam) return;
    window.ancoreWorkplaceTeam = true;
    let cleanup = () => {};
    function initInvitationPicker(picker, options) {
        const input = picker.querySelector('[data-team-invite-search]');
        const menu = picker.querySelector('[role="listbox"]');
        const status = picker.querySelector('[role="status"]');
        const selected = picker.querySelector('[data-team-invite-selected]');
        const multiple = picker.hasAttribute('data-team-invite-multiple');
        const selectedIds = new Set([...selected.querySelectorAll('[data-team-invite-choice]')]
            .map(choice => choice.dataset.teamInviteChoice));
        const submit = multiple ? picker.closest('form').querySelector('[type="submit"]') : null;
        function syncSelection() {
            selected.hidden = selectedIds.size === 0;
            submit.disabled = selected.hidden;
            input.setCustomValidity(selected.hidden ? 'Wybierz co najmniej jedno istniejące konto z listy.' : '');
        }
        if (multiple) {
            const fallback = picker.querySelector('[name="user_id"]:not([type="hidden"])');
            fallback.disabled = true;
            fallback.hidden = true;
            fallback.removeAttribute('aria-invalid');
            input.hidden = false;
            input.id = fallback.id + '-search';
            const label = picker.querySelector('label');
            label.htmlFor = input.id;
            label.textContent = 'Istniejące konta Ancore';
            syncSelection();
        }
        let timer, request, version = 0, activeIndex = -1, people = [], selectedEmail = '';
        function cancelRequest() {
            clearTimeout(timer);
            request?.abort();
            version += 1;
        }
        function close() {
            cancelRequest();
            menu.hidden = true;
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            activeIndex = -1;
            if (status.dataset.loading) {
                status.textContent = '';
                delete status.dataset.loading;
            }
        }
        function choose(person) {
            close();
            if (multiple) {
                const id = String(person.id);
                if (selectedIds.has(id)) return;
                selectedIds.add(id);
                const choice = document.createElement('li');
                choice.className = 'workplace-invite__selected workplace-invite__selected--removable';
                choice.dataset.teamInviteChoice = id;
                choice.innerHTML = person.html;
                const field = document.createElement('input');
                field.type = 'hidden';
                field.name = 'user_id';
                field.value = id;
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'tasks-project-menu-button workplace-invite__remove';
                remove.dataset.teamInviteRemove = '';
                remove.setAttribute('aria-label', `Usuń ${person.name} (${person.email}) z wyboru`);
                remove.innerHTML = '<i data-icon="x" aria-hidden="true"></i>';
                choice.append(field, remove);
                selected.appendChild(choice);
                window.AncoreIcons?.render(choice);
                input.value = '';
                syncSelection();
                status.textContent = `Dodano do wyboru: ${person.name}.`;
            } else {
                input.value = person.email;
                selectedEmail = person.email;
                selected.innerHTML = person.html;
                window.AncoreIcons?.render(selected);
                selected.hidden = false;
                status.textContent = `${picker.dataset.selectedLabel || 'Dodajesz'}: ${person.name}.`;
            }
            input.focus({ preventScroll: true });
        }
        function search() {
            close();
            if (!multiple) {
                selectedEmail = '';
                selected.hidden = true;
                selected.replaceChildren();
            }
            people = [];
            menu.replaceChildren();
            const query = input.value.trim();
            if (query.length < 2) {
                status.textContent = 'Wpisz co najmniej 2 znaki, aby wyszukać osobę.';
                return;
            }
            const currentVersion = version;
            status.textContent = 'Szukam osób…';
            status.dataset.loading = 'true';
            timer = setTimeout(async () => {
                request = new AbortController();
                const url = new URL(picker.dataset.candidatesUrl, window.location.href);
                url.searchParams.set('q', query);
                try {
                    const response = await fetch(url, {
                        signal: request.signal, headers: { 'X-Requested-With': 'XMLHttpRequest' }
                    });
                    if (!response.ok) throw new Error('Lookup failed');
                    const data = await response.json();
                    if (currentVersion !== version || !picker.isConnected) return;
                    delete status.dataset.loading;
                    people = multiple ? data.results.filter(person => !selectedIds.has(String(person.id))) : data.results;
                    const exact = !multiple && people.find(person => person.email.toLocaleLowerCase() === query.toLocaleLowerCase());
                    if (exact) { choose(exact); return; }
                    people.forEach((person, index) => {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.className = 'tasks-project-menu-button';
                        button.id = `team-invite-person-${index}`;
                        button.dataset.personIndex = String(index);
                        button.setAttribute('role', 'option');
                        button.setAttribute('aria-selected', 'false');
                        button.tabIndex = -1;
                        button.innerHTML = person.html;
                        menu.appendChild(button);
                    });
                    window.AncoreIcons?.render(menu);
                    menu.hidden = people.length === 0;
                    input.setAttribute('aria-expanded', String(people.length > 0));
                    if (people.length) {
                        if (!data.has_more) status.textContent = 'Wybierz osobę z listy.';
                        else status.textContent = multiple ? 'Doprecyzuj wyszukiwanie lub wybierz osobę z listy.'
                            : 'Pokazano 10 osób. Doprecyzuj wyszukiwanie lub wybierz osobę.';
                    } else if (multiple) {
                        status.textContent = data.results.length
                            ? 'Pasujące osoby są już wybrane. Wyszukaj kolejne konto.'
                            : 'Nie znaleziono istniejącego konta, które można dodać. Obecni członkowie nie pojawiają się na liście.';
                    } else {
                        status.textContent = 'Nie znaleziono osoby, której można udostępnić. Sprawdź dane; obecni członkowie nie pojawiają się na liście.';
                    }
                } catch (error) {
                    if (error.name === 'AbortError' || currentVersion !== version) return;
                    delete status.dataset.loading;
                    status.textContent = 'Nie udało się pobrać osób. Zmień tekst wyszukiwania, aby spróbować ponownie.';
                }
            }, 250);
        }
        input.addEventListener('input', search, options);
        input.addEventListener('focus', () => {
            if (input.value.trim() && input.value.trim() !== selectedEmail) search();
        }, options);
        input.addEventListener('blur', cancelRequest, options);
        // Collapse after the click: hiding this inline list on blur would move
        // the modal's Cancel/Submit buttons between pointer down and pointer up.
        document.addEventListener('click', event => {
            if (event.target.closest('[data-team-modal-open]')?.dataset.teamModalOpen === picker.closest('.tasks-modal').id) return;
            if (!picker.contains(event.target)) close();
        }, options);
        // Keep focus on the combobox while selecting a result with a pointer.
        menu.addEventListener('mousedown', event => event.preventDefault(), options);
        menu.addEventListener('click', event => {
            const button = event.target.closest('[data-person-index]');
            if (button) choose(people[Number(button.dataset.personIndex)]);
        }, options);
        if (multiple) selected.addEventListener('click', event => {
            const button = event.target.closest('[data-team-invite-remove]');
            if (!button) return;
            const choice = button.closest('[data-team-invite-choice]');
            selectedIds.delete(choice.dataset.teamInviteChoice);
            choice.remove();
            syncSelection();
            status.textContent = selectedIds.size
                ? `Wybrane osoby: ${selectedIds.size}.`
                : 'Wpisz co najmniej 2 znaki, aby wyszukać osobę.';
            input.focus({ preventScroll: true });
        }, options);
        input.addEventListener('keydown', event => {
            if (event.isComposing) return;
            if (event.key === 'Tab') {
                close();
            } else if (event.key === 'Escape' && (!menu.hidden || status.dataset.loading)) {
                event.preventDefault();
                event.stopPropagation();
                close();
            } else if (!menu.hidden && ['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Enter') { choose(people[Math.max(0, activeIndex)]); return; }
                activeIndex = activeIndex < 0 ? (event.key === 'ArrowDown' ? 0 : people.length - 1)
                    : (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + people.length) % people.length;
                [...menu.children].forEach((button, index) => button.setAttribute('aria-selected', String(index === activeIndex)));
                const active = menu.children[activeIndex];
                input.setAttribute('aria-activedescendant', active.id);
                active.scrollIntoView({ block: 'nearest' });
            } else if (multiple && event.key === 'Enter') {
                event.preventDefault();
            }
        }, options);
        return close;
    }
    window.AncoreTeamInvitationPicker = { init: initInvitationPicker };
    function initDirectoryControls(toolbar, change, options) {
        if (!toolbar) return;
        const menus = [...toolbar.querySelectorAll('[data-local-directory-filter], [data-local-directory-sort]')];
        toolbar.addEventListener('click', event => {
            const button = event.target.closest('[data-local-directory-choice]');
            const menu = button?.closest('details');
            if (!menu) return;
            const value = button.dataset.localDirectoryChoice;
            const filter = menu.hasAttribute('data-local-directory-filter');
            const choices = [...menu.querySelectorAll('[data-local-directory-choice]')];
            choices.forEach(choice => {
                choice.setAttribute('aria-pressed', String(choice === button));
                choice.classList.toggle('is-active', choice === button);
            });
            const active = filter ? Boolean(value) : button !== choices[0];
            const summary = menu.querySelector('summary');
            menu.classList.toggle('is-active', active);
            summary.classList.toggle('is-active', active);
            const count = summary.querySelector('.tasks-project-query-count');
            if (count) count.hidden = !active;
            if (!filter) menu.querySelector('[data-local-directory-current]').textContent = button.textContent;
            change(filter ? 'filter' : 'sort', value);
        }, options);
        document.addEventListener('click', event => {
            menus.forEach(menu => {
                if (!menu.contains(event.target)) menu.open = false;
            });
        }, options);
        toolbar.addEventListener('keydown', event => {
            const menu = event.target.closest('details[open]');
            if (event.defaultPrevented || event.key !== 'Escape' || !menus.includes(menu)) return;
            event.preventDefault();
            menu.open = false;
            menu.querySelector('summary')?.focus();
        }, options);
    }
    function initSettingsMembers(directory, options) {
        const toolbar = directory.querySelector('.app-toolbar');
        const table = directory.querySelector('[data-settings-member-table]');
        const group = table.querySelector('[role="rowgroup"]');
        const search = toolbar.querySelector('[data-settings-member-search]');
        const count = toolbar.querySelector('[data-toolbar-list-count-value]');
        const selectedCount = toolbar.querySelector('[data-toolbar-selection-count]');
        const selectedValue = selectedCount?.querySelector('[data-toolbar-list-count-value]');
        const selectAll = table.querySelector('[data-settings-member-select-all]');
        const empty = directory.querySelector('[data-settings-member-empty]');
        const normalize = value => value.toLocaleLowerCase('pl').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
        const rows = [...group.querySelectorAll('[data-settings-member-role]')].map(element => ({
            element,
            name: element.dataset.settingsMemberName,
            role: element.dataset.settingsMemberRole,
            text: normalize(element.textContent.replace(/\s+/g, ' ')),
            checkbox: element.querySelector('[data-settings-member-select]'),
        }));
        const roles = toolbar.querySelector('[data-local-directory-filter] [role="group"]');
        const definedRoles = new Set([...roles.querySelectorAll('[data-local-directory-choice]')].map(choice => choice.dataset.localDirectoryChoice));
        for (const role of new Set(rows.map(row => row.role))) {
            if (definedRoles.has(role)) continue;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'tasks-project-filter-choice toolbar-query-choice-button';
            button.dataset.localDirectoryChoice = role;
            button.setAttribute('aria-pressed', 'false');
            const indicator = document.createElement('span');
            indicator.className = 'space-task-query__indicator';
            indicator.setAttribute('aria-hidden', 'true');
            const label = document.createElement('span');
            label.textContent = role;
            button.append(indicator, label);
            roles.append(button);
        }
        let role = roles.querySelector('[aria-pressed="true"]').dataset.localDirectoryChoice;
        let sort = toolbar.querySelector('[data-local-directory-sort] [aria-pressed="true"]').dataset.localDirectoryChoice;
        const visibleBoxes = () => rows.filter(row => !row.element.hidden && row.checkbox && !row.checkbox.disabled);
        function syncSelection() {
            if (!selectAll) return;
            const visible = visibleBoxes();
            const checked = visible.filter(row => row.checkbox.checked).length;
            visible.forEach(row => row.element.classList.toggle('checked', row.checkbox.checked));
            selectAll.checked = checked > 0 && checked === visible.length;
            selectAll.indeterminate = checked > 0 && checked < visible.length;
            selectAll.disabled = visible.length === 0;
            selectedValue.textContent = checked;
            selectedCount.hidden = checked === 0;
        }
        function render() {
            const query = normalize(search.value.trim());
            const ordered = sort ? [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }) * (sort === 'name' ? 1 : -1)) : rows;
            let visible = 0;
            ordered.forEach(row => {
                row.element.hidden = (!!role && row.role !== role) || !row.text.includes(query);
                if (!row.element.hidden) visible++;
                else if (row.checkbox) {
                    row.checkbox.checked = false;
                    row.element.classList.remove('checked');
                }
                group.append(row.element);
            });
            if (empty) {
                empty.hidden = visible > 0;
                table.hidden = visible === 0;
            }
            count.textContent = visible;
            syncSelection();
        }
        search.addEventListener('input', render, options);
        initDirectoryControls(toolbar, (kind, value) => {
            if (kind === 'filter') role = value;
            else sort = value;
            render();
        }, options);
        table.addEventListener('change', event => {
            if (event.target === selectAll) visibleBoxes().forEach(row => { row.checkbox.checked = selectAll.checked; });
            else if (!event.target.matches('[data-settings-member-select]')) return;
            syncSelection();
        }, options);
        render();
    }
    function initWorkspacesDirectory(page, options) {
        const selectAll = page.querySelector('[data-workplaces-select-all]');
        const searchInput = page.querySelector('[data-workplaces-search]');
        const toolbar = page.querySelector('.workplaces-management__toolbar');
        const listCount = toolbar?.querySelector('[data-toolbar-list-count-value]');
        const selectedCount = toolbar?.querySelector('[data-toolbar-selection-count]');
        const selectedCountValue = selectedCount?.querySelector('[data-toolbar-list-count-value]');
        const directory = page.querySelector('.workplaces-directory');
        const checkboxes = Array.from(page.querySelectorAll('[data-workplace-checkbox]'));
        const rows = Array.from(page.querySelectorAll('.workplace-row'));
        const moreButton = page.querySelector('[data-workplaces-load-more]');
        const rowGroup = page.querySelector('.workplaces-directory__body');
        const editButton = page.querySelector('[data-workplaces-edit]');
        const deleteButton = page.querySelector('[data-workplaces-delete]');
        let visibleLimit = 20;
        let filter = '';
        let sort = '';

        if (!selectAll || !directory) return;

        function normalizeSearchValue(value) {
            return (value || '').toString().trim().toLocaleLowerCase('pl-PL');
        }

        function rowSearchText(row) {
            const data = row.dataset;
            return normalizeSearchValue([
                data.workplaceName,
                data.workplaceCode,
                data.workplaceDescription,
                data.workplaceMembers,
                data.workplaceContext,
                data.workplaceStatus,
            ].join(' '));
        }

        function syncSelectionState() {
            const enabledCheckboxes = checkboxes.filter(checkbox => {
                const row = checkbox.closest('.workplace-row');
                return !checkbox.disabled && !row?.hidden;
            });
            const selectedCheckboxes = enabledCheckboxes.filter(checkbox => checkbox.checked);
            if (selectedCount && selectedCountValue) {
                selectedCountValue.textContent = selectedCheckboxes.length;
                selectedCount.hidden = selectedCheckboxes.length === 0;
            }

            checkboxes.forEach(checkbox => {
                checkbox.closest('.workplace-row')?.classList.toggle('checked', checkbox.checked);
            });

            selectAll.checked = enabledCheckboxes.length > 0 && selectedCheckboxes.length === enabledCheckboxes.length;
            selectAll.indeterminate = selectedCheckboxes.length > 0 && selectedCheckboxes.length < enabledCheckboxes.length;
            selectAll.disabled = enabledCheckboxes.length === 0;
            const selectedRow = selectedCheckboxes.length === 1 ? selectedCheckboxes[0].closest('.workplace-row') : null;
            if (editButton) editButton.disabled = !selectedRow?.dataset.workplaceEditUrl;
            if (deleteButton) {
                deleteButton.disabled = !selectedRow?.dataset.workplaceDeleteUrl;
                deleteButton.title = selectedRow?.dataset.workplaceDeleteDisabledReason || '';
            }
        }

        function getFilteredRows() {
            const query = normalizeSearchValue(searchInput?.value);
            const filtered = rows.filter(row =>
                (!filter || filter === (row.dataset.workplaceIsActive === 'true' ? 'active' : 'available'))
                && (!query || rowSearchText(row).includes(query)));
            if (sort === 'name' || sort === '-name') {
                filtered.sort((a, b) => a.dataset.workplaceName.localeCompare(b.dataset.workplaceName, 'pl') * (sort === 'name' ? 1 : -1));
            } else if (sort === 'members' || sort === '-members') {
                filtered.sort((a, b) => (Number(a.dataset.workplaceMembers) - Number(b.dataset.workplaceMembers)) * (sort === 'members' ? 1 : -1));
            }
            return filtered;
        }

        function renderPagination() {
            const filteredRows = getFilteredRows();
            if (sort) {
                filteredRows.forEach(row => rowGroup?.append(row));
            } else {
                rows.forEach(row => rowGroup?.append(row));
            }
            const totalRows = filteredRows.length;
            if (listCount) listCount.textContent = totalRows;
            const lastIndex = Math.min(visibleLimit, totalRows);
            const currentRows = new Set(filteredRows.slice(0, lastIndex));

            rows.forEach(row => {
                const isVisible = currentRows.has(row);
                row.hidden = !isVisible;
                row.setAttribute('aria-hidden', String(!isVisible));
            });

            const noResults = page.querySelector('[data-workplaces-no-results]');
            if (noResults) {
                noResults.hidden = totalRows > 0;
                directory.hidden = !noResults.hidden;
            }

            if (moreButton) {
                moreButton.hidden = totalRows <= 20;
                moreButton.disabled = lastIndex >= totalRows;
                moreButton.textContent = `${lastIndex < totalRows ? 'Pokaż więcej' : 'Wszystkie wyniki'} (${lastIndex} / ${totalRows})`;
            }
            syncSelectionState();
        }

        selectAll.addEventListener('change', function() {
            checkboxes.forEach(checkbox => {
                const row = checkbox.closest('.workplace-row');
                if (!checkbox.disabled && !row?.hidden) {
                    checkbox.checked = selectAll.checked;
                }
            });
            syncSelectionState();
        }, options);

        checkboxes.forEach(checkbox => {
            checkbox.addEventListener('change', syncSelectionState, options);
        });

        function resetResults() {
            checkboxes.forEach(checkbox => { checkbox.checked = false; });
            visibleLimit = 20;
            renderPagination();
        }
        searchInput?.addEventListener('input', resetResults, options);
        initDirectoryControls(toolbar, (kind, value) => {
            if (kind === 'filter') filter = value;
            else sort = value;
            resetResults();
        }, options);

        page.querySelector('[data-workplaces-clear-search]')?.addEventListener('click', () => {
            searchInput.value = '';
            checkboxes.forEach(checkbox => { checkbox.checked = false; });
            visibleLimit = 20;
            renderPagination();
            searchInput.focus();
        }, options);

        moreButton?.addEventListener('click', () => {
            visibleLimit += 20;
            renderPagination();
        }, options);

        for (const [button, key] of [[editButton, 'workplaceEditUrl'], [deleteButton, 'workplaceDeleteUrl']]) {
            button?.addEventListener('click', () => {
                const selected = checkboxes.filter(checkbox => checkbox.checked && !checkbox.disabled && !checkbox.closest('.workplace-row')?.hidden);
                const url = selected.length === 1 ? selected[0].closest('.workplace-row')?.dataset[key] : '';
                if (url) window.location.assign(url);
            }, options);
        }
        renderPagination();
    }
    function init() {
        cleanup();
        cleanup = () => {};
        const settingsMembers = document.querySelectorAll('[data-settings-member-directory]');
        if (settingsMembers.length) {
            const controller = new AbortController();
            settingsMembers.forEach(directory => initSettingsMembers(directory, { signal: controller.signal }));
            cleanup = () => controller.abort();
            return;
        }
        const page = document.querySelector('[data-workplace-team], [data-team-modal-page]');
        if (!page || page.closest('[data-react-root="page"]')) return;
        const controller = new AbortController();
        const options = { signal: controller.signal };
        initWorkspacesDirectory(page, options);
        const invites = page.querySelector('[data-workplace-invite-list]');
        if (invites) {
            const toolbar = invites.querySelector('[data-workplace-invite-toolbar]');
            const count = toolbar.querySelector('[data-toolbar-list-count-value]');
            const selectedCount = toolbar.querySelector('[data-toolbar-selection-count]');
            const selectedValue = selectedCount.querySelector('[data-toolbar-list-count-value]');
            const search = toolbar.querySelector('[data-workplace-invite-search]');
            const copy = toolbar.querySelector('[data-workplace-invite-copy]');
            const revoke = toolbar.querySelector('[data-workplace-invite-revoke]');
            const copyStatus = invites.querySelector('[data-workplace-invite-copy-status]');
            const table = invites.querySelector('table');
            const body = table.tBodies[0];
            const selectAll = table.querySelector('[data-workplace-invite-select-all]');
            const rows = [...body.rows].map(element => {
                const [, addressCell, linkRole, uses, expires] = element.cells;
                const address = addressCell.querySelector('input');
                return {
                    element,
                    address,
                    checkbox: element.querySelector('[data-workplace-invite-select]'),
                    text: `${linkRole.textContent} · ${uses.textContent} użyć · ważny do ${expires.textContent} ${address.value}`.toLocaleLowerCase('pl'),
                };
            });
            const empty = invites.querySelector('[data-workplace-invite-empty]');
            let role = '';
            let sort = '';
            let selectedRow;
            const visibleRows = () => rows.filter(({ element }) => !element.hidden);
            function syncInviteSelection() {
                const visible = visibleRows();
                const checked = visible.filter(({ checkbox }) => checkbox.checked);
                const selected = checked.length;
                rows.forEach(({ element, checkbox }) => element.classList.toggle('checked', checkbox.checked));
                selectAll.checked = selected > 0 && selected === visible.length;
                selectAll.indeterminate = selected > 0 && selected < visible.length;
                selectAll.disabled = visible.length === 0;
                selectedValue.textContent = selected;
                selectedCount.hidden = selected === 0;
                copyStatus.textContent = '';
                selectedRow = selected === 1 ? checked[0] : null;
                const revokeUrl = selectedRow?.element.dataset.workplaceInviteRevokeUrl || '';
                copy.disabled = !selectedRow;
                revoke.disabled = !revokeUrl;
                revoke.form.setAttribute('action', revokeUrl);
            }
            function renderInvites() {
                const query = search.value.trim().toLocaleLowerCase('pl');
                const ordered = sort === 'oldest' ? [...rows].reverse() : rows;
                let visible = 0;
                ordered.forEach(({ element, checkbox, text }) => {
                    element.hidden = (!!role && role !== element.dataset.workplaceInviteRole) || !text.includes(query);
                    checkbox.checked = false;
                    if (!element.hidden) visible += 1;
                    body.append(element);
                });
                count.textContent = visible;
                if (empty) empty.hidden = visible > 0;
                syncInviteSelection();
            }
            search.addEventListener('input', renderInvites, options);
            initDirectoryControls(toolbar, (kind, value) => {
                if (kind === 'filter') role = value;
                else sort = value;
                renderInvites();
            }, options);
            table.addEventListener('change', event => {
                if (event.target === selectAll) visibleRows().forEach(({ checkbox }) => { checkbox.checked = selectAll.checked; });
                else if (!event.target.matches('[data-workplace-invite-select]')) return;
                syncInviteSelection();
            }, options);
            table.addEventListener('click', event => {
                if (!event.target.matches('[data-column="select"]')) return;
                const checkbox = event.target.querySelector('input');
                if (checkbox.disabled) return;
                checkbox.focus({ preventScroll: true });
                checkbox.click();
            }, options);
            copy.addEventListener('click', async () => {
                const address = selectedRow?.address;
                if (!address) return;
                try {
                    await navigator.clipboard.writeText(address.value);
                    if (selectedRow?.address === address) copyStatus.textContent = 'Link skopiowany.';
                } catch {
                    if (selectedRow?.address !== address || !address.isConnected) return;
                    address.focus();
                    address.select();
                    copyStatus.textContent = 'Skopiuj zaznaczony adres linku.';
                }
            }, options);
            syncInviteSelection();
        }
        const closePickers = [...document.querySelectorAll('[data-team-invite-picker]')]
            .map(picker => initInvitationPicker(picker, options));
        page.querySelectorAll('[data-team-selection]').forEach(table => {
            const selectAll = table.querySelector('[data-team-select-all]');
            const inputs = [...table.querySelectorAll('[data-team-select]')];
            const members = table.closest('[data-workplace-tab-panel="members"]');
            const toolbar = members?.querySelector('[data-workplace-member-toolbar]');
            const search = toolbar?.querySelector('[data-workplace-member-search]');
            const listCount = toolbar?.querySelector('[data-toolbar-list-count-value]');
            const selectedCount = toolbar?.querySelector('[data-toolbar-selection-count]');
            const edit = toolbar?.querySelector('[data-workplace-member-edit]');
            const remove = toolbar?.querySelector('[data-workplace-member-delete]');
            const group = table.querySelector('[role="rowgroup"]');
            const empty = members?.querySelector('[data-workplace-member-empty]');
            const rows = inputs.map(input => input.closest('.tasks-directory-row'));
            let role = '';
            let sort = '';
            const activeInputs = () => inputs.filter(input => !input.disabled && !input.closest('.tasks-directory-row')?.hidden);
            function syncSelection() {
                const visible = activeInputs();
                const checked = visible.filter(input => input.checked);
                const selected = checked.length;
                inputs.forEach(input => {
                    input.closest('.tasks-directory-row').classList.toggle('checked', input.checked);
                });
                selectAll.checked = visible.length > 0 && selected === visible.length;
                selectAll.indeterminate = selected > 0 && selected < visible.length;
                selectAll.disabled = visible.length === 0;
                if (selectedCount) {
                    selectedCount.querySelector('[data-toolbar-list-count-value]').textContent = selected;
                    selectedCount.hidden = selected === 0;
                }
                const row = selected === 1 ? checked[0].closest('.tasks-directory-row') : null;
                const url = row?.dataset.workplaceMemberUrl || '';
                if (edit?.hasAttribute('data-team-modal-open')) {
                    edit.disabled = !url;
                    edit.dataset.teamRoleUrl = url;
                    edit.dataset.teamRole = row?.dataset.workplaceMemberRole || '';
                    edit.dataset.teamPerson = row?.dataset.workplaceMemberName || '';
                }
                if (remove) {
                    remove.disabled = !url;
                    remove.form.setAttribute('action', url);
                }
            }
            function renderMembers() {
                const query = search?.value.trim().toLocaleLowerCase('pl') || '';
                const ordered = [...rows];
                if (sort) {
                    ordered.sort((a, b) => a.dataset.workplaceMemberName.localeCompare(b.dataset.workplaceMemberName, 'pl') * (sort === 'name' ? 1 : -1));
                }
                let count = 0;
                ordered.forEach(row => {
                    const shown = (!role || row.dataset.workplaceMemberRole === role)
                        && row.textContent.replace(/\s+/g, ' ').toLocaleLowerCase('pl').includes(query);
                    row.hidden = !shown;
                    if (shown) count += 1;
                    group?.append(row);
                });
                table.hidden = count === 0;
                if (empty) empty.hidden = count > 0;
                if (listCount) listCount.textContent = count;
                inputs.forEach(input => { input.checked = false; });
                syncSelection();
            }
            search?.addEventListener('input', renderMembers, options);
            initDirectoryControls(toolbar, (kind, value) => {
                if (kind === 'filter') role = value;
                else sort = value;
                renderMembers();
            }, options);
            table.addEventListener('change', event => {
                if (event.target === selectAll) {
                    activeInputs().forEach(input => { input.checked = selectAll.checked; });
                } else if (!event.target.matches('[data-team-select]')) return;
                syncSelection();
            }, options);
            // The whole selection column is clickable, as in project tables.
            table.addEventListener('click', event => {
                if (event.defaultPrevented || event.target.closest('a, input, button, select, textarea')) return;
                const header = event.target.closest('.tasks-directory-header [data-column="select"]');
                const row = event.target.closest('.tasks-directory-row');
                const input = header ? selectAll : row?.querySelector('[data-team-select]');
                if (!input || input.disabled) return;
                if (!header && (event.clientX < row.getBoundingClientRect().left
                    || event.clientX >= input.nextElementSibling.getBoundingClientRect().left)) return;
                input.focus({ preventScroll: true });
                input.click();
            }, options);
            syncSelection();
        });
        const modals = [...document.querySelectorAll('[data-team-modal], [data-workplace-edit-modal]')];
        const states = new Map();
        let inertElements = [];
        function restoreBackground() {
            inertElements.forEach(element => { element.inert = false; });
            inertElements = [];
        }
        function syncBackground() {
            restoreBackground();
            const top = modals.filter(modal => modal.classList.contains('is-open')).at(-1);
            for (let node = top; node && node !== document.body; node = node.parentElement) {
                [...node.parentElement.children].forEach(sibling => {
                    if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert && !sibling.matches('#app-notifications')) {
                        sibling.inert = true;
                        inertElements.push(sibling);
                    }
                });
            }
        }
        function selectTab(modal, name, focus = false) {
            const tabs = [...modal.querySelectorAll('[data-workplace-tab]')];
            const selected = tabs.find(tab => tab.dataset.workplaceTab === name);
            if (!selected) return;
            tabs.forEach(tab => {
                tab.setAttribute('aria-selected', String(tab === selected));
                tab.tabIndex = tab === selected ? 0 : -1;
            });
            modal.querySelectorAll('[data-workplace-tab-panel]').forEach(panel => {
                panel.hidden = panel.dataset.workplaceTabPanel !== name;
            });
            modal.querySelectorAll('[data-workplace-main-action]').forEach(button => { button.hidden = name !== 'main'; });
            if (focus) selected.focus();
        }
        function syncModal(modal) {
            const state = states.get(modal);
            const open = modal.classList.contains('is-open');
            page.querySelectorAll(`[data-team-modal-open="${modal.id}"]`).forEach(trigger => trigger.setAttribute('aria-expanded', String(open)));
            page.querySelectorAll(`[data-workplace-edit-open="${modal.id}"]`).forEach(trigger => trigger.setAttribute('aria-expanded', String(open)));
            if (open === state.wasOpen) return;
            state.wasOpen = open;
            syncBackground();
            if (open) {
                state.previousFocus = document.activeElement?.closest('[data-row-actions]')?.querySelector('[data-row-actions-toggle]') || document.activeElement;
                document.body.classList.add('modal-open');
                modal.setAttribute('aria-hidden', 'false');
                window.AncoreCustomSelect?.refresh(modal);
                const focusTarget = modal.querySelector('[aria-invalid="true"]')
                    || modal.querySelector('[data-workplace-tab][aria-selected="true"]')
                    || modal.querySelector('[data-team-invite-search], input[type="email"]')
                    || modal.querySelector('[data-ancore-custom-select-toggle]')
                    || modal.querySelector('[data-close-modal]');
                if (!modal.closest('[inert]')) focusTarget?.focus();
            } else {
                if (modal.querySelector('[data-team-invite-picker]')) closePickers.forEach(close => close());
                if (modal.matches('[data-invitation-response-modal]')) {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('invitation');
                    window.history.replaceState(window.history.state, '', url);
                }
                if (modal.matches('[data-workplace-edit-modal]')) {
                    const url = new URL(modal.dataset.workplaceReturnUrl, window.location.href);
                    window.history.replaceState(window.history.state, '', url);
                }
                const searchField = page.querySelector('[data-team-member-return]');
                const searchToggle = searchField?.closest('.app-toolbar__search-disclosure:not([open])')?.querySelector('summary');
                const target = state.previousFocus instanceof HTMLElement && state.previousFocus !== document.body
                    && !modal.contains(state.previousFocus) && state.previousFocus.offsetParent !== null
                    ? state.previousFocus : ([...page.querySelectorAll(`[data-team-modal-open="${modal.id}"]`)]
                        .find(trigger => trigger.getClientRects().length)
                        || page.querySelector(`[data-workplace-row-modal="${modal.id}"] [data-row-actions-toggle]`)
                        || [...page.querySelectorAll(`[data-workplace-edit-open="${modal.id}"]`)]
                            .find(trigger => trigger.getClientRects().length)
                        || searchToggle || searchField);
                if (target?.isConnected) target.focus({ preventScroll: true });
            }
        }
        // tasks.js owns shared close buttons, Escape, backdrop and focus trap.
        const observers = modals.map(modal => {
            states.set(modal, { wasOpen: false, previousFocus: null });
            selectTab(modal, modal.dataset.initialTab || 'main');
            const observer = new MutationObserver(() => syncModal(modal));
            observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
            syncModal(modal);
            return observer;
        });
        function openWorkplaceRow(row) {
            const link = row.querySelector('.workplaces-management__select[href]');
            if (!link) return;
            link.focus({ preventScroll: true });
            link.click();
        }
        page.addEventListener('click', event => {
            const row = event.target.closest('[data-workplace-settings-url]');
            if (row && !event.defaultPrevented && event.button === 0
                && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey
                && !event.target.closest('a, button, input, select, textarea, label, form, [contenteditable], [data-row-actions], [data-column="select"], [data-column="action"]')
                && !window.getSelection()?.toString()) {
                openWorkplaceRow(row);
                return;
            }
            const tab = event.target.closest('[data-workplace-tab]');
            if (tab) {
                selectTab(tab.closest('[data-workplace-edit-modal]'), tab.dataset.workplaceTab);
                return;
            }
            const editTrigger = event.target.closest('[data-workplace-edit-open]');
            if (editTrigger) {
                const modal = document.getElementById(editTrigger.dataset.workplaceEditOpen);
                if (!states.has(modal) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                selectTab(modal, editTrigger.dataset.workplaceEditTab || 'main');
                window.AncoreTaskModals.open(modal);
                syncModal(modal);
                return;
            }
            const trigger = event.target.closest('[data-team-modal-open]');
            if (!trigger) return;
            const modal = document.getElementById(trigger.dataset.teamModalOpen);
            if (!states.has(modal)) return;
            if (trigger.dataset.teamRoleUrl) {
                const form = modal.querySelector('[data-team-role-form]');
                form.action = trigger.dataset.teamRoleUrl;
                form.elements.role.value = trigger.dataset.teamRole;
                modal.querySelector('[data-team-role-person]').textContent = trigger.dataset.teamPerson;
            }
            modal.classList.add('is-open');
            syncModal(modal);
        }, options);
        page.addEventListener('keydown', event => {
            if (event.target.matches('[data-workplace-settings-url]')
                && ['Enter', ' '].includes(event.key) && !event.defaultPrevented
                && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                openWorkplaceRow(event.target);
                return;
            }
            const tab = event.target.closest('[data-workplace-tab]');
            if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const modal = tab.closest('[data-workplace-edit-modal]');
            const tabs = [...modal.querySelectorAll('[data-workplace-tab]')];
            const index = tabs.indexOf(tab);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
                : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
            selectTab(modal, tabs[next].dataset.workplaceTab, true);
        }, options);
        document.querySelectorAll('[data-team-add-form], [data-team-role-form]').forEach(form => {
            form.addEventListener('submit', event => {
                if (form.dataset.submitting) { event.preventDefault(); return; }
                form.dataset.submitting = 'true';
                const button = form.querySelector('[type="submit"]');
                button.disabled = true;
                button.textContent = 'Zapisywanie…';
            }, options);
        });
        page.addEventListener('submit', event => {
            const form = event.target.closest('[data-team-remove]');
            if (!form || form.dataset.confirmed) return;
            event.preventDefault();
            window.showConfirmModal({
                title: 'Odebrać dostęp do Workspace?',
                message: 'Dane zespołu pozostaną bez zmian. Otwarte edytory Office zostaną zamknięte — pozostali członkowie muszą ponownie otworzyć pliki.',
                confirmText: 'Odbierz dostęp',
                onConfirm: () => { form.dataset.confirmed = 'true'; form.requestSubmit(); }
            });
        }, options);
        cleanup = () => { closePickers.forEach(close => close()); controller.abort(); observers.forEach(observer => observer.disconnect()); restoreBackground(); };
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
    document.addEventListener('ancore:content-loaded', init);
})();
