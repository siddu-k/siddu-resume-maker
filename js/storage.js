(function (global) {
    'use strict';

    const app = (global.ResumeApp = global.ResumeApp || {});
    const STORAGE_KEY = 'siddu_resume_builder_v5';
    const LEGACY_KEYS = [
        'siddu_resume_builder_v1',
        'siddu_resume_builder_v2',
        'siddu_resume_builder_v3',
        'siddu_resume_builder_v4'
    ];

    const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'SPAN', 'FONT', 'A', 'BR']);
    const STRIP_COMPLETELY = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED']);

    function isSafeUrl(url) {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return true;
        if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
            return true;
        }
        const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
        if (
            normalized.startsWith('javascript:') ||
            normalized.startsWith('vbscript:') ||
            normalized.startsWith('data:')
        ) {
            return false;
        }
        return true;
    }

    function sanitizeUrl(url, fallback) {
        if (url === null || url === undefined) return fallback !== undefined ? fallback : null;
        const str = String(url).trim();
        return isSafeUrl(str) ? str : '#';
    }

    function sanitizeNode(node, doc) {
        if (node.nodeType === 3) {
            return doc.createTextNode(node.nodeValue);
        }
        if (node.nodeType !== 1) {
            return null;
        }

        const tag = node.tagName.toUpperCase();
        if (STRIP_COMPLETELY.has(tag)) {
            return null;
        }

        if (!ALLOWED_TAGS.has(tag)) {
            const frag = doc.createDocumentFragment();
            Array.from(node.childNodes).forEach((child) => {
                const cleanChild = sanitizeNode(child, doc);
                if (cleanChild) frag.appendChild(cleanChild);
            });
            return frag;
        }

        const cleanEl = doc.createElement(tag.toLowerCase());

        if (tag === 'A') {
            const href = node.getAttribute('href');
            cleanEl.setAttribute('href', isSafeUrl(href || '') ? (href || '#') : '#');
            if (node.getAttribute('target') === '_blank') {
                cleanEl.setAttribute('target', '_blank');
                cleanEl.setAttribute('rel', node.getAttribute('rel') || 'noopener noreferrer');
            }
            const cls = node.getAttribute('class');
            if (cls) cleanEl.setAttribute('class', cls);
            const ce = node.getAttribute('contenteditable');
            if (ce === 'false' || ce === 'true') {
                cleanEl.setAttribute('contenteditable', ce);
            }
        } else if (tag === 'FONT') {
            const size = node.getAttribute('size');
            if (size) cleanEl.setAttribute('size', size);
            const color = node.getAttribute('color');
            if (color) cleanEl.setAttribute('color', color);
        } else {
            const cls = node.getAttribute('class');
            if (cls) cleanEl.setAttribute('class', cls);
        }

        Array.from(node.childNodes).forEach((child) => {
            const cleanChild = sanitizeNode(child, doc);
            if (cleanChild) cleanEl.appendChild(cleanChild);
        });

        return cleanEl;
    }

    function sanitizeRichText(input) {
        if (input === null || input === undefined) return '';
        const str = String(input);
        if (!str) return '';

        if (typeof DOMParser === 'undefined') {
            return str;
        }

        const parser = new DOMParser();
        const parsed = parser.parseFromString(`<div>${str}</div>`, 'text/html');
        const wrapper = parsed.body.firstElementChild;
        if (!wrapper) return '';

        const outDoc = parsed;
        const container = outDoc.createElement('div');
        Array.from(wrapper.childNodes).forEach((child) => {
            const cleanChild = sanitizeNode(child, outDoc);
            if (cleanChild) container.appendChild(cleanChild);
        });
        return container.innerHTML;
    }

    function sanitizePlainText(input, fallback) {
        if (input === null || input === undefined) {
            return fallback !== undefined ? String(fallback) : '';
        }
        return String(input);
    }

    function normalizeContactRows(rawRows, defaultRows) {
        if (!Array.isArray(rawRows)) {
            return app.cloneData(defaultRows);
        }
        return rawRows
            .filter((row) => Array.isArray(row))
            .map((row) =>
                row
                    .filter((item) => item && typeof item === 'object')
                    .map((item) => ({
                        field: sanitizePlainText(item.field, ''),
                        text: sanitizeRichText(item.text),
                        href: item.href === null || item.href === undefined ? null : sanitizeUrl(item.href, '#'),
                        itemprop: item.itemprop ? sanitizePlainText(item.itemprop) : null,
                        ariaLabel: item.ariaLabel ? sanitizePlainText(item.ariaLabel) : null
                    }))
            );
    }

    function normalizeSection(sec, idx) {
        const type = sanitizePlainText(sec.type, 'text').toLowerCase();
        const normalized = {
            id: sanitizePlainText(sec.id, `section-${idx + 1}`),
            type,
            title: sanitizeRichText(sec.title || 'Section'),
            visible: sec.visible !== false
        };

        if (type === 'skills') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items
                      .filter((item) => item && typeof item === 'object')
                      .map((item) => ({
                          label: sanitizeRichText(item.label),
                          value: sanitizeRichText(item.value)
                      }))
                : [];
        } else if (type === 'experience') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items
                      .filter((item) => item && typeof item === 'object')
                      .map((item) => ({
                          title: sanitizeRichText(item.title),
                          dates: sanitizeRichText(item.dates),
                          bullets: Array.isArray(item.bullets)
                              ? item.bullets.map((b) => sanitizeRichText(b))
                              : []
                      }))
                : [];
        } else if (type === 'projects') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items
                      .filter((item) => item && typeof item === 'object')
                      .map((item) => ({
                          name: sanitizeRichText(item.name),
                          stack: sanitizeRichText(item.stack),
                          linkLabel: sanitizeRichText(item.linkLabel || 'GitHub'),
                          linkHref: sanitizeUrl(item.linkHref, '#'),
                          bullets: Array.isArray(item.bullets)
                              ? item.bullets.map((b) => sanitizeRichText(b))
                              : []
                      }))
                : [];
        } else if (type === 'achievements') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items
                      .filter((item) => item && typeof item === 'object')
                      .map((item) => ({
                          bullets: Array.isArray(item.bullets)
                              ? item.bullets.map((b) => sanitizeRichText(b))
                              : []
                      }))
                : [];
        } else if (type === 'certifications') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items.map((cert) => sanitizeRichText(cert))
                : [];
        } else if (type === 'education') {
            normalized.items = Array.isArray(sec.items)
                ? sec.items
                      .filter((item) => item && typeof item === 'object')
                      .map((item) => ({
                          degree: sanitizeRichText(item.degree),
                          date: sanitizeRichText(item.date),
                          institution: sanitizeRichText(item.institution),
                          score: sanitizeRichText(item.score)
                      }))
                : [];
        } else {
            normalized.content = sanitizeRichText(sec.content || '');
        }

        return normalized;
    }

    function normalizeState(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new Error('Invalid resume JSON: root value must be an object.');
        }

        const hasBasics = raw.basics && typeof raw.basics === 'object';
        const hasSections = Array.isArray(raw.sections);
        if (!hasBasics && !hasSections) {
            throw new Error('Invalid resume JSON: expected "basics" object and "sections" array.');
        }

        const defaults = app.cloneData(app.DEFAULT_RESUME);
        const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
        const rawBasics = hasBasics ? raw.basics : defaults.basics;

        const state = {
            schemaVersion: Number.isInteger(raw.schemaVersion) ? raw.schemaVersion : defaults.schemaVersion,
            settings: {
                template: rawSettings.template === 'classic' ? 'classic' : 'modern',
                showRoleTitle:
                    typeof rawSettings.showRoleTitle === 'boolean'
                        ? rawSettings.showRoleTitle
                        : defaults.settings.showRoleTitle,
                blueSectionHeadings:
                    typeof rawSettings.blueSectionHeadings === 'boolean'
                        ? rawSettings.blueSectionHeadings
                        : defaults.settings.blueSectionHeadings,
                density: ['compact', 'normal', 'relaxed'].includes(rawSettings.density)
                    ? rawSettings.density
                    : defaults.settings.density
            },
            basics: {
                name: sanitizeRichText(rawBasics.name !== undefined ? rawBasics.name : defaults.basics.name),
                role: sanitizeRichText(rawBasics.role !== undefined ? rawBasics.role : defaults.basics.role),
                contactRows: normalizeContactRows(rawBasics.contactRows, defaults.basics.contactRows)
            },
            sections: hasSections
                ? raw.sections.filter((s) => s && typeof s === 'object').map((s, i) => normalizeSection(s, i))
                : defaults.sections
        };

        if (raw.meta && typeof raw.meta === 'object' && typeof raw.meta.updatedAt === 'string') {
            state.meta = { updatedAt: raw.meta.updatedAt };
        }

        return state;
    }

    function load() {
        try {
            const raw = global.localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                LEGACY_KEYS.forEach((key) => {
                    try {
                        global.localStorage.removeItem(key);
                    } catch (_e) {
                        // ignore cleanup errors
                    }
                });
                return app.cloneData(app.DEFAULT_RESUME);
            }
            const parsed = JSON.parse(raw);
            const normalized = normalizeState(parsed);
            if (normalized.schemaVersion < 3) {
                (normalized.sections || []).forEach((sec) => {
                    if (sec.type === 'projects' && Array.isArray(sec.items)) {
                        sec.items.forEach((item) => {
                            if (typeof item.linkLabel === 'string' && /^GitHub\s*(?:->|→)\s*$/i.test(item.linkLabel.trim())) {
                                item.linkLabel = 'GitHub';
                            }
                        });
                    }
                });
                normalized.schemaVersion = 3;
                save(normalized);
            }
            return normalized;
        } catch (err) {
            console.warn('Failed to load resume from localStorage, using defaults:', err);
            return app.cloneData(app.DEFAULT_RESUME);
        }
    }

    function save(state) {
        try {
            state.meta = { updatedAt: new Date().toISOString() };
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            return true;
        } catch (err) {
            console.warn('Failed to save resume to localStorage:', err);
            return false;
        }
    }

    function reset() {
        try {
            global.localStorage.removeItem(STORAGE_KEY);
        } catch (err) {
            console.warn('Failed to clear localStorage:', err);
        }
        return app.cloneData(app.DEFAULT_RESUME);
    }

    function exportJson(state, baseFileName) {
        const payload = JSON.stringify(state, null, 2);
        const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${baseFileName || 'Resume'}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function importJsonFile(file) {
        return new Promise((resolve, reject) => {
            if (!file) {
                reject(new Error('No file selected.'));
                return;
            }
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const parsed = JSON.parse(String(reader.result || ''));
                    const normalized = normalizeState(parsed);
                    save(normalized);
                    resolve(normalized);
                } catch (err) {
                    reject(err instanceof Error ? err : new Error('Failed to parse resume JSON file.'));
                }
            };
            reader.onerror = () => reject(new Error('Unable to read the selected file.'));
            reader.readAsText(file, 'utf-8');
        });
    }

    app.Storage = {
        STORAGE_KEY,
        isSafeUrl,
        sanitizeUrl,
        sanitizeRichText,
        normalizeState,
        load,
        save,
        reset,
        exportJson,
        importJsonFile
    };
})(window);
