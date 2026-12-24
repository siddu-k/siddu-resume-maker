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

    const DENSITY_METRICS = {
        compact: {
            top: 360,
            bottom: 360,
            left: 650,
            right: 650,
            sectionBefore: 120,
            sectionAfter: 40,
            itemBefore: 50,
            bulletAfter: 20,
            lineMult: 256
        },
        normal: {
            top: 380,
            bottom: 380,
            left: 720,
            right: 720,
            sectionBefore: 120,
            sectionAfter: 36,
            itemBefore: 50,
            bulletAfter: 18,
            lineMult: 248
        },
        relaxed: {
            top: 540,
            bottom: 540,
            left: 850,
            right: 850,
            sectionBefore: 220,
            sectionAfter: 75,
            itemBefore: 95,
            bulletAfter: 45,
            lineMult: 295
        }
    };

    const PAGE_WIDTH_TWIPS = 11906; // A4 width (210mm)
    const PAGE_HEIGHT_TWIPS = 16838; // A4 height (297mm)

    // Precompute IEEE 802.3 CRC-32 table
    const CRC_TABLE = (function () {
        const table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) {
                c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            }
            table[i] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        let crc = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) {
            crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
        }
        return (crc ^ 0xffffffff) >>> 0;
    }

    function escapeXml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function decodeHtmlEntities(str) {
        return String(str || '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;|&apos;/gi, "'")
            .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
            .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }

    function stripHtmlToText(html) {
        const raw = String(html || '');
        if (!raw) return '';
        if (typeof DOMParser !== 'undefined') {
            const doc = new DOMParser().parseFromString(`<div>${raw}</div>`, 'text/html');
            const wrapper = doc.body && doc.body.firstElementChild;
            return ((wrapper && wrapper.textContent) || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        }
        return decodeHtmlEntities(raw.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normalizeHyperlinkUrl(url) {
        if (!url || typeof url !== 'string') return null;
        const trimmed = url.trim();
        if (!trimmed || trimmed === '#') return null;
        // Restrict DOCX external hyperlink relationships to http(s) URLs so ATS
        // parsers never dump "mailto:" strings at the end of extracted text.
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        return null;
    }

    function htmlFontSizeToHalfPts(sizeAttr, defaultHalfPts) {
        const map = {
            1: 15,
            2: 17,
            3: defaultHalfPts,
            4: Math.max(defaultHalfPts, 22),
            5: 26,
            6: 32,
            7: 40
        };
        const num = Number(sizeAttr);
        return map[num] || defaultHalfPts;
    }

    function normalizeHexColor(color) {
        if (!color) return null;
        const c = String(color).trim();
        const hex = c.match(/^#?([0-9a-f]{6})$/i);
        if (hex) return hex[1].toUpperCase();
        const shortHex = c.match(/^#?([0-9a-f]{3})$/i);
        if (shortHex) {
            const s = shortHex[1].toUpperCase();
            return s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
        }
        return null;
    }

    function parseRichHtmlToTokens(html) {
        const input = String(html || '');
        if (!input) return [];

        const tokens = [];

        if (typeof DOMParser !== 'undefined') {
            const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
            const wrapper = doc.body && doc.body.firstElementChild;
            if (!wrapper) return [];

            function walk(node, fmt) {
                if (node.nodeType === 3) {
                    const text = (node.nodeValue || '').replace(/\u00a0/g, ' ');
                    if (text) {
                        tokens.push({ type: 'text', text, fmt: Object.assign({}, fmt) });
                    }
                    return;
                }
                if (node.nodeType !== 1) return;

                const tag = node.tagName.toUpperCase();
                if (tag === 'SCRIPT' || tag === 'STYLE') return;
                if (tag === 'BR') {
                    tokens.push({ type: 'br' });
                    return;
                }

                const nextFmt = Object.assign({}, fmt);
                if (tag === 'B' || tag === 'STRONG') nextFmt.bold = true;
                else if (tag === 'I' || tag === 'EM') nextFmt.italic = true;
                else if (tag === 'U') nextFmt.underline = true;
                else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') nextFmt.strike = true;
                else if (tag === 'FONT') {
                    const sz = node.getAttribute('size');
                    const color = normalizeHexColor(node.getAttribute('color'));
                    if (sz) nextFmt.fontSizeAttr = sz;
                    if (color) nextFmt.color = color;
                } else if (tag === 'A') {
                    const validUrl = normalizeHyperlinkUrl(node.getAttribute('href'));
                    if (validUrl) {
                        nextFmt.href = validUrl;
                        nextFmt.underline = true;
                    }
                }

                Array.from(node.childNodes).forEach((child) => walk(child, nextFmt));
            }

            Array.from(wrapper.childNodes).forEach((child) => walk(child, {}));
            return tokens;
        }

        // Lightweight tokenizer fallback (Node / non-DOM environments)
        const cleanedInput = input.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
        const tagRe = /(<\/?[a-zA-Z][a-zA-Z0-9]*\b[^>]*>|[^<]+)/g;
        const stack = [{}];
        let match;
        while ((match = tagRe.exec(cleanedInput)) !== null) {
            const part = match[1];
            if (part.startsWith('<')) {
                const closeMatch = part.match(/^<\/([a-zA-Z][a-zA-Z0-9]*)\s*>$/);
                if (closeMatch) {
                    if (stack.length > 1) stack.pop();
                    continue;
                }
                const openMatch = part.match(/^<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)?\/?>$/);
                if (!openMatch) continue;
                const tag = openMatch[1].toUpperCase();
                const attrsStr = openMatch[2] || '';
                if (tag === 'BR') {
                    tokens.push({ type: 'br' });
                    continue;
                }
                if (tag === 'SCRIPT' || tag === 'STYLE') continue;
                const prev = stack[stack.length - 1];
                const nextFmt = Object.assign({}, prev);
                if (tag === 'B' || tag === 'STRONG') nextFmt.bold = true;
                else if (tag === 'I' || tag === 'EM') nextFmt.italic = true;
                else if (tag === 'U') nextFmt.underline = true;
                else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') nextFmt.strike = true;
                else if (tag === 'FONT') {
                    const szM = attrsStr.match(/\bsize\s*=\s*["']?([^"'\s>]+)["']?/i);
                    const cM = attrsStr.match(/\bcolor\s*=\s*["']?([^"'\s>]+)["']?/i);
                    if (szM) nextFmt.fontSizeAttr = szM[1];
                    if (cM) {
                        const c = normalizeHexColor(cM[1]);
                        if (c) nextFmt.color = c;
                    }
                } else if (tag === 'A') {
                    const hrefM = attrsStr.match(/\bhref\s*=\s*["']([^"']+)["']/i);
                    if (hrefM) {
                        const validUrl = normalizeHyperlinkUrl(decodeHtmlEntities(hrefM[1]));
                        if (validUrl) {
                            nextFmt.href = validUrl;
                            nextFmt.underline = true;
                        }
                    }
                }
                if (!part.endsWith('/>')) stack.push(nextFmt);
            } else {
                const decoded = decodeHtmlEntities(part).replace(/\u00a0/g, ' ');
                if (decoded) {
                    tokens.push({ type: 'text', text: decoded, fmt: Object.assign({}, stack[stack.length - 1]) });
                }
            }
        }
        return tokens;
    }

    function getOrderedVisibleSections(state) {
        const visible = (state.sections || []).filter((s) => s && s.visible !== false);
        if (state.settings && state.settings.template === 'classic') {
            return visible
                .map((s, idx) => ({ s, idx }))
                .sort((a, b) => {
                    const oa = Object.prototype.hasOwnProperty.call(CLASSIC_ORDER, a.s.type) ? CLASSIC_ORDER[a.s.type] : 99;
                    const ob = Object.prototype.hasOwnProperty.call(CLASSIC_ORDER, b.s.type) ? CLASSIC_ORDER[b.s.type] : 99;
                    return oa !== ob ? oa - ob : a.idx - b.idx;
                })
                .map((entry) => entry.s);
        }
        return visible;
    }

    function getFileName(state) {
        if (state && state.basics && state.basics.name) {
            const cleaned = stripHtmlToText(state.basics.name).replace(/\s+/g, '_');
            if (cleaned) return `${cleaned}_Resume`;
        }
        if (typeof document !== 'undefined') {
            const nameEl = document.getElementById('user-name');
            const name = nameEl ? (nameEl.innerText || nameEl.textContent || '').trim().replace(/\s+/g, '_') : 'Resume';
            return `${name || 'Resume'}_Resume`;
        }
        return 'Resume';
    }

    function triggerPrint() {
        const originalTitle = document.title;
        document.title = getFileName();
        window.print();
        setTimeout(() => {
            document.title = originalTitle;
        }, 500);
    }

    // Strict XSD order for <w:rPr>: rStyle, rFonts, b, i, caps, strike, color, sz, szCs, u
    function buildRunPr(opts) {
        const parts = [];
        if (opts.fontFamily) {
            const f = escapeXml(opts.fontFamily);
            parts.push(`<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>`);
        }
        if (opts.bold) parts.push('<w:b/>');
        if (opts.italic) parts.push('<w:i/>');
        if (opts.caps) parts.push('<w:caps/>');
        if (opts.strike) parts.push('<w:strike/>');
        if (opts.color) parts.push(`<w:color w:val="${escapeXml(opts.color)}"/>`);
        if (opts.size) {
            parts.push(`<w:sz w:val="${opts.size}"/>`);
            parts.push(`<w:szCs w:val="${opts.size}"/>`);
        }
        if (opts.underline) parts.push('<w:u w:val="single"/>');
        return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : '';
    }

    function buildTextRun(text, opts) {
        if (!text) return '';
        const needsPreserve = /^\s|\s$|\s{2,}/.test(text);
        const spaceAttr = needsPreserve ? ' xml:space="preserve"' : '';
        return `<w:r>${buildRunPr(opts)}<w:t${spaceAttr}>${escapeXml(text)}</w:t></w:r>`;
    }

    // Strict XSD order for <w:pPr>: pStyle, keepNext, numPr, pBdr, tabs, spacing, ind, jc
    function buildPPr(opts) {
        const parts = [];
        if (opts.pStyle) parts.push(`<w:pStyle w:val="${escapeXml(opts.pStyle)}"/>`);
        if (opts.keepNext) parts.push('<w:keepNext/>');
        if (opts.numId) {
            parts.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${opts.numId}"/></w:numPr>`);
        }
        if (opts.bottomBorder) {
            parts.push(
                `<w:pBdr><w:bottom w:val="single" w:sz="${opts.bottomBorder.sz || 8}" w:space="2" w:color="${opts.bottomBorder.color}"/></w:pBdr>`
            );
        }
        if (Array.isArray(opts.tabs) && opts.tabs.length) {
            const tabXml = opts.tabs
                .map((t) => `<w:tab w:val="${t.val}" w:pos="${t.pos}"/>`)
                .join('');
            parts.push(`<w:tabs>${tabXml}</w:tabs>`);
        }
        const sp = opts.spacing;
        if (sp) {
            const spAttrs = [];
            if (sp.before !== undefined) spAttrs.push(`w:before="${sp.before}"`);
            if (sp.after !== undefined) spAttrs.push(`w:after="${sp.after}"`);
            if (sp.line !== undefined) spAttrs.push(`w:line="${sp.line}"`);
            if (sp.lineRule) spAttrs.push(`w:lineRule="${sp.lineRule}"`);
            if (spAttrs.length) parts.push(`<w:spacing ${spAttrs.join(' ')}/>`);
        }
        if (opts.ind) {
            const indAttrs = [];
            if (opts.ind.left !== undefined) indAttrs.push(`w:left="${opts.ind.left}"`);
            if (opts.ind.hanging !== undefined) indAttrs.push(`w:hanging="${opts.ind.hanging}"`);
            if (indAttrs.length) parts.push(`<w:ind ${indAttrs.join(' ')}/>`);
        }
        if (opts.jc) parts.push(`<w:jc w:val="${opts.jc}"/>`);
        return parts.length ? `<w:pPr>${parts.join('')}</w:pPr>` : '';
    }

    function buildDocxContentXml(state) {
        const settings = state.settings || {};
        const isClassic = settings.template === 'classic';
        const showRole = settings.showRoleTitle !== false;
        const blueHeadings = Boolean(settings.blueSectionHeadings);
        const density = DENSITY_METRICS[settings.density] ? settings.density : 'normal';
        const dm = DENSITY_METRICS[density];

        const fontFamily = isClassic ? 'Times New Roman' : 'Arial';
        const bodySize = isClassic ? 20 : 19; // half-points (10pt classic, 9.5pt modern)
        const nameSize = isClassic ? 40 : 34; // 20pt classic, 17pt modern
        const roleSize = isClassic ? 20 : 22; // 10pt classic, 11pt modern
        const contactSize = isClassic ? 18 : 17; // 9pt classic, 8.5pt modern
        const headingSize = isClassic ? 21 : 19; // 10.5pt classic, 9.5pt modern
        const metaSize = isClassic ? 18 : 17; // 9pt classic, 8.5pt modern

        const bodyColor = isClassic ? '111111' : '111827';
        const mutedColor = isClassic ? '333333' : '4B5563';
        const roleColor = isClassic ? '111111' : '374151';
        const headingColor = blueHeadings ? '1D4ED8' : (isClassic ? '111111' : '111827');
        const headingBorderColor = isClassic ? '555555' : '111827';
        const linkColor = isClassic ? '111111' : '2563EB';

        const contentWidth = PAGE_WIDTH_TWIPS - dm.left - dm.right;
        const rightTabPos = contentWidth;
        const skillTabPos = Math.min(3840, Math.round(contentWidth * 0.36));
        const midTabPos = Math.round(contentWidth * 0.51);

        const relationships = [];
        const relMap = new Map();

        function registerLink(url) {
            const valid = normalizeHyperlinkUrl(url);
            if (!valid) return null;
            if (relMap.has(valid)) return relMap.get(valid);
            const id = `rId${relationships.length + 10}`;
            relMap.set(valid, id);
            relationships.push({ id, url: valid });
            return id;
        }

        function renderRichRuns(html, baseOpts) {
            const tokens = parseRichHtmlToTokens(html);
            let xml = '';
            tokens.forEach((tok) => {
                if (tok.type === 'br') {
                    xml += '<w:r><w:br/></w:r>';
                    return;
                }
                const runOpts = Object.assign({}, baseOpts);
                if (tok.fmt.bold) runOpts.bold = true;
                if (tok.fmt.italic) runOpts.italic = true;
                if (tok.fmt.underline) runOpts.underline = true;
                if (tok.fmt.strike) runOpts.strike = true;
                if (tok.fmt.color) runOpts.color = tok.fmt.color;
                if (tok.fmt.fontSizeAttr) {
                    runOpts.size = htmlFontSizeToHalfPts(tok.fmt.fontSizeAttr, baseOpts.size);
                }

                if (tok.fmt.href) {
                    const rId = registerLink(tok.fmt.href);
                    if (rId) {
                        runOpts.color = linkColor;
                        runOpts.underline = true;
                        xml += `<w:hyperlink r:id="${rId}">${buildTextRun(tok.text, runOpts)}</w:hyperlink>`;
                        return;
                    }
                }
                xml += buildTextRun(tok.text, runOpts);
            });
            return xml;
        }

        function makeHyperlinkOrText(labelHtml, href, baseOpts) {
            const rId = registerLink(href);
            const plain = stripHtmlToText(labelHtml) || href || '';
            if (rId && plain) {
                const linkOpts = Object.assign({}, baseOpts, { color: linkColor, underline: true });
                return `<w:hyperlink r:id="${rId}">${buildTextRun(plain, linkOpts)}</w:hyperlink>`;
            }
            return renderRichRuns(labelHtml, baseOpts);
        }

        const paragraphs = [];

        // Header: Name
        const nameText = stripHtmlToText(state.basics && state.basics.name);
        paragraphs.push(
            `<w:p>${buildPPr({
                jc: 'center',
                spacing: { before: 0, after: showRole ? 20 : 40, line: 240, lineRule: 'auto' }
            })}${buildTextRun(nameText, {
                fontFamily,
                bold: true,
                caps: !isClassic,
                color: bodyColor,
                size: nameSize
            })}</w:p>`
        );

        // Header: Role
        if (showRole && state.basics && state.basics.role) {
            paragraphs.push(
                `<w:p>${buildPPr({
                    jc: 'center',
                    spacing: { before: 0, after: 40, line: 240, lineRule: 'auto' }
                })}${buildTextRun(stripHtmlToText(state.basics.role), {
                    fontFamily,
                    bold: !isClassic,
                    color: roleColor,
                    size: roleSize
                })}</w:p>`
            );
        }

        // Header: Contact Rows
        const contactRows = (state.basics && state.basics.contactRows) || [];
        contactRows.forEach((row, rIdx) => {
            if (!Array.isArray(row) || row.length === 0) return;
            let rowRuns = '';
            row.forEach((item, cIdx) => {
                if (cIdx > 0) {
                    rowRuns += buildTextRun('  |  ', {
                        fontFamily,
                        bold: !isClassic,
                        color: mutedColor,
                        size: contactSize
                    });
                }
                const baseOpts = {
                    fontFamily,
                    bold: !isClassic,
                    color: isClassic ? bodyColor : mutedColor,
                    size: contactSize
                };
                if (item.href) {
                    rowRuns += makeHyperlinkOrText(item.text, item.href, baseOpts);
                } else {
                    rowRuns += renderRichRuns(item.text, baseOpts);
                }
            });
            paragraphs.push(
                `<w:p>${buildPPr({
                    jc: 'center',
                    spacing: { before: 0, after: rIdx === contactRows.length - 1 ? 80 : 18, line: 235, lineRule: 'auto' }
                })}${rowRuns}</w:p>`
            );
        });

        // Sections
        const sections = getOrderedVisibleSections(state);
        sections.forEach((section) => {
            const titleText = stripHtmlToText(section.title);
            paragraphs.push(
                `<w:p>${buildPPr({
                    pStyle: 'Heading2',
                    keepNext: true,
                    bottomBorder: { sz: isClassic ? 6 : 12, color: headingBorderColor },
                    spacing: { before: dm.sectionBefore, after: dm.sectionAfter, line: 240, lineRule: 'auto' }
                })}${buildTextRun(titleText, {
                    fontFamily,
                    bold: true,
                    caps: true,
                    color: headingColor,
                    size: headingSize
                })}</w:p>`
            );

            if (section.type === 'skills') {
                (section.items || []).forEach((item, idx) => {
                    const isLast = idx === section.items.length - 1;
                    const labelRuns = renderRichRuns(item.label, {
                        fontFamily,
                        bold: true,
                        color: bodyColor,
                        size: bodySize
                    });
                    const valRuns = renderRichRuns(item.value, {
                        fontFamily,
                        color: bodyColor,
                        size: bodySize
                    });
                    paragraphs.push(
                        `<w:p>${buildPPr({
                            tabs: [{ val: 'left', pos: skillTabPos }],
                            spacing: { before: 0, after: isLast ? 20 : dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' },
                            ind: { left: skillTabPos, hanging: skillTabPos }
                        })}${labelRuns}<w:r><w:tab/></w:r>${valRuns}</w:p>`
                    );
                });
                return;
            }

            if (section.type === 'experience') {
                (section.items || []).forEach((item, idx) => {
                    const titleRuns = renderRichRuns(item.title, {
                        fontFamily,
                        bold: true,
                        color: bodyColor,
                        size: bodySize
                    });
                    const dateRuns = renderRichRuns(item.dates, {
                        fontFamily,
                        bold: false,
                        color: mutedColor,
                        size: metaSize
                    });
                    paragraphs.push(
                        `<w:p>${buildPPr({
                            keepNext: true,
                            tabs: [{ val: 'right', pos: rightTabPos }],
                            spacing: { before: idx === 0 ? 0 : dm.itemBefore, after: 25, line: 240, lineRule: 'auto' }
                        })}${titleRuns}<w:r><w:tab/></w:r>${dateRuns}</w:p>`
                    );

                    (item.bullets || []).forEach((bulletHtml) => {
                        const runs = renderRichRuns(bulletHtml, {
                            fontFamily,
                            color: bodyColor,
                            size: bodySize
                        });
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                numId: 1,
                                spacing: { before: 0, after: dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' }
                            })}${runs}</w:p>`
                        );
                    });
                });
                return;
            }

            if (section.type === 'projects') {
                (section.items || []).forEach((item, idx) => {
                    const nameRuns = renderRichRuns(item.name, {
                        fontFamily,
                        bold: true,
                        color: bodyColor,
                        size: bodySize
                    });
                    const hasLink = item.linkHref && normalizeHyperlinkUrl(item.linkHref);
                    const linkRun = hasLink
                        ? `<w:r><w:tab/></w:r>${makeHyperlinkOrText(item.linkLabel || 'GitHub', item.linkHref, {
                              fontFamily,
                              bold: !isClassic,
                              size: metaSize,
                              color: linkColor
                          })}`
                        : '';
                    paragraphs.push(
                        `<w:p>${buildPPr({
                            keepNext: true,
                            tabs: hasLink ? [{ val: 'right', pos: rightTabPos }] : undefined,
                            spacing: { before: idx === 0 ? 0 : dm.itemBefore, after: 12, line: 240, lineRule: 'auto' }
                        })}${nameRuns}${linkRun}</w:p>`
                    );

                    const stackText = stripHtmlToText(item.stack);
                    if (stackText) {
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                keepNext: true,
                                spacing: { before: 0, after: 24, line: 230, lineRule: 'auto' }
                            })}${renderRichRuns(item.stack, {
                                fontFamily,
                                italic: true,
                                color: mutedColor,
                                size: metaSize
                            })}</w:p>`
                        );
                    }

                    (item.bullets || []).forEach((bulletHtml) => {
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                numId: 1,
                                spacing: { before: 0, after: dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' }
                            })}${renderRichRuns(bulletHtml, {
                                fontFamily,
                                color: bodyColor,
                                size: bodySize
                            })}</w:p>`
                        );
                    });
                });
                return;
            }

            if (section.type === 'achievements') {
                (section.items || []).forEach((group) => {
                    (group.bullets || []).forEach((bulletHtml) => {
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                numId: 1,
                                spacing: { before: 0, after: dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' }
                            })}${renderRichRuns(bulletHtml, {
                                fontFamily,
                                color: bodyColor,
                                size: bodySize
                            })}</w:p>`
                        );
                    });
                });
                return;
            }

            if (section.type === 'certifications') {
                const items = (section.items || []).filter((c) => stripHtmlToText(c));
                const canUseTwoCols = items.every((c) => stripHtmlToText(c).length <= 58);
                if (canUseTwoCols && items.length > 1) {
                    for (let i = 0; i < items.length; i += 2) {
                        const leftHtml = items[i];
                        const rightHtml = items[i + 1];
                        const certOpts = {
                            fontFamily,
                            color: bodyColor,
                            size: isClassic ? 19 : 18
                        };
                        let runs =
                            buildTextRun('•  ', certOpts) + renderRichRuns(leftHtml, certOpts);
                        if (rightHtml !== undefined) {
                            runs +=
                                '<w:r><w:tab/></w:r>' +
                                buildTextRun('•  ', certOpts) +
                                renderRichRuns(rightHtml, certOpts);
                        }
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                tabs: [{ val: 'left', pos: midTabPos }],
                                spacing: { before: 0, after: dm.bulletAfter + 8, line: dm.lineMult, lineRule: 'auto' }
                            })}${runs}</w:p>`
                        );
                    }
                } else {
                    items.forEach((certHtml) => {
                        paragraphs.push(
                            `<w:p>${buildPPr({
                                numId: 1,
                                spacing: { before: 0, after: dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' }
                            })}${renderRichRuns(certHtml, {
                                fontFamily,
                                color: bodyColor,
                                size: isClassic ? 19 : 18
                            })}</w:p>`
                        );
                    });
                }
                return;
            }

            if (section.type === 'education') {
                (section.items || []).forEach((item, idx) => {
                    paragraphs.push(
                        `<w:p>${buildPPr({
                            keepNext: true,
                            tabs: [{ val: 'right', pos: rightTabPos }],
                            spacing: { before: idx === 0 ? 0 : dm.itemBefore, after: 18, line: 240, lineRule: 'auto' }
                        })}${renderRichRuns(item.degree, {
                            fontFamily,
                            bold: true,
                            color: bodyColor,
                            size: bodySize
                        })}<w:r><w:tab/></w:r>${renderRichRuns(item.date, {
                            fontFamily,
                            bold: true,
                            color: bodyColor,
                            size: bodySize
                        })}</w:p>`
                    );

                    paragraphs.push(
                        `<w:p>${buildPPr({
                            tabs: [{ val: 'right', pos: rightTabPos }],
                            spacing: { before: 0, after: dm.bulletAfter, line: 240, lineRule: 'auto' }
                        })}${renderRichRuns(item.institution, {
                            fontFamily,
                            italic: true,
                            color: mutedColor,
                            size: metaSize
                        })}<w:r><w:tab/></w:r>${renderRichRuns(item.score, {
                            fontFamily,
                            color: bodyColor,
                            size: metaSize
                        })}</w:p>`
                    );
                });
                return;
            }

            // summary / text
            const textContent = section.content || '';
            paragraphs.push(
                `<w:p>${buildPPr({
                    spacing: { before: 0, after: dm.bulletAfter, line: dm.lineMult, lineRule: 'auto' }
                })}${renderRichRuns(textContent, {
                    fontFamily,
                    color: bodyColor,
                    size: section.type === 'summary' ? bodySize : metaSize
                })}</w:p>`
            );
        });

        const sectPr =
            `<w:sectPr>` +
            `<w:pgSz w:w="${PAGE_WIDTH_TWIPS}" w:h="${PAGE_HEIGHT_TWIPS}"/>` +
            `<w:pgMar w:top="${dm.top}" w:right="${dm.right}" w:bottom="${dm.bottom}" w:left="${dm.left}" w:header="360" w:footer="360" w:gutter="0"/>` +
            `<w:docGrid w:linePitch="360"/>` +
            `</w:sectPr>`;

        const documentXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<w:body>' +
            paragraphs.join('') +
            sectPr +
            '</w:body></w:document>';

        const relsItems = [
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
        ];
        relationships.forEach((rel) => {
            relsItems.push(
                `<Relationship Id="${rel.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(rel.url)}" TargetMode="External"/>`
            );
        });

        const documentRelsXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            relsItems.join('') +
            '</Relationships>';

        const stylesXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
            '<w:docDefaults>' +
            '<w:rPrDefault><w:rPr>' +
            `<w:rFonts w:ascii="${escapeXml(fontFamily)}" w:hAnsi="${escapeXml(fontFamily)}" w:cs="${escapeXml(fontFamily)}"/>` +
            `<w:sz w:val="${bodySize}"/><w:szCs w:val="${bodySize}"/>` +
            '</w:rPr></w:rPrDefault>' +
            '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
            '</w:docDefaults>' +
            '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">' +
            '<w:name w:val="Normal"/><w:qFormat/>' +
            '</w:style>' +
            '<w:style w:type="paragraph" w:styleId="Heading2">' +
            '<w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
            '<w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr>' +
            `<w:rPr><w:b/><w:sz w:val="${headingSize}"/><w:szCs w:val="${headingSize}"/></w:rPr>` +
            '</w:style>' +
            '</w:styles>';

        const numberingXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
            '<w:abstractNum w:abstractNumId="0">' +
            '<w:multiLevelType w:val="singleLevel"/>' +
            '<w:lvl w:ilvl="0">' +
            '<w:start w:val="1"/>' +
            '<w:numFmt w:val="bullet"/>' +
            '<w:lvlText w:val="&#x2022;"/>' +
            '<w:lvlJc w:val="left"/>' +
            '<w:pPr><w:ind w:left="320" w:hanging="180"/></w:pPr>' +
            `<w:rPr><w:rFonts w:ascii="${escapeXml(fontFamily)}" w:hAnsi="${escapeXml(fontFamily)}" w:cs="${escapeXml(fontFamily)}"/></w:rPr>` +
            '</w:lvl>' +
            '</w:abstractNum>' +
            '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
            '</w:numbering>';

        const contentTypesXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
            '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
            '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
            '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
            '</Types>';

        const rootRelsXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
            '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
            '</Relationships>';

        const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
        const coreXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
            'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
            'xmlns:dcterms="http://purl.org/dc/terms/" ' +
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
            `<dc:title>${escapeXml(nameText || 'Resume')} - Resume</dc:title>` +
            `<dc:creator>${escapeXml(nameText || 'Resume Builder')}</dc:creator>` +
            `<dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>` +
            `<dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>` +
            '</cp:coreProperties>';

        const appXml =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
            '<Application>Resume Builder</Application>' +
            '</Properties>';

        return [
            { name: '[Content_Types].xml', content: contentTypesXml },
            { name: '_rels/.rels', content: rootRelsXml },
            { name: 'docProps/core.xml', content: coreXml },
            { name: 'docProps/app.xml', content: appXml },
            { name: 'word/styles.xml', content: stylesXml },
            { name: 'word/numbering.xml', content: numberingXml },
            { name: 'word/_rels/document.xml.rels', content: documentRelsXml },
            { name: 'word/document.xml', content: documentXml }
        ];
    }

    async function deflateRaw(bytes) {
        if (typeof global.CompressionStream === 'undefined' || typeof global.Response === 'undefined') {
            return { method: 0, data: bytes };
        }
        try {
            const cs = new global.CompressionStream('deflate-raw');
            const writer = cs.writable.getWriter();
            writer.write(bytes);
            writer.close();
            const compressed = new Uint8Array(await new global.Response(cs.readable).arrayBuffer());
            return { method: 8, data: compressed };
        } catch (_err) {
            return { method: 0, data: bytes };
        }
    }

    function writeU16(view, offset, value) {
        view.setUint16(offset, value & 0xffff, true);
    }

    function writeU32(view, offset, value) {
        view.setUint32(offset, value >>> 0, true);
    }

    async function buildZipUint8Array(entries) {
        const encoder = new TextEncoder();
        const prepared = [];

        for (let i = 0; i < entries.length; i++) {
            const nameBytes = encoder.encode(entries[i].name);
            const rawBytes = encoder.encode(entries[i].content);
            const checksum = crc32(rawBytes);
            const compressed = await deflateRaw(rawBytes);
            prepared.push({
                nameBytes,
                rawSize: rawBytes.length,
                compSize: compressed.data.length,
                compData: compressed.data,
                method: compressed.method,
                crc: checksum
            });
        }

        let localTotal = 0;
        let cdTotal = 0;
        prepared.forEach((p) => {
            p.localOffset = localTotal;
            localTotal += 30 + p.nameBytes.length + p.compSize;
            cdTotal += 46 + p.nameBytes.length;
        });

        const totalSize = localTotal + cdTotal + 22;
        const output = new Uint8Array(totalSize);
        const view = new DataView(output.buffer);

        let pos = 0;
        // Local File Headers + Data
        prepared.forEach((p) => {
            writeU32(view, pos, 0x04034b50); // signature
            writeU16(view, pos + 4, 20); // version needed (2.0)
            writeU16(view, pos + 6, 0x0800); // UTF-8 flag
            writeU16(view, pos + 8, p.method); // compression method
            writeU16(view, pos + 10, 0); // mod time
            writeU16(view, pos + 12, 0x5421); // mod date
            writeU32(view, pos + 14, p.crc);
            writeU32(view, pos + 18, p.compSize);
            writeU32(view, pos + 22, p.rawSize);
            writeU16(view, pos + 26, p.nameBytes.length);
            writeU16(view, pos + 28, 0); // extra len
            pos += 30;
            output.set(p.nameBytes, pos);
            pos += p.nameBytes.length;
            output.set(p.compData, pos);
            pos += p.compSize;
        });

        const cdStart = pos;
        // Central Directory Headers
        prepared.forEach((p) => {
            writeU32(view, pos, 0x02014b50); // signature
            writeU16(view, pos + 4, 20); // version made by
            writeU16(view, pos + 6, 20); // version needed
            writeU16(view, pos + 8, 0x0800); // UTF-8 flag
            writeU16(view, pos + 10, p.method);
            writeU16(view, pos + 12, 0);
            writeU16(view, pos + 14, 0x5421);
            writeU32(view, pos + 16, p.crc);
            writeU32(view, pos + 20, p.compSize);
            writeU32(view, pos + 24, p.rawSize);
            writeU16(view, pos + 28, p.nameBytes.length);
            writeU16(view, pos + 30, 0); // extra len
            writeU16(view, pos + 32, 0); // comment len
            writeU16(view, pos + 34, 0); // disk number
            writeU16(view, pos + 36, 0); // internal attrs
            writeU32(view, pos + 38, 0); // external attrs
            writeU32(view, pos + 42, p.localOffset);
            pos += 46;
            output.set(p.nameBytes, pos);
            pos += p.nameBytes.length;
        });

        // End of Central Directory Record
        writeU32(view, pos, 0x06054b50);
        writeU16(view, pos + 4, 0);
        writeU16(view, pos + 6, 0);
        writeU16(view, pos + 8, prepared.length);
        writeU16(view, pos + 10, prepared.length);
        writeU32(view, pos + 12, cdTotal);
        writeU32(view, pos + 16, cdStart);
        writeU16(view, pos + 20, 0);

        return output;
    }

    async function generateDocxBytes(state) {
        const entries = buildDocxContentXml(state);
        return buildZipUint8Array(entries);
    }

    async function downloadDocx(state) {
        const resolvedState =
            state && state.basics && Array.isArray(state.sections)
                ? state
                : app.Storage && app.Storage.load
                  ? app.Storage.load()
                  : app.DEFAULT_RESUME;

        const bytes = await generateDocxBytes(resolvedState);
        const blob = new Blob([bytes], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${getFileName(resolvedState)}.docx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function analyzeAts(state) {
        const basics = (state && state.basics) || {};
        const name = stripHtmlToText(basics.name);
        const role = stripHtmlToText(basics.role);
        const flatContacts = [];
        (basics.contactRows || []).forEach((row) => {
            (row || []).forEach((c) => flatContacts.push(c));
        });

        const hasEmail = flatContacts.some((c) => c.field === 'email' && /@/.test(stripHtmlToText(c.text)));
        const hasPhone = flatContacts.some((c) => c.field === 'phone' && /\d{7,}/.test(stripHtmlToText(c.text).replace(/\D/g, '')));
        const hasProfileUrl = flatContacts.some((c) =>
            ['linkedin', 'github', 'portfolio'].includes(c.field) && normalizeHyperlinkUrl(c.href)
        );

        const sections = getOrderedVisibleSections(state);
        const sectionTypes = new Set(sections.map((s) => s.type));
        const hasCoreSections = ['skills', 'experience', 'projects', 'education'].every((t) => sectionTypes.has(t));

        const allBullets = [];
        sections.forEach((s) => {
            if (s.type === 'experience' || s.type === 'projects' || s.type === 'achievements') {
                (s.items || []).forEach((item) => {
                    (item.bullets || []).forEach((b) => {
                        const text = stripHtmlToText(b);
                        if (text) allBullets.push(text);
                    });
                });
            }
        });
        const quantifiedCount = allBullets.filter((b) => /\d+[%+kKmM]?|\b\d{4}\b/.test(b)).length;

        const summarySection = sections.find((s) => s.type === 'summary');
        const showSummaryCheck = Boolean(summarySection);
        const summaryWords = summarySection
            ? stripHtmlToText(summarySection.content).split(/\s+/).filter(Boolean).length
            : 0;
        const hasGoodSummary = !showSummaryCheck || summaryWords >= 20;
        const showRole = !(state && state.settings && state.settings.showRoleTitle === false);

        const asciiArrowHits = [];
        sections.forEach((s) => {
            if (s.type === 'projects') {
                (s.items || []).forEach((item) => {
                    if (/->|<-/.test(stripHtmlToText(item.linkLabel))) {
                        asciiArrowHits.push(stripHtmlToText(item.linkLabel));
                    }
                });
            }
        });
        allBullets.forEach((b) => {
            if (/->|<-/.test(b)) asciiArrowHits.push(b);
        });

        const lines = [];
        if (name) lines.push(name);
        if (state.settings && state.settings.showRoleTitle !== false && role) lines.push(role);
        (basics.contactRows || []).forEach((row) => {
            const parts = (row || []).map((c) => stripHtmlToText(c.text)).filter(Boolean);
            if (parts.length) lines.push(parts.join(' | '));
        });

        sections.forEach((s) => {
            lines.push('');
            lines.push(stripHtmlToText(s.title).toUpperCase());
            if (s.type === 'skills') {
                (s.items || []).forEach((item) => {
                    lines.push(`${stripHtmlToText(item.label)} ${stripHtmlToText(item.value)}`.trim());
                });
            } else if (s.type === 'experience') {
                (s.items || []).forEach((item) => {
                    lines.push(`${stripHtmlToText(item.title)} — ${stripHtmlToText(item.dates)}`.trim());
                    (item.bullets || []).forEach((b) => lines.push(`• ${stripHtmlToText(b)}`));
                });
            } else if (s.type === 'projects') {
                (s.items || []).forEach((item) => {
                    const linkPart = normalizeHyperlinkUrl(item.linkHref) ? ` (${item.linkHref})` : '';
                    lines.push(`${stripHtmlToText(item.name)}${linkPart}`);
                    const stack = stripHtmlToText(item.stack);
                    if (stack) lines.push(stack);
                    (item.bullets || []).forEach((b) => lines.push(`• ${stripHtmlToText(b)}`));
                });
            } else if (s.type === 'achievements') {
                (s.items || []).forEach((g) => {
                    (g.bullets || []).forEach((b) => lines.push(`• ${stripHtmlToText(b)}`));
                });
            } else if (s.type === 'certifications') {
                (s.items || []).forEach((c) => {
                    const t = stripHtmlToText(c);
                    if (t) lines.push(`• ${t}`);
                });
            } else if (s.type === 'education') {
                (s.items || []).forEach((item) => {
                    lines.push(`${stripHtmlToText(item.degree)} | ${stripHtmlToText(item.date)}`);
                    lines.push(`${stripHtmlToText(item.institution)} | ${stripHtmlToText(item.score)}`);
                });
            } else {
                const text = stripHtmlToText(s.content);
                if (text) lines.push(text);
            }
        });

        const checks = [
            {
                label: 'Real OpenXML .DOCX engine',
                pass: true,
                detail: 'Exports native WordprocessingML paragraphs & hyperlinks (no tables or altChunk).'
            },
            {
                label: 'Profile summary',
                pass: hasGoodSummary,
                detail: !showSummaryCheck
                    ? 'Hidden (optional) — click "+ Summary" in the sidebar to show it.'
                    : hasGoodSummary
                      ? `${summaryWords}-word overview covering skills, experience, and goal.`
                      : 'Expand your visible Summary section to at least 20 words.'
            },
            {
                label: 'Clean punctuation & symbols',
                pass: asciiArrowHits.length === 0,
                detail:
                    asciiArrowHits.length === 0
                        ? 'No ASCII arrows ("->") or mailto: relationship artifacts found.'
                        : `Found ${asciiArrowHits.length} ASCII arrow(s) ("->" / "<-"); remove arrows or use clean text.`
            },
            {
                label: showRole ? 'Name & role present' : 'Name present',
                pass: showRole ? Boolean(name && role) : Boolean(name),
                detail: showRole
                    ? name && role
                        ? `${name} · ${role}`
                        : 'Add both your full name and target role.'
                    : name
                      ? `${name} (role title hidden)`
                      : 'Add your full name.'
            },
            {
                label: 'Email & phone detected',
                pass: hasEmail && hasPhone,
                detail: hasEmail && hasPhone ? 'Plain-text contact details are machine-readable.' : 'Ensure both email and phone are valid.'
            },
            {
                label: 'Profile URLs linked',
                pass: hasProfileUrl,
                detail: hasProfileUrl ? 'Hyperlinks are stored as real Word external relationships.' : 'Add a valid GitHub, LinkedIn, or portfolio URL.'
            },
            {
                label: 'Core ATS section headings',
                pass: hasCoreSections,
                detail: hasCoreSections ? 'Skills, Experience, Projects, and Education are visible.' : 'Keep Skills, Experience, Projects, and Education visible.'
            },
            {
                label: 'Bullet points & length',
                pass: allBullets.length >= 6 && allBullets.length <= 24,
                detail: `${allBullets.length} bullets found (${quantifiedCount} include numbers/metrics).`
            }
        ];

        const passed = checks.filter((c) => c.pass).length;
        return {
            checks,
            scorePct: Math.round((passed / checks.length) * 100),
            plainText: lines.join('\n').trim()
        };
    }

    app.Exporter = {
        CLASSIC_ORDER,
        getFileName,
        triggerPrint,
        generateDocxBytes,
        downloadDocx,
        analyzeAts
    };
})(window);
