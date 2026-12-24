(function (global) {
    'use strict';

    const app = (global.ResumeApp = global.ResumeApp || {});

    document.addEventListener('DOMContentLoaded', () => {
        const resumeEl = document.getElementById('resume');
        const zoomWrapper = document.getElementById('resume-zoom-wrapper');
        const stageViewport = document.getElementById('stage-viewport');
        const stageInner = document.getElementById('resume-stage-inner');
        const a4Probe = document.getElementById('a4-height-probe');

        const saveStatusEl = document.getElementById('save-status');
        const sidebarSectionsList = document.getElementById('sidebar-sections-list');
        const addSummaryBtn = document.getElementById('btn-add-summary');

        const pageFitLabel = document.getElementById('page-fit-label');
        const pageFitStatus = document.getElementById('page-fit-status');
        const pageFitBar = document.getElementById('page-fit-bar');
        const pageFitTrack = document.getElementById('page-fit-track');
        const filenamePreviewEl = document.getElementById('doc-filename-preview');

        const zoomOutBtn = document.getElementById('btn-zoom-out');
        const zoomInBtn = document.getElementById('btn-zoom-in');
        const zoomFitBtn = document.getElementById('btn-zoom-fit');
        const zoomLabelEl = document.getElementById('zoom-level-label');

        const templateBtns = document.querySelectorAll('[data-template-option]');
        const densityBtns = document.querySelectorAll('[data-density-option]');
        const roleCheckbox = document.getElementById('show-role-title');
        const blueCheckbox = document.getElementById('blue-section-headings');

        const exportJsonBtn = document.getElementById('btn-export-json');
        const importJsonBtn = document.getElementById('btn-import-json');
        const importFileInput = document.getElementById('json-import-input');
        const resetBtn = document.getElementById('btn-reset');
        const docxBtn = document.getElementById('btn-download-docx');
        const printBtn = document.getElementById('btn-print-pdf');

        const atsCheckBtn = document.getElementById('btn-ats-check');
        const atsModal = document.getElementById('ats-modal');
        const atsCloseBtn = document.getElementById('btn-close-ats-modal');
        const atsChecklist = document.getElementById('ats-checklist');
        const atsPlainText = document.getElementById('ats-plain-text');
        const atsScoreBadge = document.getElementById('ats-score-badge');
        const copyAtsTextBtn = document.getElementById('btn-copy-ats-text');

        const printGuideModal = document.getElementById('print-guide-modal');
        const closePrintModalBtn = document.getElementById('btn-close-print-modal');
        const cancelPrintModalBtn = document.getElementById('btn-cancel-print-modal');
        const confirmPrintPdfBtn = document.getElementById('btn-confirm-print-pdf');

        if (!resumeEl) return;

        let state = app.Storage.load();
        let saveTimer = null;
        let currentZoom = 1;

        function setSaveStatus(label, statusClass) {
            if (!saveStatusEl) return;
            saveStatusEl.textContent = label;
            saveStatusEl.className = `save-status${statusClass ? ' ' + statusClass : ''}`;
        }

        function updateFilenamePreview() {
            if (!filenamePreviewEl) return;
            filenamePreviewEl.textContent = `${app.Exporter.getFileName()}.pdf`;
        }

        function applyZoom(scale) {
            currentZoom = Math.min(1.25, Math.max(0.7, Math.round(scale * 100) / 100));
            if (zoomWrapper) {
                zoomWrapper.style.transform = `scale(${currentZoom})`;
                const naturalHeight = resumeEl.offsetHeight || 0;
                zoomWrapper.style.height = naturalHeight ? `${Math.ceil(naturalHeight * currentZoom)}px` : '';
            }
            if (zoomLabelEl) {
                zoomLabelEl.textContent = `${Math.round(currentZoom * 100)}%`;
            }
        }

        function fitZoomToStage() {
            const availableWidth = (stageInner ? stageInner.clientWidth : (stageViewport ? stageViewport.clientWidth : 900)) - 48;
            const sheetWidth = resumeEl.offsetWidth || 794;
            if (availableWidth <= 0 || sheetWidth <= 0) return;
            const fitScale = Math.min(1, Math.max(0.7, Math.floor((availableWidth / sheetWidth) * 20) / 20));
            applyZoom(fitScale);
        }

        function updatePageFit() {
            const a4Px = a4Probe ? a4Probe.getBoundingClientRect().height : 1122.5;
            const safeA4 = a4Px > 100 ? a4Px : 1122.5;
            const contentPx = resumeEl.scrollHeight || resumeEl.offsetHeight || 0;
            const pct = Math.round((contentPx / safeA4) * 100);
            const isOver = contentPx > safeA4 + 2;

            resumeEl.classList.toggle('is-overflowing', isOver);

            if (pageFitBar) {
                pageFitBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
                pageFitBar.classList.toggle('is-over', isOver);
            }
            if (pageFitTrack) {
                pageFitTrack.setAttribute('aria-valuenow', String(Math.min(100, Math.max(0, pct))));
            }
            if (pageFitStatus) {
                pageFitStatus.textContent = isOver ? 'Over 1 page' : 'Fits 1 page';
                pageFitStatus.classList.toggle('is-over', isOver);
            }
            if (pageFitLabel) {
                if (isOver) {
                    const overflowMm = Math.max(1, Math.round(((contentPx - safeA4) / safeA4) * 297));
                    pageFitLabel.textContent = `Overflows 1 page (+${overflowMm} mm) · Try Compact density`;
                } else {
                    pageFitLabel.textContent = `1 page · ${pct}% full`;
                }
            }

            // Keep scaled wrapper height aligned with actual content height
            if (zoomWrapper) {
                const naturalHeight = resumeEl.offsetHeight || 0;
                zoomWrapper.style.height = naturalHeight ? `${Math.ceil(naturalHeight * currentZoom)}px` : '';
            }
        }

        function renderAll() {
            app.Renderer.renderResume(resumeEl, state);
            app.Renderer.renderSidebarSections(sidebarSectionsList, state);
            updateFilenamePreview();
            requestAnimationFrame(updatePageFit);
        }

        function persistNow(label) {
            state = app.Renderer.extractStateFromDOM(resumeEl, state);
            const ok = app.Storage.save(state);
            app.Renderer.updateJsonLd(state);
            app.Renderer.renderSidebarSections(sidebarSectionsList, state);
            updateFilenamePreview();
            requestAnimationFrame(updatePageFit);
            setSaveStatus(ok ? (label || 'Saved') : 'Save failed', ok ? 'saved' : 'error');
            return ok;
        }

        function scheduleSave() {
            setSaveStatus('Saving...', 'saving');
            if (saveTimer) clearTimeout(saveTimer);
            saveTimer = setTimeout(() => {
                saveTimer = null;
                persistNow('Saved');
            }, 300);
        }

        function scrollToAndHighlight(sectionId) {
            const target = resumeEl.querySelector(`section[data-section-id="${sectionId}"]`);
            if (!target) return;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.remove('is-highlighted');
            void target.offsetWidth;
            target.classList.add('is-highlighted');
            setTimeout(() => target.classList.remove('is-highlighted'), 1200);
        }

        function mutateStateAndRender(mutator, scrollSectionId) {
            if (saveTimer) {
                clearTimeout(saveTimer);
                saveTimer = null;
            }
            state = app.Renderer.extractStateFromDOM(resumeEl, state);
            mutator(state);
            const ok = app.Storage.save(state);
            toolbarCtrl.hide();
            renderAll();
            setSaveStatus(ok ? 'Saved' : 'Save failed', ok ? 'saved' : 'error');
            if (scrollSectionId) {
                requestAnimationFrame(() => scrollToAndHighlight(scrollSectionId));
            }
        }

        // Initialize floating toolbar & keyboard editing UX
        const toolbarCtrl = app.Toolbar.init({
            resumeContainer: resumeEl,
            onMutate: scheduleSave
        });

        // Initial render + initial fit
        renderAll();
        setSaveStatus(state.meta && state.meta.updatedAt ? 'Autosaved' : 'Ready', 'saved');
        if (window.innerWidth >= 1100 && window.innerWidth < 1260) {
            requestAnimationFrame(fitZoomToStage);
        }

        // Observe resume height changes live
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(() => updatePageFit());
            ro.observe(resumeEl);
        }

        // Debounced autosave on inline edits
        resumeEl.addEventListener('input', scheduleSave);

        // Delegated add / delete actions on resume canvas
        resumeEl.addEventListener('click', (e) => {
            const actionBtn = e.target.closest('[data-action]');
            if (!actionBtn) return;

            const action = actionBtn.getAttribute('data-action');
            const sectionId = actionBtn.getAttribute('data-section-id');
            if (!sectionId) return;

            mutateStateAndRender((draft) => {
                const section = (draft.sections || []).find((s) => s.id === sectionId);
                if (!section) return;

                if (action === 'add-item') {
                    const template = app.ITEM_TEMPLATES[section.type];
                    if (template === undefined) return;
                    if (!Array.isArray(section.items)) section.items = [];
                    section.items.push(app.cloneData(template));
                } else if (action === 'delete-item') {
                    const itemIndex = Number(actionBtn.getAttribute('data-item-index'));
                    if (!Array.isArray(section.items) || Number.isNaN(itemIndex)) return;
                    section.items.splice(itemIndex, 1);
                }
            });
        });

        // Sidebar sections organizer actions
        if (sidebarSectionsList) {
            sidebarSectionsList.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-sidebar-action]');
                if (!btn) return;

                const action = btn.getAttribute('data-sidebar-action');
                const sectionId = btn.getAttribute('data-section-id');
                if (!sectionId) return;

                if (action === 'scroll-to') {
                    scrollToAndHighlight(sectionId);
                    return;
                }

                if (action === 'toggle-visibility') {
                    mutateStateAndRender((draft) => {
                        const sec = (draft.sections || []).find((s) => s.id === sectionId);
                        if (sec) sec.visible = sec.visible === false;
                    });
                    return;
                }

                if (action === 'move-up' || action === 'move-down') {
                    mutateStateAndRender((draft) => {
                        const idx = (draft.sections || []).findIndex((s) => s.id === sectionId);
                        if (idx === -1) return;
                        const swapIdx = action === 'move-up' ? idx - 1 : idx + 1;
                        if (swapIdx < 0 || swapIdx >= draft.sections.length) return;
                        const tmp = draft.sections[idx];
                        draft.sections[idx] = draft.sections[swapIdx];
                        draft.sections[swapIdx] = tmp;
                    }, sectionId);
                    return;
                }

                if (action === 'add-item') {
                    mutateStateAndRender((draft) => {
                        const sec = (draft.sections || []).find((s) => s.id === sectionId);
                        if (!sec) return;
                        const template = app.ITEM_TEMPLATES[sec.type];
                        if (template === undefined) return;
                        sec.visible = true;
                        if (!Array.isArray(sec.items)) sec.items = [];
                        sec.items.push(app.cloneData(template));
                    }, sectionId);
                }
            });
        }

        // Optional + Summary button
        if (addSummaryBtn) {
            addSummaryBtn.addEventListener('click', () => {
                mutateStateAndRender((draft) => {
                    const existing = (draft.sections || []).find((s) => s.type === 'summary');
                    if (existing) {
                        existing.visible = true;
                    } else {
                        draft.sections.unshift(app.cloneData(app.SUMMARY_SECTION_TEMPLATE));
                    }
                }, 'summary');
            });
        }

        // Appearance: Template segmented control
        templateBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextTemplate = btn.getAttribute('data-template-option') === 'classic' ? 'classic' : 'modern';
                mutateStateAndRender((draft) => {
                    draft.settings.template = nextTemplate;
                });
            });
        });

        // Appearance: Density segmented control
        densityBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const density = btn.getAttribute('data-density-option');
                if (!['compact', 'normal', 'relaxed'].includes(density)) return;
                state.settings.density = density;
                app.Renderer.applySettings(resumeEl, state.settings);
                persistNow('Saved');
            });
        });

        if (roleCheckbox) {
            roleCheckbox.addEventListener('change', (e) => {
                state.settings.showRoleTitle = Boolean(e.target.checked);
                app.Renderer.applySettings(resumeEl, state.settings);
                persistNow('Saved');
            });
        }

        if (blueCheckbox) {
            blueCheckbox.addEventListener('change', (e) => {
                state.settings.blueSectionHeadings = Boolean(e.target.checked);
                app.Renderer.applySettings(resumeEl, state.settings);
                persistNow('Saved');
            });
        }

        // Zoom controls
        if (zoomOutBtn) {
            zoomOutBtn.addEventListener('click', () => applyZoom(currentZoom - 0.1));
        }
        if (zoomInBtn) {
            zoomInBtn.addEventListener('click', () => applyZoom(currentZoom + 0.1));
        }
        if (zoomFitBtn) {
            zoomFitBtn.addEventListener('click', fitZoomToStage);
        }

        // JSON export / import / reset
        if (exportJsonBtn) {
            exportJsonBtn.addEventListener('click', () => {
                persistNow('Saved');
                app.Storage.exportJson(state, app.Exporter.getFileName());
            });
        }

        if (importJsonBtn && importFileInput) {
            importJsonBtn.addEventListener('click', () => {
                importFileInput.click();
            });

            importFileInput.addEventListener('change', async (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                try {
                    const imported = await app.Storage.importJsonFile(file);
                    state = imported;
                    if (saveTimer) {
                        clearTimeout(saveTimer);
                        saveTimer = null;
                    }
                    toolbarCtrl.hide();
                    renderAll();
                    setSaveStatus('Imported & saved', 'saved');
                } catch (err) {
                    setSaveStatus('Import failed', 'error');
                    alert(err.message || 'Invalid resume JSON file.');
                } finally {
                    importFileInput.value = '';
                }
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                const confirmed = confirm(
                    'Reset your resume back to the default template? Any unsaved local edits not exported to JSON will be lost.'
                );
                if (!confirmed) return;
                if (saveTimer) {
                    clearTimeout(saveTimer);
                    saveTimer = null;
                }
                state = app.Storage.reset();
                toolbarCtrl.hide();
                renderAll();
                setSaveStatus('Reset to default', 'saved');
            });
        }

        // Export buttons
        if (docxBtn) {
            docxBtn.addEventListener('click', async () => {
                persistNow('Saved');
                const originalHtml = docxBtn.innerHTML;
                docxBtn.disabled = true;
                docxBtn.textContent = 'Generating...';
                try {
                    await app.Exporter.downloadDocx(state);
                } catch (err) {
                    console.error('DOCX export failed:', err);
                    alert('Failed to generate .DOCX file: ' + (err && err.message ? err.message : 'Unknown error'));
                } finally {
                    docxBtn.innerHTML = originalHtml;
                    docxBtn.disabled = false;
                }
            });
        }

        function openPrintGuideModal() {
            persistNow('Saved');
            if (!printGuideModal) {
                app.Exporter.triggerPrint();
                return;
            }
            printGuideModal.classList.remove('hidden');
            if (confirmPrintPdfBtn) confirmPrintPdfBtn.focus();
        }

        function closePrintGuideModal() {
            if (printGuideModal) printGuideModal.classList.add('hidden');
        }

        if (printBtn) {
            printBtn.addEventListener('click', openPrintGuideModal);
        }

        if (closePrintModalBtn) {
            closePrintModalBtn.addEventListener('click', closePrintGuideModal);
        }

        if (cancelPrintModalBtn) {
            cancelPrintModalBtn.addEventListener('click', closePrintGuideModal);
        }

        if (confirmPrintPdfBtn) {
            confirmPrintPdfBtn.addEventListener('click', () => {
                closePrintGuideModal();
                app.Exporter.triggerPrint();
            });
        }

        if (printGuideModal) {
            printGuideModal.addEventListener('click', (e) => {
                if (e.target === printGuideModal) closePrintGuideModal();
            });
        }

        // ATS Readiness & Text Preview Modal
        function openAtsModal() {
            persistNow('Saved');
            if (!atsModal || !app.Exporter.analyzeAts) return;
            const report = app.Exporter.analyzeAts(state);

            if (atsScoreBadge) {
                atsScoreBadge.textContent = `${report.scorePct}% ready`;
                atsScoreBadge.classList.toggle('is-warn', report.scorePct < 100);
            }

            if (atsChecklist) {
                atsChecklist.innerHTML = '';
                report.checks.forEach((check) => {
                    const card = document.createElement('div');
                    card.className = `ats-check-item${check.pass ? '' : ' is-warn'}`;

                    const head = document.createElement('div');
                    head.className = 'ats-check-head';
                    const dot = document.createElement('span');
                    dot.className = 'ats-check-dot';
                    const lbl = document.createElement('span');
                    lbl.textContent = check.label;
                    head.appendChild(dot);
                    head.appendChild(lbl);

                    const detail = document.createElement('div');
                    detail.className = 'ats-check-detail';
                    detail.textContent = check.detail;

                    card.appendChild(head);
                    card.appendChild(detail);
                    atsChecklist.appendChild(card);
                });
            }

            if (atsPlainText) {
                atsPlainText.textContent = report.plainText;
            }

            atsModal.classList.remove('hidden');
        }

        function closeAtsModal() {
            if (atsModal) atsModal.classList.add('hidden');
        }

        if (atsCheckBtn) {
            atsCheckBtn.addEventListener('click', openAtsModal);
        }

        if (atsCloseBtn) {
            atsCloseBtn.addEventListener('click', closeAtsModal);
        }

        if (atsModal) {
            atsModal.addEventListener('click', (e) => {
                if (e.target === atsModal) closeAtsModal();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (atsModal && !atsModal.classList.contains('hidden')) {
                    closeAtsModal();
                }
                if (printGuideModal && !printGuideModal.classList.contains('hidden')) {
                    closePrintGuideModal();
                }
            }
        });

        if (copyAtsTextBtn) {
            copyAtsTextBtn.addEventListener('click', async () => {
                const text = atsPlainText ? atsPlainText.textContent : '';
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(text);
                    } else {
                        const ta = document.createElement('textarea');
                        ta.value = text;
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        ta.remove();
                    }
                    const orig = copyAtsTextBtn.textContent;
                    copyAtsTextBtn.textContent = 'Copied';
                    setTimeout(() => {
                        copyAtsTextBtn.textContent = orig;
                    }, 1500);
                } catch (_err) {
                    alert('Could not copy text. Select the text manually and press Ctrl+C.');
                }
            });
        }
    });
})(window);
