(function () {
    if (window.ancoreProjectTeam) return;
    window.ancoreProjectTeam = true;
    let cleanup = () => {};
    function initTeam(kind) {
        const isTask = kind === 'task';
        const form = (isTask ? document.querySelector('[data-space-task-team], #task-detail-form') : document.getElementById(`${kind}-rename-form`));
        const elements = form?.elements;
        const host = document.querySelector(`[data-project-team-modal-host="${kind}"]`);
        if (!form || !host) return () => {};
        const membersPanel = form.querySelector('[data-project-team-members]');
        const isKanban = form.dataset.teamApp === 'kanban';
        const controller = new AbortController();
        const options = { signal: controller.signal };
        const main = form.closest('.tasks-modal');
        const errorBox = form.querySelector('[data-project-team-error]');
        let url, version = 0, pending = false, tab = 'main', pickerController, closePickers = [], requestController;
        let memberFilter = '', memberQuery = '', memberSort = '';
        let memberRows = [];
        let previousFocus, inertElements = [];
        function restoreBackground() {
            inertElements.forEach(node => { node.inert = false; });
            inertElements = [];
        }
        function protectBackground(modal) {
            restoreBackground();
            for (let node = modal; node && node !== document.body; node = node.parentElement) {
                [...node.parentElement.children].forEach(sibling => {
                    if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert && sibling.id !== 'app-notifications') {
                        sibling.inert = true; inertElements.push(sibling);
                    }
                });
            }
        }
        function selectTab(name, focus = false) {
            if (isTask) {
                const button = form.querySelector(`[data-task-tab="${name}"]`);
                button?.click();
                if (focus) button?.focus();
                return;
            }
            const tabs = [...form.querySelectorAll('[data-project-access-tab]')].filter(node => !node.hidden);
            if (!tabs.some(node => node.dataset.projectAccessTab === name)) name = 'main';
            tab = name;
            tabs.forEach(node => {
                const selected = node.dataset.projectAccessTab === name;
                node.setAttribute('aria-selected', String(selected)); node.tabIndex = selected ? 0 : -1;
                if (selected && focus) node.focus();
            });
            form.querySelectorAll('[data-project-access-panel]').forEach(node => { node.hidden = node.dataset.projectAccessPanel !== name; });
            form.querySelector(`#${kind}-rename-submit`).hidden = name !== 'main' || form.dataset.projectReadonly === 'true';
            form.querySelector('footer [data-close-modal]').textContent = name === 'main' && form.dataset.projectReadonly !== 'true' ? 'Anuluj' : 'Zamknij';
        }
        function clearPickers() {
            closePickers.forEach(close => close()); closePickers = [];
            pickerController?.abort();
        }
        function selectedMembers() {
            return [...membersPanel.querySelectorAll('.tasks-directory-row:not([hidden]) [data-team-select]:enabled:checked')];
        }
        function syncSelection(table) {
            const all = table.querySelector('[data-team-select-all]');
            const checks = [...table.querySelectorAll('.tasks-directory-row:not([hidden]) [data-team-select]:enabled')];
            const count = checks.filter(input => input.checked).length;
            checks.forEach(input => input.closest('.tasks-directory-row').classList.toggle('checked', input.checked));
            all.checked = checks.length > 0 && count === checks.length;
            all.indeterminate = count > 0 && !all.checked;
            all.disabled = checks.length === 0;
            if (!isTask) return;
            const actions = membersPanel.querySelector('[data-task-team-selection-actions]');
            if (!actions) return;
            const counter = membersPanel.querySelector('[data-toolbar-selection-count]');
            counter.querySelector('[data-toolbar-list-count-value]').textContent = count;
            counter.hidden = count === 0;
            actions.querySelector('[data-task-team-edit-role]').disabled = count !== 1;
        }
        function applyMemberControls() {
            const table = membersPanel.querySelector('[data-team-selection]');
            if (!table || !memberRows.length) return;
            const roleText = row => row.querySelector('[data-column="role"]').textContent.trim();
            const person = row => row.querySelector('[data-column="person"] .workplace-team__name').title;
            const rows = [...memberRows];
            if (memberSort) rows.sort((a, b) => person(a).localeCompare(person(b), 'pl') * (memberSort === 'asc' ? 1 : -1));
            const group = rows[0].parentElement;
            let visible = 0;
            rows.forEach(row => {
                const email = row.querySelector('[data-column="email"]').title;
                row.hidden = (!!memberFilter && roleText(row) !== memberFilter) || !`${person(row)} ${email}`.toLocaleLowerCase('pl').includes(memberQuery.trim().toLocaleLowerCase('pl'));
                if (row.hidden) {
                    row.querySelector('[data-team-select]').checked = false;
                    row.classList.remove('checked');
                } else visible++;
                group.append(row);
            });
            table.hidden = visible === 0;
            membersPanel.querySelector('[data-task-team-empty]').hidden = visible !== 0;
            membersPanel.querySelector('.app-toolbar__list-count:not([data-toolbar-selection-count]) [data-toolbar-list-count-value]').textContent = visible;
            syncSelection(table);
        }
        function display(data) {
            const selectedIds = isTask ? new Set(selectedMembers().map(input => input.value)) : null;
            clearPickers();
            membersPanel.innerHTML = data.members;
            const table = membersPanel.querySelector('[data-team-selection]');
            if (isTask && table) {
                memberRows = [...table.querySelectorAll('.tasks-directory-row')];
                table.querySelectorAll('[data-team-select]:enabled').forEach(input => {
                    input.checked = selectedIds.has(input.value);
                });
                membersPanel.querySelector('[data-task-team-search]').value = memberQuery;
                const role = [...membersPanel.querySelectorAll('[data-task-team-role-filter]')].find(button => button.dataset.taskTeamRoleFilter === memberFilter);
                if (role) markMemberOption(role);
                else memberFilter = '';
                const sort = [...membersPanel.querySelectorAll('[data-task-team-sort]')].find(button => button.dataset.taskTeamSort === memberSort);
                if (sort) markMemberOption(sort);
                applyMemberControls();
            }
            host.innerHTML = data.modals;
            host.querySelectorAll('form').forEach(node => { node.action = url; });
            window.AncoreIcons?.render(form); window.AncoreIcons?.render(host);
            window.AncoreCustomSelect?.refresh(host);
            document.dispatchEvent(new CustomEvent('ancore:modals-loaded', { detail: { root: host } }));
            pickerController = new AbortController();
            closePickers = [...host.querySelectorAll('[data-team-invite-picker]')].map(picker =>
                window.AncoreTeamInvitationPicker.init(picker, { signal: pickerController.signal }));
            if (!isTask) selectTab(tab);
        }
        async function request(body) {
            requestController?.abort(); requestController = new AbortController();
            const timer = setTimeout(() => requestController.abort(), 15000);
            try {
                const response = await fetch(url, { method: body ? 'POST' : 'GET', body,
                    signal: requestController.signal, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
                if (response.redirected) throw new Error('Session expired');
                const data = await response.json();
                if (!response.ok) {
                    const messages = Object.values(data.errors || {}).flat().map(error => error.message);
                    throw new Error(messages.join(' ') || data.error || 'Nie udało się zapisać zmian. Zamknij i ponownie otwórz okno.');
                }
                return data;
            } finally { clearTimeout(timer); }
        }
        async function load(teamUrl) {
            const current = ++version;
            requestController?.abort(); clearPickers();
            url = teamUrl; if (!isTask) selectTab('main'); errorBox.hidden = true;
            membersPanel.textContent = 'Ładowanie członków…';
            host.replaceChildren();
            if (!url) return;
            try { const data = await request(); if (current === version) display(data); }
            catch (error) { if (current === version && !controller.signal.aborted) { errorBox.textContent = 'Nie udało się pobrać członków. Zamknij i ponownie otwórz okno.'; errorBox.hidden = false; } }
        }
        function openChild(id, trigger) {
            const modal = host.querySelector('#' + id); if (!modal) return;
            previousFocus = trigger.closest('[data-row-actions]')?.querySelector('[data-row-actions-toggle]') || trigger;
            const errors = modal.querySelector('[data-project-team-errors]'); errors.hidden = true;
            protectBackground(modal);
            const focusTarget = modal.querySelector('[data-team-invite-search], [data-ancore-custom-select-toggle]')
                || modal.querySelector('select');
            window.AncoreTaskModals.open(modal, focusTarget, undefined, previousFocus);
        }
        function openRole(trigger, memberId, role, person) {
            const roleForm = host.querySelector(`#${kind}-role-modal form`);
            if (!roleForm) return;
            roleForm.elements.member_id.value = memberId;
            roleForm.elements.role.value = role;
            roleForm.querySelector('[data-team-role-person]').textContent = person;
            openChild(`${kind}-role-modal`, trigger);
        }
        async function mutate(body, childForm) {
            if (pending) return;
            pending = true; errorBox.hidden = true;
            const errors = childForm?.querySelector('[data-project-team-errors]') || errorBox;
            errors.hidden = true;
            const controls = [...(childForm || form).querySelectorAll('button')].map(node => [node, node.disabled]);
            controls.forEach(([node]) => { node.disabled = true; });
            const csrf = body.get('csrfmiddlewaretoken') || elements?.csrfmiddlewaretoken?.value ||
                host.querySelector('[name="csrfmiddlewaretoken"]')?.value;
            if (csrf) body.set('csrfmiddlewaretoken', csrf);
            try {
                const data = await request(body);
                pending = false;
                const child = childForm?.closest('.tasks-modal');
                if (child) window.AncoreTaskModals.close(child);
                if (body.get('action') === 'share') tab = 'members';
                // The response replaces the closing dialog before its animation event.
                restoreBackground();
                display(data);
                if (isTask) {
                    selectTab('members');
                    const target = [...membersPanel.querySelectorAll('[data-task-team-selection-actions] > button:enabled, [data-project-share-open]')].find(button => button.getClientRects().length);
                    (target || form.querySelector('[data-task-tab="members"]'))?.focus({ preventScroll: true });
                }
                else form.querySelector(`[data-project-access-tab="${tab}"]`)?.focus();
                window.showNotification?.('Zmiany zapisane.', 'success');
            } catch (error) {
                if (!controller.signal.aborted) { errors.textContent = error.message; errors.hidden = false; }
            } finally { pending = false; controls.forEach(([node, disabled]) => { node.disabled = disabled; }); }
        }
        document.addEventListener(`ancore:${kind}-team-selected`, event => { if (event.target === form) load(event.detail.url); }, options);
        function markMemberOption(trigger) {
            const details = trigger.closest('details');
            details.querySelectorAll('button').forEach(option => {
                option.classList.toggle('is-active', option === trigger);
                option.setAttribute('aria-pressed', String(option === trigger));
            });
            const sort = trigger.hasAttribute('data-task-team-sort');
            const active = Boolean(sort ? memberSort : memberFilter);
            const summary = details.querySelector('summary');
            if (sort) summary.querySelector('[data-task-team-sort-label]').textContent = trigger.textContent;
            details.classList.toggle('is-active', active);
            summary.classList.toggle('is-active', active);
            const count = summary.querySelector('.tasks-project-query-count');
            if (count) count.hidden = !active;
        }
        form.addEventListener('input', event => {
            if (!event.target.matches('[data-task-team-search]')) return;
            memberQuery = event.target.value;
            applyMemberControls();
        }, options);
        form.addEventListener('click', event => {
            const trigger = event.target.closest('button'); if (!trigger || pending) return;
            if (trigger.matches('[data-task-team-role-filter], [data-task-team-sort]')) {
                if (trigger.hasAttribute('data-task-team-sort')) memberSort = trigger.dataset.taskTeamSort;
                else memberFilter = trigger.dataset.taskTeamRoleFilter;
                markMemberOption(trigger);
                const details = trigger.closest('details');
                details.open = false;
                details.querySelector('summary').focus();
                applyMemberControls();
            }
            if (trigger.dataset.projectAccessTab) selectTab(trigger.dataset.projectAccessTab);
            if (trigger.hasAttribute('data-project-share-open')) {
                host.querySelector('[name="email"]').value = '';
                host.querySelector('[data-team-invite-selected]').hidden = true;
                openChild(`${kind}-share-modal`, trigger);
            }
            if (trigger.dataset.projectRoleMember) {
                openRole(trigger, trigger.dataset.projectRoleMember, trigger.dataset.projectRole, trigger.dataset.projectPerson);
            }
            if (trigger.hasAttribute('data-task-team-edit-role')) {
                const selected = selectedMembers();
                if (selected.length !== 1) return;
                const [member] = selected;
                openRole(trigger, member.value, member.dataset.taskTeamRole, member.dataset.taskTeamPerson);
            }
            if (trigger.hasAttribute('data-task-team-remove-selected')) {
                const selected = selectedMembers();
                if (!selected.length) return;
                const body = new FormData();
                body.set('action', 'remove');
                body.set('member_ids', selected.map(member => member.value).join(','));
                window.showConfirmModal({
                    title: 'Odebrać dostęp do zadania?',
                    message: `Odebrać dostęp zaznaczonym osobom (${selected.length})? Utracą dostęp do zadania, jego podzadań i plików. Zachowają pozostałe uprawnienia w Workspace.`,
                    confirmText: 'Odbierz dostęp',
                    onConfirm: () => mutate(body),
                });
            }
            if (trigger.dataset.projectTeamAction) {
                const body = new FormData(); body.set('action', trigger.dataset.projectTeamAction);
                if (trigger.dataset.memberId) body.set('member_id', trigger.dataset.memberId);
                if (body.get('action') === 'remove') window.showConfirmModal({ title: isKanban ? (kind === 'section' ? 'Odebrać dostęp do tablicy?' : 'Odebrać dostęp do przestrzeni?') : isTask ? 'Odebrać dostęp do zadania?' : kind === 'section' ? 'Odebrać dostęp do grupy?' : 'Odebrać dostęp do projektu?', message: isKanban ? 'Osoba straci dostęp do tego prywatnego elementu Kanban, jego kart i plików. Zachowa pozostałe uprawnienia w Workspace.' : isTask ? 'Osoba straci dostęp do prywatnego zadania, jego podzadań i plików. Zachowa pozostałe uprawnienia w Workspace.' : kind === 'section' ? 'Osoba straci dostęp do prywatnej grupy, jej zadań i plików. Pozostanie członkiem projektu i Workspace.' : 'Osoba straci dostęp do prywatnego projektu, jego zadań i plików. Pozostanie członkiem Workspace.', confirmText: 'Odbierz dostęp', onConfirm: () => mutate(body) });
                else mutate(body);
            }
        }, options);
        form.addEventListener('keydown', event => {
            const selected = event.target.closest('[data-project-access-tab]');
            if (!selected || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const tabs = [...form.querySelectorAll('[data-project-access-tab]')].filter(node => !node.hidden);
            const index = tabs.indexOf(selected);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
            selectTab(tabs[next].dataset.projectAccessTab, true);
        }, options);
        form.addEventListener('change', event => {
            if (!event.target.matches('[data-team-select], [data-team-select-all]')) return;
            const table = event.target.closest('[data-team-selection]'); if (!table) return;
            if (event.target.hasAttribute('data-team-select-all')) {
                table.querySelectorAll('.tasks-directory-row:not([hidden]) [data-team-select]:enabled').forEach(input => { input.checked = event.target.checked; });
            }
            syncSelection(table);
        }, options);
        form.addEventListener('invalid', () => selectTab('main'), { ...options, capture: true });
        host.addEventListener('submit', event => { if (event.target.matches('[data-project-team-form]')) { event.preventDefault(); mutate(new FormData(event.target), event.target); } }, options);
        document.addEventListener('ancore:task-modal-before-close', event => { if (pending && (event.target === main || host.contains(event.target))) event.preventDefault(); }, options);
        document.addEventListener('ancore:task-modal-closed', event => {
            if (host.contains(event.target)) { closePickers.forEach(close => close()); restoreBackground(); previousFocus?.isConnected && previousFocus.focus({preventScroll:true}); }
        }, options);
        form.addEventListener('ancore:task-team-updated', event => {
            version++; requestController?.abort(); display(event.detail);
        }, options);
        if (isTask) load(form.dataset.taskTeamUrl);
        else {
            const id = elements[`${kind}_id`].value;
            const access = JSON.parse(document.getElementById(`${kind}-access-data`)?.textContent || '{}')[id];
            if (id && access) { elements.visibility.disabled = !access.canManage; load(access.teamUrl); }
        }
        return () => { version++; requestController?.abort(); controller.abort(); clearPickers(); restoreBackground(); };
    }
    function init() {
        cleanup();
        if (document.querySelector('[data-react-root="page"]')) { cleanup = () => {}; return; }
        const cleanups = ['project', 'section', 'task'].map(initTeam);
        cleanup = () => cleanups.forEach(close => close());
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
    document.addEventListener('ancore:content-loaded', init);
})();
