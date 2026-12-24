(function (global) {
    'use strict';

    const app = (global.ResumeApp = global.ResumeApp || {});

    const CLASSIC_ORDER = {
        summary: 0,
        education: 1,
        experience: 2,
        projects: 3,
        certifications: 4,
        achievements: 5,
        skills: 6,
        text: 7
    };

    function getOrderedSections(sections, template) {
        const list = sections || [];
        if (template === 'classic') {
            return list
                .map((s, idx) => ({ s, idx }))
                .sort((a, b) => {
                    const oa = Object.prototype.hasOwnProperty.call(CLASSIC_ORDER, a.s.type) ? CLASSIC_ORDER[a.s.type] : 99;
                    const ob = Object.prototype.hasOwnProperty.call(CLASSIC_ORDER, b.s.type) ? CLASSIC_ORDER[b.s.type] : 99;
                    return oa !== ob ? oa - ob : a.idx - b.idx;
                })
                .map((entry) => entry.s);
        }
        return list;
    }

    function createAtsSpace() {
        const sp = el('span', 'ats-space', { 'aria-hidden': 'true' });
        sp.textContent = ' ';
        return sp;
    }

    function el(tag, className, attrs) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (attrs) {
            Object.keys(attrs).forEach((key) => {
                const value = attrs[key];
                if (value !== null && value !== undefined) {
                    node.setAttribute(key, String(value));
                }
            });
        }
        return node;
    }

    function setRichHtml(node, html) {
        node.innerHTML = app.Storage.sanitizeRichText(html);
    }

    function createDeleteControls(sectionId, itemIndex) {
        const controls = el('div', 'no-print controls');
        const btn = el('button', 'btn-action', {
            type: 'button',
            title: 'Remove entry',
            'data-action': 'delete-item',
            'data-section-id': sectionId,
            'data-item-index': itemIndex
        });
        btn.textContent = '✕';
        controls.appendChild(btn);
        return controls;
    }

    function createSectionHeading(section, hasAddButton) {
        if (!hasAddButton) {
            const title = el('h2', 'section-title editable', { contenteditable: 'true' });
            setRichHtml(title, section.title);
            return title;
        }

        const wrap = el('div', 'flex items-center mb-0.5');
        const title = el('h2', 'section-title w-full editable', { contenteditable: 'true' });
        setRichHtml(title, section.title);

        const addBtn = el('button', 'no-print btn-action btn-add', {
            type: 'button',
            title: `Add ${section.type} item`,
            'data-action': 'add-item',
            'data-section-id': section.id
        });
        addBtn.textContent = '+';

        wrap.appendChild(title);
        wrap.appendChild(addBtn);
        return wrap;
    }

    function renderHeader(basics) {
        const header = el('header', 'text-center mb-3', {
            itemscope: '',
            itemtype: 'https://schema.org/Person'
        });

        const nameEl = el('h1', 'text-2xl font-bold uppercase tracking-tight editable', {
            id: 'user-name',
            contenteditable: 'true'
        });
        setRichHtml(nameEl, basics.name);

        const roleEl = el('p', 'text-base text-gray-700 font-semibold editable', {
            id: 'user-role',
            contenteditable: 'true'
        });
        setRichHtml(roleEl, basics.role);

        const contactWrap = el('div', 'flex flex-col justify-center items-center gap-y-0.5 text-[0.76rem] text-gray-600 mt-0.5 font-bold');

        (basics.contactRows || []).forEach((row, rowIndex) => {
            const rowEl = el('div', 'flex flex-row flex-wrap justify-center items-center gap-x-1 whitespace-nowrap');
            row.forEach((item, colIndex) => {
                if (colIndex > 0) {
                    const sep = el('span');
                    sep.textContent = ' | ';
                    rowEl.appendChild(sep);
                }

                const attrs = {
                    contenteditable: 'true',
                    'data-row-index': rowIndex,
                    'data-col-index': colIndex
                };
                if (item.field) attrs['data-field'] = item.field;
                if (item.itemprop) attrs.itemprop = item.itemprop;
                if (item.ariaLabel) attrs['aria-label'] = item.ariaLabel;

                if (item.href !== null && item.href !== undefined) {
                    attrs.href = app.Storage.sanitizeUrl(item.href, '#');
                    const linkEl = el('a', 'editable print-visible', attrs);
                    setRichHtml(linkEl, item.text);
                    rowEl.appendChild(linkEl);
                } else {
                    const spanEl = el('span', 'editable', attrs);
                    setRichHtml(spanEl, item.text);
                    rowEl.appendChild(spanEl);
                }
            });
            contactWrap.appendChild(rowEl);
        });

        header.appendChild(nameEl);
        header.appendChild(roleEl);
        header.appendChild(contactWrap);
        return header;
    }

    function renderBulletsList(bullets) {
        const ul = el('ul', 'resume-list');
        (bullets || []).forEach((bulletHtml) => {
            const li = el('li', 'editable', { contenteditable: 'true' });
            setRichHtml(li, bulletHtml);
            ul.appendChild(li);
        });
        return ul;
    }

    function renderSection(section) {
        const sectionEl = el('section', 'mb-3', {
            'data-section-id': section.id,
            'data-section-type': section.type
        });

        if (section.type === 'skills') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const list = el('div', 'skills-list');
            (section.items || []).forEach((item, idx) => {
                const row = el('div', 'skill-item', { 'data-item-index': idx });
                row.appendChild(createDeleteControls(section.id, idx));

                const labelEl = el('span', 'skill-label font-bold shrink-0 editable', { contenteditable: 'true' });
                setRichHtml(labelEl, item.label);

                const valEl = el('span', 'skill-value editable w-full', { contenteditable: 'true' });
                setRichHtml(valEl, item.value);

                row.appendChild(labelEl);
                row.appendChild(createAtsSpace());
                row.appendChild(valEl);
                list.appendChild(row);
            });
            sectionEl.appendChild(list);
            return sectionEl;
        }

        if (section.type === 'experience') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const list = el('div', null, { 'data-list-container': section.id });
            (section.items || []).forEach((item, idx) => {
                const group = el('div', 'item-group', { 'data-item-index': idx });
                group.appendChild(createDeleteControls(section.id, idx));

                const headerRow = el('div', 'flex justify-between font-bold text-gray-900 text-[0.83rem]');
                const titleEl = el('span', 'exp-title editable', { contenteditable: 'true' });
                setRichHtml(titleEl, item.title);
                const datesEl = el('span', 'internship-dates editable', { contenteditable: 'true' });
                setRichHtml(datesEl, item.dates);
                headerRow.appendChild(titleEl);
                headerRow.appendChild(createAtsSpace());
                headerRow.appendChild(datesEl);

                group.appendChild(headerRow);
                group.appendChild(renderBulletsList(item.bullets));
                list.appendChild(group);
            });
            sectionEl.appendChild(list);
            return sectionEl;
        }

        if (section.type === 'projects') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const list = el('div', null, { 'data-list-container': section.id });
            (section.items || []).forEach((item, idx) => {
                const group = el('div', 'item-group', { 'data-item-index': idx });
                group.appendChild(createDeleteControls(section.id, idx));

                const heading = el('div', 'project-heading flex justify-between items-start gap-2 text-gray-900 text-[0.83rem]');
                const titleWrap = el('div', 'min-w-0');

                const nameEl = el('span', 'project-name font-bold editable', { contenteditable: 'true' });
                setRichHtml(nameEl, item.name);

                const stackEl = el('span', 'project-stack editable', { contenteditable: 'true' });
                setRichHtml(stackEl, item.stack);

                titleWrap.appendChild(nameEl);
                titleWrap.appendChild(createAtsSpace());
                titleWrap.appendChild(stackEl);

                const linkEl = el('a', 'github-link print-visible editable shrink-0', {
                    href: app.Storage.sanitizeUrl(item.linkHref, '#'),
                    contenteditable: 'true'
                });
                setRichHtml(linkEl, item.linkLabel || 'GitHub');

                heading.appendChild(titleWrap);
                heading.appendChild(createAtsSpace());
                heading.appendChild(linkEl);

                group.appendChild(heading);
                group.appendChild(renderBulletsList(item.bullets));
                list.appendChild(group);
            });
            sectionEl.appendChild(list);
            return sectionEl;
        }

        if (section.type === 'achievements') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const list = el('div', null, { 'data-list-container': section.id });
            (section.items || []).forEach((item, idx) => {
                const group = el('div', 'item-group', { 'data-item-index': idx });
                group.appendChild(createDeleteControls(section.id, idx));
                group.appendChild(renderBulletsList(item.bullets));
                list.appendChild(group);
            });
            sectionEl.appendChild(list);
            return sectionEl;
        }

        if (section.type === 'certifications') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const ul = el('ul', 'certifications-grid');
            (section.items || []).forEach((certHtml, idx) => {
                const li = el('li', 'cert-item', { 'data-item-index': idx });
                const textEl = el('span', 'cert-text editable', { contenteditable: 'true' });
                setRichHtml(textEl, certHtml);

                const delBtn = el('button', 'no-print cert-delete-btn', {
                    type: 'button',
                    title: 'Remove certification',
                    'data-action': 'delete-item',
                    'data-section-id': section.id,
                    'data-item-index': idx
                });
                delBtn.textContent = '✕';

                li.appendChild(textEl);
                li.appendChild(delBtn);
                ul.appendChild(li);
            });
            sectionEl.appendChild(ul);
            return sectionEl;
        }

        if (section.type === 'education') {
            sectionEl.appendChild(createSectionHeading(section, true));
            const list = el('div', null, { 'data-list-container': section.id });
            (section.items || []).forEach((item, idx) => {
                const group = el('div', 'item-group', { 'data-item-index': idx });
                group.appendChild(createDeleteControls(section.id, idx));

                const topRow = el('div', 'flex justify-between font-bold text-gray-900 text-[0.83rem]');
                const degreeEl = el('span', 'edu-degree editable', { contenteditable: 'true' });
                setRichHtml(degreeEl, item.degree);
                const dateEl = el('span', 'edu-date editable', { contenteditable: 'true' });
                setRichHtml(dateEl, item.date);
                topRow.appendChild(degreeEl);
                topRow.appendChild(createAtsSpace());
                topRow.appendChild(dateEl);

                const bottomRow = el('div', 'flex justify-between items-baseline text-[0.76rem]');
                const instEl = el('span', 'edu-institution text-gray-700 italic editable', { contenteditable: 'true' });
                setRichHtml(instEl, item.institution);
                const scoreEl = el('span', 'edu-score text-gray-800 editable', { contenteditable: 'true' });
                setRichHtml(scoreEl, item.score);
                bottomRow.appendChild(instEl);
                bottomRow.appendChild(createAtsSpace());
                bottomRow.appendChild(scoreEl);

                group.appendChild(topRow);
                group.appendChild(bottomRow);
                list.appendChild(group);
            });
            sectionEl.appendChild(list);
            return sectionEl;
        }

        // summary / text fallback
        if (section.type === 'summary') {
            sectionEl.appendChild(createSectionHeading(section, false));
            const contentEl = el('p', 'section-text-content text-[0.81rem] leading-snug text-gray-800 editable', {
                contenteditable: 'true'
            });
            setRichHtml(contentEl, section.content || '');
            sectionEl.appendChild(contentEl);
            return sectionEl;
        }

        sectionEl.classList.remove('mb-3');
        sectionEl.classList.add('mb-2');
        sectionEl.appendChild(createSectionHeading(section, false));
        const contentEl = el('div', 'section-text-content text-[0.76rem] text-gray-800 editable leading-relaxed', {
            contenteditable: 'true'
        });
        setRichHtml(contentEl, section.content || '');
        sectionEl.appendChild(contentEl);
        return sectionEl;
    }

    function applySettings(container, settings) {
        if (!container || !settings) return;
        const template = settings.template === 'classic' ? 'classic' : 'modern';
        const density = ['compact', 'normal', 'relaxed'].includes(settings.density) ? settings.density : 'normal';

        container.classList.toggle('classic-template', template === 'classic');
        container.classList.toggle('blue-section-headings', Boolean(settings.blueSectionHeadings));
        container.classList.remove('density-compact', 'density-normal', 'density-relaxed');
        container.classList.add(`density-${density}`);

        const roleEl = container.querySelector('#user-role');
        if (roleEl) {
            roleEl.style.display = settings.showRoleTitle ? '' : 'none';
        }

        const templateSelect = document.getElementById('resume-template');
        if (templateSelect) templateSelect.value = template;

        if (typeof document.querySelectorAll === 'function') {
            document.querySelectorAll('[data-template-option]').forEach((btn) => {
                const isActive = btn.getAttribute('data-template-option') === template;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });

            document.querySelectorAll('[data-density-option]').forEach((btn) => {
                const isActive = btn.getAttribute('data-density-option') === density;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });
        }

        const roleCheckbox = document.getElementById('show-role-title');
        if (roleCheckbox) roleCheckbox.checked = Boolean(settings.showRoleTitle);

        const blueCheckbox = document.getElementById('blue-section-headings');
        if (blueCheckbox) blueCheckbox.checked = Boolean(settings.blueSectionHeadings);
    }

    function createIconButton(iconSvg, attrs) {
        const btn = el('button', 'icon-btn', Object.assign({ type: 'button' }, attrs));
        btn.innerHTML = iconSvg;
        return btn;
    }

    const ICONS = {
        up: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"></polyline></svg>',
        down: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>',
        plus: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
        eye: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
        eyeOff: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'
    };

    function renderSidebarSections(listEl, state) {
        if (!listEl || !state) return;

        const isClassic = Boolean(state.settings && state.settings.template === 'classic');
        const sections = getOrderedSections(state.sections || [], isClassic ? 'classic' : 'modern');
        const frag = document.createDocumentFragment();

        sections.forEach((section, index) => {
            const isVisible = section.visible !== false;
            const row = el('div', `section-nav-row${isVisible ? '' : ' is-hidden'}`, {
                'data-sidebar-section-id': section.id
            });

            const main = el('div', 'section-nav-main');
            const titleBtn = el('button', 'section-nav-title-btn', {
                type: 'button',
                title: isVisible ? `Jump to ${stripHtmlToText(section.title)}` : `${stripHtmlToText(section.title)} (hidden)`,
                'data-sidebar-action': 'scroll-to',
                'data-section-id': section.id
            });
            titleBtn.textContent = stripHtmlToText(section.title) || section.id;

            const badge = el('span', 'section-count-badge');
            if (!isVisible) {
                badge.textContent = 'Hidden';
            } else if (Array.isArray(section.items)) {
                badge.textContent = String(section.items.length);
            } else {
                badge.textContent = 'Text';
            }

            main.appendChild(titleBtn);
            main.appendChild(badge);

            const actions = el('div', 'section-nav-actions');

            const upBtn = createIconButton(ICONS.up, {
                title: isClassic ? 'Switch to Current style to custom-order sections' : 'Move section up',
                'aria-label': `Move ${titleBtn.textContent} up`,
                'data-sidebar-action': 'move-up',
                'data-section-id': section.id
            });
            if (isClassic || index === 0) upBtn.setAttribute('disabled', 'disabled');

            const downBtn = createIconButton(ICONS.down, {
                title: isClassic ? 'Switch to Current style to custom-order sections' : 'Move section down',
                'aria-label': `Move ${titleBtn.textContent} down`,
                'data-sidebar-action': 'move-down',
                'data-section-id': section.id
            });
            if (isClassic || index === sections.length - 1) downBtn.setAttribute('disabled', 'disabled');

            actions.appendChild(upBtn);
            actions.appendChild(downBtn);

            if (app.ITEM_TEMPLATES && Object.prototype.hasOwnProperty.call(app.ITEM_TEMPLATES, section.type) && isVisible) {
                actions.appendChild(
                    createIconButton(ICONS.plus, {
                        title: `Add item to ${titleBtn.textContent}`,
                        'aria-label': `Add item to ${titleBtn.textContent}`,
                        'data-sidebar-action': 'add-item',
                        'data-section-id': section.id
                    })
                );
            }

            const eyeBtn = createIconButton(isVisible ? ICONS.eye : ICONS.eyeOff, {
                title: isVisible ? `Hide ${titleBtn.textContent}` : `Show ${titleBtn.textContent}`,
                'aria-label': isVisible ? `Hide ${titleBtn.textContent}` : `Show ${titleBtn.textContent}`,
                'aria-pressed': String(isVisible),
                'data-sidebar-action': 'toggle-visibility',
                'data-section-id': section.id
            });
            if (!isVisible) eyeBtn.classList.add('is-active');
            actions.appendChild(eyeBtn);

            row.appendChild(main);
            row.appendChild(actions);
            frag.appendChild(row);
        });

        listEl.innerHTML = '';
        listEl.appendChild(frag);

        const addSummaryBtn = document.getElementById('btn-add-summary');
        if (addSummaryBtn) {
            const hasVisibleSummary = sections.some((s) => s.type === 'summary' && s.visible !== false);
            addSummaryBtn.classList.toggle('is-hidden', hasVisibleSummary);
            addSummaryBtn.textContent = '+ Summary';
        }
    }

    function stripHtmlToText(html) {
        const div = document.createElement('div');
        div.innerHTML = app.Storage.sanitizeRichText(html);
        return (div.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function updateJsonLd(state) {
        const schemaEl = document.getElementById('person-schema');
        if (!schemaEl || !state || !state.basics) return;

        const flatContacts = [];
        (state.basics.contactRows || []).forEach((row) => {
            row.forEach((item) => flatContacts.push(item));
        });

        const emailItem = flatContacts.find((c) => c.field === 'email');
        const linkedinItem = flatContacts.find((c) => c.field === 'linkedin');
        const locationItem = flatContacts.find((c) => c.field === 'location');

        const locText = locationItem ? stripHtmlToText(locationItem.text) : '';
        const locParts = locText.split(',').map((p) => p.trim()).filter(Boolean);

        const eduSection = (state.sections || []).find((s) => s.type === 'education');
        const alumniOf = eduSection
            ? (eduSection.items || []).map((item) => ({
                  '@type': 'CollegeOrUniversity',
                  name: stripHtmlToText(item.institution)
              })).filter((a) => a.name)
            : [];

        const skillsSection = (state.sections || []).find((s) => s.type === 'skills');
        const knowsAbout = [];
        if (skillsSection) {
            (skillsSection.items || []).forEach((item) => {
                stripHtmlToText(item.value)
                    .split(/[,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .forEach((s) => knowsAbout.push(s));
            });
        }

        const schema = {
            '@context': 'https://schema.org',
            '@type': 'Person',
            name: stripHtmlToText(state.basics.name),
            jobTitle: stripHtmlToText(state.basics.role),
            email: emailItem ? stripHtmlToText(emailItem.text) : undefined,
            url: linkedinItem && linkedinItem.href ? linkedinItem.href : undefined,
            address: locParts.length
                ? {
                      '@type': 'PostalAddress',
                      addressLocality: locParts[1] || locParts[0],
                      addressRegion: locParts.length > 1 ? locParts[0] : undefined,
                      addressCountry: 'IN'
                  }
                : undefined,
            alumniOf: alumniOf.length ? alumniOf : undefined,
            knowsAbout: knowsAbout.length ? knowsAbout : undefined
        };

        schemaEl.textContent = JSON.stringify(schema, null, 2);
    }

    function renderResume(container, state) {
        if (!container || !state) return;

        const frag = document.createDocumentFragment();
        frag.appendChild(renderHeader(state.basics));

        const template = state.settings && state.settings.template === 'classic' ? 'classic' : 'modern';
        const ordered = getOrderedSections(state.sections || [], template);
        ordered.forEach((section) => {
            if (section.visible !== false) {
                frag.appendChild(renderSection(section));
            }
        });

        container.innerHTML = '';
        container.appendChild(frag);
        applySettings(container, state.settings);
        updateJsonLd(state);
    }

    function extractStateFromDOM(container, prevState) {
        const next = app.cloneData(prevState);
        const clean = app.Storage.sanitizeRichText;

        const nameEl = container.querySelector('#user-name');
        if (nameEl) next.basics.name = clean(nameEl.innerHTML.trim());

        const roleEl = container.querySelector('#user-role');
        if (roleEl) next.basics.role = clean(roleEl.innerHTML.trim());

        (next.basics.contactRows || []).forEach((row, rIdx) => {
            row.forEach((item, cIdx) => {
                const node = container.querySelector(`[data-row-index="${rIdx}"][data-col-index="${cIdx}"]`);
                if (!node) return;
                item.text = clean(node.innerHTML.trim());
                if (node.tagName === 'A') {
                    const domHref = node.getAttribute('href') || '#';
                    if (item.field === 'email' && /^mailto:/i.test(domHref)) {
                        const emailText = (node.textContent || '').trim();
                        item.href = emailText ? `mailto:${emailText}` : domHref;
                    } else {
                        item.href = app.Storage.sanitizeUrl(domHref, '#');
                    }
                }
            });
        });

        next.sections = (next.sections || []).map((section) => {
            if (section.visible === false) {
                return section;
            }
            const secEl = container.querySelector(`section[data-section-id="${section.id}"]`);
            if (!secEl) return section;

            const titleEl = secEl.querySelector('.section-title');
            if (titleEl) {
                section.title = clean(titleEl.innerHTML.trim());
            }

            if (section.type === 'skills') {
                section.items = Array.from(secEl.querySelectorAll('.skill-item')).map((row) => ({
                    label: clean((row.querySelector('.skill-label') || {}).innerHTML || '').trim(),
                    value: clean((row.querySelector('.skill-value') || {}).innerHTML || '').trim()
                }));
            } else if (section.type === 'experience') {
                section.items = Array.from(secEl.querySelectorAll('.item-group')).map((group) => ({
                    title: clean((group.querySelector('.exp-title') || {}).innerHTML || '').trim(),
                    dates: clean((group.querySelector('.internship-dates') || {}).innerHTML || '').trim(),
                    bullets: Array.from(group.querySelectorAll('.resume-list > li')).map((li) =>
                        clean(li.innerHTML.trim())
                    )
                }));
            } else if (section.type === 'projects') {
                section.items = Array.from(secEl.querySelectorAll('.item-group')).map((group) => {
                    const linkEl = group.querySelector('a.github-link');
                    return {
                        name: clean((group.querySelector('.project-name') || {}).innerHTML || '').trim(),
                        stack: clean((group.querySelector('.project-stack') || {}).innerHTML || '').trim(),
                        linkLabel: linkEl ? clean(linkEl.innerHTML.trim()) : 'GitHub',
                        linkHref: linkEl ? app.Storage.sanitizeUrl(linkEl.getAttribute('href'), '#') : '#',
                        bullets: Array.from(group.querySelectorAll('.resume-list > li')).map((li) =>
                            clean(li.innerHTML.trim())
                        )
                    };
                });
            } else if (section.type === 'achievements') {
                section.items = Array.from(secEl.querySelectorAll('.item-group')).map((group) => ({
                    bullets: Array.from(group.querySelectorAll('.resume-list > li')).map((li) =>
                        clean(li.innerHTML.trim())
                    )
                }));
            } else if (section.type === 'certifications') {
                section.items = Array.from(secEl.querySelectorAll('.cert-item .cert-text')).map((span) =>
                    clean(span.innerHTML.trim())
                );
            } else if (section.type === 'education') {
                section.items = Array.from(secEl.querySelectorAll('.item-group')).map((group) => ({
                    degree: clean((group.querySelector('.edu-degree') || {}).innerHTML || '').trim(),
                    date: clean((group.querySelector('.edu-date') || {}).innerHTML || '').trim(),
                    institution: clean((group.querySelector('.edu-institution') || {}).innerHTML || '').trim(),
                    score: clean((group.querySelector('.edu-score') || {}).innerHTML || '').trim()
                }));
            } else {
                const contentEl = secEl.querySelector('.section-text-content');
                if (contentEl) {
                    section.content = clean(contentEl.innerHTML.trim());
                }
            }

            return section;
        });

        return next;
    }

    app.Renderer = {
        renderResume,
        renderSidebarSections,
        applySettings,
        extractStateFromDOM,
        updateJsonLd
    };
})(window);
