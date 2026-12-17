(function (global) {
    const ICON_BY_TYPE = {
        image: 'file-image',
        pdf: 'file-text',
        document: 'file-text',
        archive: 'file-archive',
        default: 'file',
    };

    const TYPE_COLORS = {
        image: { color: '#1f2328', bg: '#ADD8E6' },
        pdf: { color: '#c2185b', bg: '#fce4ec' },
        document: { color: '#388e3c', bg: '#e8f5e8' },
        archive: { color: '#f57c00', bg: '#fff3e0' },
        default: { color: '#616161', bg: '#f5f5f5' },
    };

    const PAPERCLIP_SVG = '<i data-icon="paperclip" aria-hidden="true"></i>';
    const TRASH_SVG = '<i data-icon="trash-2" aria-hidden="true"></i>';

    function normalizeExt(ext) {
        if (!ext) return '';
        return String(ext).replace(/^\./, '').toLowerCase();
    }

    function extensionToTypeClass(ext) {
        const e = normalizeExt(ext);
        if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(e)) return 'image';
        if (e === 'pdf') return 'pdf';
        if (['doc', 'docx', 'xls', 'xlsx', 'txt', 'csv', 'rtf'].includes(e)) return 'document';
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'archive';
        return 'default';
    }

    function getIconName(typeClass) {
        return ICON_BY_TYPE[typeClass] || ICON_BY_TYPE.default;
    }

    function getTypeStyle(typeClass) {
        return TYPE_COLORS[typeClass] || TYPE_COLORS.default;
    }

    function iconHtml(typeClass, size) {
        size = size || 'md';
        const icon = getIconName(typeClass);
        return `<div class="attachment-icon attachment-icon--${size} ${typeClass}"><i data-icon="${icon}" aria-hidden="true"></i></div>`;
    }

    function iconHtmlByExtension(ext, size) {
        return iconHtml(extensionToTypeClass(ext), size);
    }

    function createCatalogIcon(row) {
        const sprite = document.body.dataset.documentIcons;
        if (!row || !sprite) return null;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        const use = document.createElementNS(ns, 'use');
        let symbol;
        svg.classList.add('ancore-icon');
        if (row.row_kind === 'library') {
            symbol = 'hard-drive';
            svg.classList.add('documents-drive-icon');
        } else if (row.row_kind === 'folder') {
            symbol = row.has_files ? 'folder-open' : 'folder';
            svg.classList.add('documents-folder-icon', row.has_files ? 'documents-folder-icon--filled' : 'documents-folder-icon--empty');
        } else {
            symbol = row.variant || 'generic';
            svg.classList.add('documents-type-icon', `documents-type-icon--${symbol}`);
        }
        if (row.color) svg.style.setProperty('--documents-icon-color', row.color);
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        use.setAttribute('href', `${sprite}#${symbol}`);
        svg.append(use);
        return svg;
    }

    function createIconElement(typeClass, size, variant) {
        const wrap = document.createElement('div');
        wrap.className = `attachment-icon attachment-icon--${size || 'md'} ${typeClass}`;
        const catalogIcon = variant && createCatalogIcon({ row_kind: 'document', variant });
        if (catalogIcon) {
            wrap.append(catalogIcon);
            return wrap;
        }
        const icon = global.AncoreIcons
            ? global.AncoreIcons.create(getIconName(typeClass))
            : document.createElement('i');
        if (!global.AncoreIcons) {
            icon.setAttribute('data-icon', getIconName(typeClass));
            icon.setAttribute('aria-hidden', 'true');
        }
        wrap.appendChild(icon);
        renderIcons(wrap);
        return wrap;
    }

    function createFileName(name) {
        const label = document.createElement('span');
        label.className = 'app-file-name';
        label.title = name;
        const dot = name.lastIndexOf('.');
        const split = dot > 0 && dot < name.length - 1 ? dot : name.length;
        const stem = document.createElement('span');
        stem.className = 'app-file-name__stem';
        stem.textContent = name.slice(0, split);
        label.append(stem);
        if (split < name.length) {
            const suffix = document.createElement('span');
            suffix.className = 'app-file-name__extension';
            suffix.textContent = name.slice(split);
            label.append(suffix);
        }
        return label;
    }

    function renderIcons(root) {
        if (global.AncoreIcons) {
            requestAnimationFrame(() => global.AncoreIcons.render(root || document));
        }
    }

    global.AttachmentIcons = {
        ICON_BY_TYPE,
        extensionToTypeClass,
        getIconName,
        getTypeStyle,
        iconHtml,
        iconHtmlByExtension,
        createCatalogIcon,
        createIconElement,
        createFileName,
        PAPERCLIP: 'paperclip',
        PAPERCLIP_SVG,
        UPLOAD: 'cloud-upload',
        TRASH_SVG,
        render: renderIcons,
    };
})(typeof window !== 'undefined' ? window : globalThis);
