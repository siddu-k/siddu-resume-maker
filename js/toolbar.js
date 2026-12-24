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

    function init(options) {
        const resumeContainer = options.resumeContainer;
        const onMutate = typeof options.onMutate === 'function' ? options.onMutate : function () {};

        const toolbar = document.getElementById('floating-toolbar');
        const urlEditor = document.getElementById('url-editor-container');
        const urlInput = document.getElementById('link-url-input');
        const fontSizeSelect = document.getElementById('toolbar-font-size');
        const linkToggleBtn = document.getElementById('toolbar-link-btn');

        let currentLinkElement = null;

        function hide() {
            if (toolbar) toolbar.style.display = 'none';
        }

        function formatDoc(cmd, val) {
            document.execCommand(cmd, false, val !== undefined ? val : null);
            onMutate();
        }

        function updateCurrentLink(val) {
            if (!currentLinkElement) return;
            const safeUrl = app.Storage.sanitizeUrl(val, '#');
            currentLinkElement.setAttribute('href', safeUrl);
            onMutate();
        }

        function toggleUrlEditor() {
            if (!urlEditor || !urlInput) return;
            if (urlEditor.classList.contains('hidden')) {
                urlEditor.classList.remove('hidden');
                urlInput.focus();
            } else {
                urlEditor.classList.add('hidden');
            }
        }

        function positionToolbarAtRect(rect, customTopOffset) {
            if (!toolbar || !rect) return;
            toolbar.style.display = 'flex';
            const toolbarW = toolbar.offsetWidth || 220;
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

        function handleSelection(e) {
            if (!toolbar) return;
            if (e && e.target && toolbar.contains(e.target)) return;

            const selection = window.getSelection();
            if (!selection) return;

            const anchorNode = selection.anchorNode;
            const target = anchorNode ? (anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode) : null;
            const link = target ? target.closest('#resume a') : null;

            if (link && link.isContentEditable) {
                currentLinkElement = link;
                if (urlEditor) urlEditor.classList.remove('hidden');
                if (urlInput) urlInput.value = link.getAttribute('href') || '';
                positionToolbar(link, 12);
                return;
            } else {
                if (urlEditor) urlEditor.classList.add('hidden');
                currentLinkElement = null;
            }

            if (!selection.rangeCount || selection.isCollapsed) {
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
            const containerNode = range.commonAncestorContainer;
            const parent = containerNode.nodeType === 3 ? containerNode.parentElement : containerNode;
            if (parent && parent.closest('#resume .editable')) {
                positionToolbarAtRect(range.getBoundingClientRect(), 12);
            }
        }

        // Toolbar button listeners
        if (toolbar) {
            toolbar.querySelectorAll('[data-format-cmd]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    formatDoc(btn.getAttribute('data-format-cmd'));
                });
            });
        }

        if (fontSizeSelect) {
            fontSizeSelect.addEventListener('change', (e) => {
                formatDoc('fontSize', e.target.value);
            });
        }

        if (linkToggleBtn) {
            linkToggleBtn.addEventListener('click', toggleUrlEditor);
        }

        if (urlInput) {
            urlInput.addEventListener('input', (e) => {
                updateCurrentLink(e.target.value);
            });
        }

        // Global selection listeners
        document.addEventListener('mouseup', handleSelection);
        document.addEventListener('keyup', handleSelection);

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

        // Prevent navigation when clicking editable links so the URL editor opens instead
        resumeContainer.addEventListener('click', (e) => {
            const link = e.target.closest('a');
            if (link && link.isContentEditable) {
                e.preventDefault();
                handleSelection(e);
            }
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

        return { hide };
    }

    app.Toolbar = { init };
})(window);
