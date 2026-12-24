(function (global) {
    'use strict';

    const app = (global.ResumeApp = global.ResumeApp || {});

    function placeCaretInElement(el, atEnd) {
        const range = document.createRange();
        const selection = window.getSelection();
        range.selectNodeContents(el);
        range.collapse(!atEnd);
        selection.removeAllRanges();
        selection.addRange(range);
    }

    function normalizeInputUrl(raw) {
        if (typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed) return '';
        if (app.Storage && app.Storage.isSafeUrl && !app.Storage.isSafeUrl(trimmed)) {
            return '#';
        }
        let candidate = trimmed;
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
            candidate = `mailto:${candidate}`;
        } else if (!/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(candidate)) {
            candidate = `https://${candidate}`;
        }
        return app.Storage && app.Storage.sanitizeUrl ? app.Storage.sanitizeUrl(candidate, '#') : candidate;
    }

    function init(options) {
        const resumeContainer = options.resumeContainer;
        const onMutate = typeof options.onMutate === 'function' ? options.onMutate : function () {};

        const toolbar = document.getElementById('floating-toolbar');
        const urlEditor = document.getElementById('url-editor-container');
        const urlInput = document.getElementById('link-url-input');
        const applyLinkBtn = document.getElementById('btn-link-apply');
        const removeLinkBtn = document.getElementById('btn-link-remove');
        const closeLinkBtn = document.getElementById('btn-link-close');
        const fontSizeSelect = document.getElementById('toolbar-font-size');
        const linkToggleBtn = document.getElementById('toolbar-link-btn');

        let currentLinkElement = null;
        let savedRange = null;
        let lastAnchorRect = null;

        function setPendingHighlight(range) {
            try {
                if (!global.CSS || !global.CSS.highlights || typeof global.Highlight !== 'function') return;
                if (range && !range.collapsed) {
                    global.CSS.highlights.set('pending-link', new global.Highlight(range));
                } else {
                    global.CSS.highlights.delete('pending-link');
                }
            } catch (_err) {
                // ignore if CSS Custom Highlight API unsupported
            }
        }

        function clearPendingHighlight() {
            try {
                if (global.CSS && global.CSS.highlights) {
                    global.CSS.highlights.delete('pending-link');
                }
            } catch (_err) {
                // ignore
            }
        }

        function captureRange() {
            const selection = window.getSelection();
            if (!selection || !selection.rangeCount) return null;
            const range = selection.getRangeAt(0);
            const node = range.commonAncestorContainer;
            const el = node.nodeType === 3 ? node.parentElement : node;
            if (el && resumeContainer.contains(el) && el.closest('#resume .editable')) {
                savedRange = range.cloneRange();
                return savedRange;
            }
            return savedRange;
        }

        function restoreRange(range) {
            const targetRange = range || savedRange;
            if (!targetRange) return false;
            try {
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(targetRange);
                return true;
            } catch (_err) {
                return false;
            }
        }

        function syncFormatButtonStates() {
            if (!toolbar) return;
            toolbar.querySelectorAll('[data-format-cmd]').forEach((btn) => {
                const cmd = btn.getAttribute('data-format-cmd');
                let active = false;
                try {
                    active = Boolean(document.queryCommandState(cmd));
                } catch (_err) {
                    active = false;
                }
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-pressed', String(active));
            });
        }

        function hide() {
            clearPendingHighlight();
            if (urlEditor) urlEditor.classList.add('hidden');
            if (linkToggleBtn) linkToggleBtn.classList.remove('is-active');
            if (toolbar) toolbar.style.display = 'none';
            currentLinkElement = null;
            lastAnchorRect = null;
        }

        function positionToolbarAtRect(rect, customTopOffset) {
            if (!toolbar || !rect) return;
            lastAnchorRect = rect;
            toolbar.style.display = 'flex';
            const toolbarW = toolbar.offsetWidth || 240;
            const toolbarH = toolbar.offsetHeight || 42;
            const offset = customTopOffset !== undefined ? customTopOffset : 12;

            const rawLeft = rect.left + rect.width / 2 - toolbarW / 2;
            const maxLeft = Math.max(10, window.innerWidth - toolbarW - 10);
            toolbar.style.left = `${Math.min(maxLeft, Math.max(10, rawLeft))}px`;

            let topPos = rect.top - toolbarH - offset;
            if (topPos < 10) {
                topPos = rect.bottom + 10;
            }
            toolbar.style.top = `${topPos}px`;
        }

        function positionToolbar(el, customTopOffset) {
            if (!el) return;
            positionToolbarAtRect(el.getBoundingClientRect(), customTopOffset !== undefined ? customTopOffset : 12);
        }

        function openUrlEditor(anchorEl, shouldFocusInput) {
            if (!urlEditor || !urlInput) return;

            if (anchorEl) {
                currentLinkElement = anchorEl;
                const existingHref = anchorEl.getAttribute('href') || '';
                urlInput.value = existingHref === '#' ? '' : existingHref;
                if (removeLinkBtn) {
                    const showRemove = existingHref !== '#' || !anchorEl.classList.contains('editable');
                    removeLinkBtn.classList.toggle('hidden', !showRemove);
                }
            } else {
                const range = captureRange();
                if (!range) return;
                urlInput.value = '';
                if (removeLinkBtn) removeLinkBtn.classList.add('hidden');
                setPendingHighlight(range);
            }

            urlEditor.classList.remove('hidden');
            if (linkToggleBtn) linkToggleBtn.classList.add('is-active');

            if (anchorEl) {
                positionToolbar(anchorEl, 12);
            } else if (savedRange) {
                const r = savedRange.getBoundingClientRect();
                positionToolbarAtRect(r && (r.width || r.height) ? r : lastAnchorRect, 12);
            } else if (lastAnchorRect) {
                positionToolbarAtRect(lastAnchorRect, 12);
            }

            if (shouldFocusInput) {
                setTimeout(() => {
                    urlInput.focus();
                    urlInput.select();
                }, 0);
            }
        }

        function closeUrlEditor(restoreFocus) {
            clearPendingHighlight();
            if (urlEditor) urlEditor.classList.add('hidden');
            if (linkToggleBtn) linkToggleBtn.classList.toggle('is-active', Boolean(currentLinkElement));

            if (restoreFocus && savedRange) {
                restoreRange(savedRange);
                const r = savedRange.getBoundingClientRect();
                if (r && (r.width || r.height)) {
                    positionToolbarAtRect(r, 12);
                    syncFormatButtonStates();
                    return;
                }
            }

            if (currentLinkElement) {
                positionToolbar(currentLinkElement, 12);
            } else if (
                document.activeElement &&
                document.activeElement.classList.contains('editable') &&
                resumeContainer.contains(document.activeElement)
            ) {
                positionToolbar(document.activeElement, 12);
            } else {
                hide();
            }
        }

        function unwrapAnchor(anchor) {
            const parent = anchor.parentNode;
            if (!parent) return;
            while (anchor.firstChild) {
                parent.insertBefore(anchor.firstChild, anchor);
            }
            parent.removeChild(anchor);
        }

        function removeLink() {
            clearPendingHighlight();
            if (!currentLinkElement) {
                closeUrlEditor(true);
                return;
            }

            if (!currentLinkElement.classList.contains('editable')) {
                const parent = currentLinkElement.parentElement;
                unwrapAnchor(currentLinkElement);
                currentLinkElement = null;
                if (parent) parent.normalize();
            } else {
                currentLinkElement.setAttribute('href', '#');
                currentLinkElement = null;
            }

            onMutate();
            hide();
        }

        function applyLink() {
            if (!urlInput) return;
            const rawVal = urlInput.value.trim();
            const normalized = normalizeInputUrl(rawVal);

            if (!normalized) {
                if (currentLinkElement) {
                    removeLink();
                } else {
                    closeUrlEditor(true);
                }
                return;
            }

            // Case 1: Editing an existing <a> element
            let targetAnchor = currentLinkElement;
            if (!targetAnchor && savedRange) {
                const node = savedRange.commonAncestorContainer;
                const el = node.nodeType === 3 ? node.parentElement : node;
                const existing = el ? el.closest('#resume a') : null;
                if (existing) targetAnchor = existing;
            }

            if (targetAnchor) {
                targetAnchor.setAttribute('href', normalized);
                if (!targetAnchor.classList.contains('editable')) {
                    targetAnchor.setAttribute('target', '_blank');
                    targetAnchor.setAttribute('rel', 'noopener noreferrer');
                    targetAnchor.classList.add('print-visible');
                    if (!targetAnchor.classList.contains('highlight-link') && !targetAnchor.classList.contains('github-link')) {
                        targetAnchor.classList.add('inline-link');
                    }
                    if (targetAnchor.getAttribute('contenteditable') === 'false') {
                        targetAnchor.removeAttribute('contenteditable');
                    }
                }
                clearPendingHighlight();
                if (urlEditor) urlEditor.classList.add('hidden');
                if (linkToggleBtn) linkToggleBtn.classList.add('is-active');
                positionToolbar(targetAnchor, 12);
                onMutate();
                return;
            }

            // Case 2: Embedding a new <a> on a saved text range
            if (!savedRange) {
                closeUrlEditor(false);
                return;
            }

            const newAnchor = document.createElement('a');
            newAnchor.setAttribute('href', normalized);
            newAnchor.className = 'print-visible inline-link';
            newAnchor.setAttribute('target', '_blank');
            newAnchor.setAttribute('rel', 'noopener noreferrer');

            restoreRange(savedRange);

            if (!savedRange.collapsed) {
                const frag = savedRange.extractContents();
                // Unwrap any nested <a> elements so anchors are never nested
                Array.from(frag.querySelectorAll('a')).forEach(unwrapAnchor);
                newAnchor.appendChild(frag);
                savedRange.insertNode(newAnchor);
            } else {
                newAnchor.textContent = rawVal;
                savedRange.insertNode(newAnchor);
            }

            // Select the newly created link cleanly
            const afterRange = document.createRange();
            afterRange.selectNodeContents(newAnchor);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(afterRange);
            savedRange = afterRange.cloneRange();
            currentLinkElement = newAnchor;

            clearPendingHighlight();
            if (urlEditor) urlEditor.classList.add('hidden');
            if (linkToggleBtn) linkToggleBtn.classList.add('is-active');
            positionToolbar(newAnchor, 12);
            onMutate();
        }

        function formatDoc(cmd, val) {
            if (savedRange) restoreRange(savedRange);
            document.execCommand(cmd, false, val !== undefined ? val : null);
            captureRange();
            syncFormatButtonStates();
            onMutate();
        }

        function handleSelection(e) {
            if (!toolbar) return;
            if (e && e.target && toolbar.contains(e.target)) return;

            clearPendingHighlight();
            const selection = window.getSelection();
            if (!selection || !selection.rangeCount) {
                if (
                    document.activeElement &&
                    document.activeElement.classList.contains('editable') &&
                    resumeContainer.contains(document.activeElement)
                ) {
                    positionToolbar(document.activeElement, 12);
                } else {
                    hide();
                }
                return;
            }

            const range = selection.getRangeAt(0);
            const anchorNode = selection.anchorNode;
            const target = anchorNode ? (anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode) : null;
            const link = target ? target.closest('#resume a') : null;

            if (link && resumeContainer.contains(link)) {
                savedRange = range.cloneRange();
                currentLinkElement = link;
                openUrlEditor(link, false);
                syncFormatButtonStates();
                return;
            }

            if (target && resumeContainer.contains(target) && target.closest('#resume .editable')) {
                savedRange = range.cloneRange();
                currentLinkElement = null;
                if (urlEditor) urlEditor.classList.add('hidden');
                if (linkToggleBtn) linkToggleBtn.classList.remove('is-active');
                syncFormatButtonStates();

                if (!selection.isCollapsed) {
                    positionToolbarAtRect(range.getBoundingClientRect(), 12);
                } else {
                    positionToolbar(document.activeElement || target.closest('#resume .editable'), 12);
                }
                return;
            }

            hide();
        }

        // Prevent toolbar buttons from stealing focus/selection from contenteditable
        if (toolbar) {
            toolbar.addEventListener('mousedown', (e) => {
                if (e.target === urlInput || e.target === fontSizeSelect || (fontSizeSelect && fontSizeSelect.contains(e.target))) {
                    return;
                }
                e.preventDefault();
            });

            toolbar.querySelectorAll('[data-format-cmd]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    formatDoc(btn.getAttribute('data-format-cmd'));
                });
            });
        }

        if (fontSizeSelect) {
            fontSizeSelect.addEventListener('mousedown', captureRange);
            fontSizeSelect.addEventListener('focus', captureRange);
            fontSizeSelect.addEventListener('change', (e) => {
                formatDoc('fontSize', e.target.value);
            });
        }

        if (linkToggleBtn) {
            linkToggleBtn.addEventListener('click', () => {
                if (urlEditor && !urlEditor.classList.contains('hidden')) {
                    closeUrlEditor(true);
                } else {
                    openUrlEditor(currentLinkElement, true);
                }
            });
        }

        if (applyLinkBtn) {
            applyLinkBtn.addEventListener('click', applyLink);
        }

        if (removeLinkBtn) {
            removeLinkBtn.addEventListener('click', removeLink);
        }

        if (closeLinkBtn) {
            closeLinkBtn.addEventListener('click', () => closeUrlEditor(true));
        }

        if (urlInput) {
            urlInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeUrlEditor(true);
                }
            });
        }

        // Dismiss toolbar when clicking outside both toolbar and resume canvas
        document.addEventListener('mousedown', (e) => {
            if (!toolbar || toolbar.style.display === 'none') return;
            if (toolbar.contains(e.target) || resumeContainer.contains(e.target)) return;
            hide();
        });

        // Global selection listeners
        document.addEventListener('mouseup', handleSelection);
        document.addEventListener('keyup', (e) => {
            if (urlInput && document.activeElement === urlInput) return;
            handleSelection(e);
        });

        // Hide toolbar on stage scroll so it never detaches from scrolled text
        const stageViewport = document.getElementById('stage-viewport');
        if (stageViewport) {
            stageViewport.addEventListener('scroll', hide, { passive: true });
        }
        window.addEventListener('scroll', hide, { passive: true });

        // Plain-text paste handler inside editable regions
        document.addEventListener('paste', (e) => {
            if (e.target && e.target.classList && e.target.classList.contains('editable')) {
                e.preventDefault();
                const clipboard = (e.originalEvent || e).clipboardData;
                const text = clipboard ? clipboard.getData('text/plain') : '';
                document.execCommand('insertText', false, text);
                onMutate();
            }
        });

        // Click any link inside resume to edit its URL (Ctrl/Cmd+Click opens it)
        resumeContainer.addEventListener('click', (e) => {
            const link = e.target.closest('a');
            if (!link || !resumeContainer.contains(link)) return;
            if (e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            currentLinkElement = link;
            openUrlEditor(link, false);
        });

        // Smart Enter / Backspace bullet editing UX
        resumeContainer.addEventListener('keydown', (e) => {
            const li = e.target.closest('ul.resume-list > li.editable');
            if (!li) return;

            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const newLi = document.createElement('li');
                newLi.className = 'editable';
                newLi.setAttribute('contenteditable', 'true');
                li.after(newLi);
                placeCaretInElement(newLi, false);
                onMutate();
                return;
            }

            if (e.key === 'Backspace' && (li.textContent || '').trim() === '') {
                const ul = li.parentElement;
                if (ul && ul.children.length > 1) {
                    e.preventDefault();
                    const prev = li.previousElementSibling;
                    const next = li.nextElementSibling;
                    li.remove();
                    if (prev) {
                        placeCaretInElement(prev, true);
                    } else if (next) {
                        placeCaretInElement(next, false);
                    }
                    onMutate();
                }
            }
        });

        return { hide, normalizeInputUrl };
    }

    app.Toolbar = { init, normalizeInputUrl };
})(window);
