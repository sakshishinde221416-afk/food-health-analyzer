(function () {
    const STORAGE_KEY = 'checkbite_expiry_watchlist_v1';

    function tr(key, fallback, vars) {
        if (window.I18N && typeof window.I18N.t === 'function') {
            const res = window.I18N.t(key, vars);
            return res !== key ? res : fallback;
        }
        if (vars && typeof fallback === 'string') {
            return fallback.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
        }
        return fallback;
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function toIsoDate(dateObj) {
        return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
    }

    function getTodayMidnight() {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    function parseIsoDateLocal(isoStr) {
        if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
        const [y, m, d] = isoStr.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return dt;
    }

    function addDaysToToday(days) {
        const base = getTodayMidnight();
        base.setDate(base.getDate() + days);
        return toIsoDate(base);
    }

    function addMonthsToToday(months) {
        const base = getTodayMidnight();
        const targetMonth = base.getMonth() + months;
        base.setMonth(targetMonth);
        return toIsoDate(base);
    }

    /**
     * Parses a scanned string for GS1 AI (17) expiration date (YYMMDD) and AI (01) GTIN.
     * Supports parenthesized format e.g. "(01)08901234567890(17)261231"
     * and raw GS1-128 format e.g. "]C1010890123456789017261231" or "010890123456789017261231".
     * Returns { raw, lookupBarcode, expiryDate, isGs1 }.
     */
    function parseGs1Barcode(rawInput) {
        const raw = String(rawInput || '').trim();
        if (!raw) {
            return { raw: '', lookupBarcode: '', expiryDate: null, isGs1: false };
        }

        const cleaned = raw.replace(/^\]C1|^\]e0|^\]d2|^\]Q3/i, '').trim();

        let gtin = null;
        let yymmdd = null;

        // 1. Parenthesized GS1: (01)14digits ... (17)6digits
        const parenExp = cleaned.match(/\(17\)(\d{6})/);
        if (parenExp) {
            yymmdd = parenExp[1];
            const parenGtin = cleaned.match(/\(01\)(\d{14})/);
            if (parenGtin) gtin = parenGtin[1];
        } else {
            // 2. Unparenthesized GS1 starting with AI 01 (14-digit GTIN) followed by AI 17 (6-digit YYMMDD)
            const rawGs1 = cleaned.match(/^01(\d{14})(?:[\x1d]?17(\d{6}))/);
            if (rawGs1) {
                gtin = rawGs1[1];
                yymmdd = rawGs1[2];
            } else {
                // Also support standalone AI 17 token separated by GS (\x1d) or prefix
                const sepExp = cleaned.match(/\x1d17(\d{6})/);
                if (sepExp) {
                    yymmdd = sepExp[1];
                }
            }
        }

        let expiryDate = null;
        if (yymmdd) {
            const yy = parseInt(yymmdd.slice(0, 2), 10);
            const mm = parseInt(yymmdd.slice(2, 4), 10);
            let dd = parseInt(yymmdd.slice(4, 6), 10);
            const year = 2000 + yy;

            if (mm >= 1 && mm <= 12) {
                // GS1 AI 17 allows DD="00" meaning last day of the month
                if (dd === 0) {
                    dd = new Date(year, mm, 0).getDate();
                }
                const candidate = new Date(year, mm - 1, dd);
                if (
                    candidate.getFullYear() === year &&
                    candidate.getMonth() === mm - 1 &&
                    candidate.getDate() === dd
                ) {
                    expiryDate = toIsoDate(candidate);
                }
            }
        }

        let lookupBarcode = cleaned;
        if (gtin) {
            // Trim single leading 0 on 14-digit GTIN to match standard 13-digit EAN when applicable
            lookupBarcode = gtin.length === 14 && gtin.startsWith('0') ? gtin.slice(1) : gtin;
        } else if (/^\d+$/.test(cleaned)) {
            lookupBarcode = cleaned;
        }

        return {
            raw,
            lookupBarcode,
            expiryDate,
            isGs1: Boolean(expiryDate || gtin),
        };
    }

    function readItems() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function writeItems(items) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
        } catch (e) {
            console.warn('[ExpiryTracker] Failed to persist watchlist:', e);
        }
    }

    function computeExpiryMeta(item) {
        if (!item) return { effectiveStatus: 'fresh', daysRemaining: null };
        if (item.status === 'used') {
            return { effectiveStatus: 'used', daysRemaining: null };
        }
        const exp = parseIsoDateLocal(item.expiryDate);
        if (!exp) {
            return { effectiveStatus: 'fresh', daysRemaining: null };
        }
        const today = getTodayMidnight();
        const diffDays = Math.round((exp.getTime() - today.getTime()) / 86400000);
        const leadDays = Number.isFinite(Number(item.alertDaysBefore)) ? Number(item.alertDaysBefore) : 3;

        if (diffDays < 0) {
            return { effectiveStatus: 'expired', daysRemaining: diffDays };
        }
        if (diffDays === 0) {
            return { effectiveStatus: 'expires_today', daysRemaining: 0 };
        }
        if (diffDays <= leadDays) {
            return { effectiveStatus: 'expiring_soon', daysRemaining: diffDays };
        }
        return { effectiveStatus: 'fresh', daysRemaining: diffDays };
    }

    function getAllItems(syncExpired = true) {
        const items = readItems();
        let mutated = false;

        const normalized = items.map((item) => {
            const meta = computeExpiryMeta(item);
            let nextStatus = item.status || 'active';
            if (nextStatus === 'active' && meta.effectiveStatus === 'expired') {
                nextStatus = 'expired';
                mutated = true;
            } else if (nextStatus === 'expired' && meta.effectiveStatus !== 'expired') {
                nextStatus = 'active';
                mutated = true;
            }
            return { ...item, status: nextStatus, _meta: meta };
        });

        if (syncExpired && mutated) {
            writeItems(normalized.map(({ _meta, ...rest }) => rest));
        }

        // Sort: expired/today/soon first, then ascending expiryDate, then used at bottom
        const priority = { expired: 0, expires_today: 1, expiring_soon: 2, fresh: 3, used: 4 };
        normalized.sort((a, b) => {
            const pa = priority[a._meta.effectiveStatus] ?? 5;
            const pb = priority[b._meta.effectiveStatus] ?? 5;
            if (pa !== pb) return pa - pb;
            return String(a.expiryDate || '').localeCompare(String(b.expiryDate || ''));
        });

        return normalized;
    }

    function saveItem({ id = null, barcode, name = '', brand = '', expiryDate, alertDaysBefore = 3 }) {
        const items = readItems();
        const cleanDate = String(expiryDate || '').trim();
        const lead = Math.max(0, parseInt(alertDaysBefore, 10) || 3);
        const cleanBarcode = String(barcode || '').trim();
        const cleanName = String(name || '').trim();
        const cleanBrand = String(brand || '').trim();

        const exp = parseIsoDateLocal(cleanDate);
        const today = getTodayMidnight();
        const initialStatus = exp && exp < today ? 'expired' : 'active';

        let savedRecord = null;
        if (id) {
            const idx = items.findIndex((x) => x.id === id);
            if (idx !== -1) {
                items[idx] = {
                    ...items[idx],
                    barcode: cleanBarcode || items[idx].barcode,
                    name: cleanName,
                    brand: cleanBrand || items[idx].brand || '',
                    expiryDate: cleanDate,
                    alertDaysBefore: lead,
                    status: initialStatus,
                };
                savedRecord = items[idx];
            }
        }

        if (!savedRecord) {
            savedRecord = {
                id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                barcode: cleanBarcode,
                name: cleanName,
                brand: cleanBrand,
                expiryDate: cleanDate,
                alertDaysBefore: lead,
                createdAt: new Date().toISOString(),
                status: initialStatus,
            };
            items.unshift(savedRecord);
        }

        writeItems(items);
        notifySubscribers();
        return savedRecord;
    }

    function markItemStatus(id, status) {
        const items = readItems();
        const idx = items.findIndex((x) => x.id === id);
        if (idx === -1) return false;
        if (status === 'active') {
            const meta = computeExpiryMeta({ ...items[idx], status: 'active' });
            items[idx].status = meta.effectiveStatus === 'expired' ? 'expired' : 'active';
        } else {
            items[idx].status = status;
        }
        writeItems(items);
        notifySubscribers();
        return true;
    }

    function removeItem(id) {
        const items = readItems().filter((x) => x.id !== id);
        writeItems(items);
        notifySubscribers();
    }

    function getItemsByBarcode(barcode) {
        const clean = String(barcode || '').trim();
        if (!clean) return [];
        return getAllItems().filter((item) => item.barcode === clean && item.status !== 'used');
    }

    function formatBadgeAndCountdown(item) {
        const meta = item._meta || computeExpiryMeta(item);
        const d = meta.daysRemaining;

        if (meta.effectiveStatus === 'used') {
            return {
                badgeText: tr('expiry.status_used', 'Used / Consumed'),
                badgeCls: 'bg-slate-200 text-slate-700 border-slate-300',
                detailText: tr('expiry.detail_used', 'Marked as consumed'),
            };
        }
        if (meta.effectiveStatus === 'expired') {
            const ago = Math.abs(d);
            const detail =
                ago === 1
                    ? tr('expiry.expired_yesterday', 'Expired yesterday')
                    : tr('expiry.expired_days_ago', `Expired ${ago} days ago`, { days: ago });
            return {
                badgeText: tr('expiry.status_expired', 'Expired'),
                badgeCls: 'bg-rose-100 text-rose-800 border-rose-200',
                detailText: detail,
            };
        }
        if (meta.effectiveStatus === 'expires_today') {
            return {
                badgeText: tr('expiry.status_expires_today', 'Expires Today'),
                badgeCls: 'bg-rose-100 text-rose-800 border-rose-300',
                detailText: tr('expiry.detail_today', 'Use today!'),
            };
        }
        if (meta.effectiveStatus === 'expiring_soon') {
            const detail =
                d === 1
                    ? tr('expiry.expires_tomorrow', 'Expires tomorrow')
                    : tr('expiry.expires_in_days', `In ${d} days`, { days: d });
            return {
                badgeText: tr('expiry.status_expiring_soon', 'Expiring Soon'),
                badgeCls: 'bg-amber-100 text-amber-800 border-amber-200',
                detailText: detail,
            };
        }
        const detail =
            d === 1
                ? tr('expiry.expires_tomorrow', 'Expires tomorrow')
                : tr('expiry.expires_in_days', `In ${d} days`, { days: d });
        return {
            badgeText: tr('expiry.status_fresh', 'Fresh'),
            badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
            detailText: detail,
        };
    }

    // --- ALERT BANNER RENDERER ---
    function renderAlertBanners() {
        const containers = document.querySelectorAll('[data-expiry-alert-banner]');
        if (!containers.length) return;

        const all = getAllItems();
        const urgent = all.filter((item) =>
            ['expired', 'expires_today', 'expiring_soon'].includes(item._meta.effectiveStatus)
        );
        const expiredCount = urgent.filter((i) => i._meta.effectiveStatus === 'expired').length;
        const todayCount = urgent.filter((i) => i._meta.effectiveStatus === 'expires_today').length;
        const soonCount = urgent.filter((i) => i._meta.effectiveStatus === 'expiring_soon').length;

        containers.forEach((box) => {
            if (urgent.length === 0) {
                box.classList.add('hidden');
                box.innerHTML = '';
                return;
            }

            box.classList.remove('hidden');
            const topItems = urgent.slice(0, 3);
            const hasExpiredOrToday = expiredCount > 0 || todayCount > 0;
            const wrapperCls = hasExpiredOrToday
                ? 'bg-rose-50/95 border-rose-200 text-rose-900'
                : 'bg-amber-50/95 border-amber-200 text-amber-900';

            const summaryParts = [];
            if (expiredCount > 0) {
                summaryParts.push(tr('expiry.banner_expired_count', `${expiredCount} expired`, { count: expiredCount }));
            }
            if (todayCount > 0) {
                summaryParts.push(tr('expiry.banner_today_count', `${todayCount} expiring today`, { count: todayCount }));
            }
            if (soonCount > 0) {
                summaryParts.push(tr('expiry.banner_soon_count', `${soonCount} expiring soon`, { count: soonCount }));
            }

            const itemsHtml = topItems
                .map((item) => {
                    const info = formatBadgeAndCountdown(item);
                    const displayName = item.name || `${tr('common.barcode_label', 'Barcode:')} ${item.barcode}`;
                    return `
                        <div class="flex items-center justify-between gap-2 bg-white/90 border border-slate-200/80 rounded-xl px-3 py-2 text-xs">
                            <div class="min-w-0 flex items-center gap-2 flex-wrap">
                                <span class="px-2 py-0.5 rounded-full font-extrabold border ${info.badgeCls}">${escapeHtml(info.badgeText)}</span>
                                <span class="font-bold text-slate-900 truncate">${escapeHtml(displayName)}</span>
                                <span class="text-slate-500 font-medium">(${escapeHtml(item.expiryDate)} • ${escapeHtml(info.detailText)})</span>
                            </div>
                            <button type="button" data-expiry-mark-used="${escapeHtml(item.id)}" class="px-2.5 py-1 rounded-lg font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer shrink-0">
                                ✓ ${escapeHtml(tr('expiry.mark_used_short', 'Used'))}
                            </button>
                        </div>
                    `;
                })
                .join('');

            box.innerHTML = `
                <div class="rounded-3xl border p-5 shadow-sm mb-6 ${wrapperCls}">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                        <div class="flex items-center gap-2.5">
                            <span class="text-xl">⏰</span>
                            <div>
                                <div class="text-sm font-extrabold">${escapeHtml(tr('expiry.banner_title', 'Expiry Alerts'))}</div>
                                <div class="text-xs font-semibold opacity-90">${escapeHtml(summaryParts.join(' • '))}</div>
                            </div>
                        </div>
                        <a href="/products/expiry/" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-slate-800 border border-slate-200 hover:bg-slate-100 transition-colors self-start sm:self-center whitespace-nowrap">
                            ${escapeHtml(tr('expiry.view_watchlist', 'Open Expiry Watchlist →'))}
                        </a>
                    </div>
                    <div class="space-y-2">${itemsHtml}</div>
                </div>
            `;
        });
    }

    // --- WATCHLIST PAGE / PANEL RENDERER ---
    let activeWatchlistFilter = 'all';

    function renderWatchlists() {
        const containers = document.querySelectorAll('[data-expiry-watchlist-container]');
        if (!containers.length) return;

        const all = getAllItems();
        const counts = {
            all: all.length,
            urgent: all.filter((i) => ['expired', 'expires_today', 'expiring_soon'].includes(i._meta.effectiveStatus)).length,
            active: all.filter((i) => i.status !== 'used' && i._meta.effectiveStatus !== 'expired').length,
            used: all.filter((i) => i.status === 'used').length,
        };

        const filtered = all.filter((item) => {
            if (activeWatchlistFilter === 'urgent') {
                return ['expired', 'expires_today', 'expiring_soon'].includes(item._meta.effectiveStatus);
            }
            if (activeWatchlistFilter === 'active') {
                return item.status !== 'used' && item._meta.effectiveStatus !== 'expired';
            }
            if (activeWatchlistFilter === 'used') {
                return item.status === 'used';
            }
            return true;
        });

        containers.forEach((root) => {
            const filterTab = (key, label, count) => {
                const isSel = activeWatchlistFilter === key;
                const cls = isSel
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200';
                return `<button type="button" data-watchlist-filter="${key}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${cls}">${escapeHtml(label)} (${count})</button>`;
            };

            const filtersHtml = `
                <div class="flex items-center justify-between flex-wrap gap-3 mb-5">
                    <div class="flex items-center gap-2 flex-wrap">
                        ${filterTab('all', tr('expiry.filter_all', 'All'), counts.all)}
                        ${filterTab('urgent', tr('expiry.filter_urgent', 'Needs Attention'), counts.urgent)}
                        ${filterTab('active', tr('expiry.filter_active', 'Active'), counts.active)}
                        ${filterTab('used', tr('expiry.filter_used', 'Used'), counts.used)}
                    </div>
                    <button type="button" data-expiry-open-modal="manual" class="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors cursor-pointer">
                        + ${escapeHtml(tr('expiry.add_item_btn', 'Add Product Expiry'))}
                    </button>
                </div>
            `;

            if (all.length === 0) {
                root.innerHTML = `
                    ${filtersHtml}
                    <div class="bg-white rounded-3xl border border-slate-200/90 p-10 text-center shadow-sm">
                        <div class="text-4xl mb-3">📅</div>
                        <h3 class="text-lg font-extrabold text-slate-900 mb-1">${escapeHtml(tr('expiry.empty_title', 'No tracked expiry dates yet'))}</h3>
                        <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-5">${escapeHtml(tr('expiry.empty_desc', 'Scan a product barcode or add one manually to get alerts before food expires.'))}</p>
                        <div class="flex items-center justify-center gap-3 flex-wrap">
                            <a href="/products/search/" class="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 transition-colors">
                                ${escapeHtml(tr('expiry.go_to_scanner', '📷 Go to Barcode Scanner'))}
                            </a>
                            <button type="button" data-expiry-open-modal="manual" class="px-5 py-2.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer">
                                + ${escapeHtml(tr('expiry.add_item_btn', 'Add Product Expiry'))}
                            </button>
                        </div>
                    </div>
                `;
                return;
            }

            if (filtered.length === 0) {
                root.innerHTML = `
                    ${filtersHtml}
                    <div class="bg-white rounded-3xl border border-slate-200/90 p-10 text-center shadow-sm">
                        <div class="text-3xl mb-2">✅</div>
                        <p class="text-sm font-bold text-slate-700">${escapeHtml(tr('expiry.filter_empty', 'No items in this category.'))}</p>
                    </div>
                `;
                return;
            }

            const cardsHtml = filtered
                .map((item) => {
                    const info = formatBadgeAndCountdown(item);
                    const displayName = item.name || tr('common.unknown_product', 'Unknown Product');
                    const isUsed = item.status === 'used';

                    return `
                        <div class="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm hover:shadow-md transition-all ${isUsed ? 'opacity-75' : ''}">
                            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                                <div>
                                    <h3 class="text-lg font-extrabold text-slate-900 ${isUsed ? 'line-through text-slate-500' : ''}">${escapeHtml(displayName)}</h3>
                                    <div class="flex items-center gap-2 flex-wrap text-xs text-slate-500 font-medium mt-1">
                                        ${item.brand ? `<span><strong>${escapeHtml(tr('common.brand_label', 'Brand:'))}</strong> ${escapeHtml(item.brand)}</span><span>•</span>` : ''}
                                        ${item.barcode ? `<span class="font-mono"><strong>${escapeHtml(tr('common.barcode_label', 'Barcode:'))}</strong> ${escapeHtml(item.barcode)}</span>` : ''}
                                    </div>
                                </div>
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="px-3 py-1 rounded-full text-xs font-extrabold border ${info.badgeCls}">${escapeHtml(info.badgeText)}</span>
                                </div>
                            </div>

                            <div class="flex items-center gap-3 flex-wrap text-xs font-semibold text-slate-600 mt-3">
                                <span class="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                                    📅 ${escapeHtml(tr('expiry.expires_on_label', 'Expiry:'))} <strong class="text-slate-900">${escapeHtml(item.expiryDate)}</strong>
                                </span>
                                <span class="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                                    ⏱️ ${escapeHtml(info.detailText)}
                                </span>
                                <span class="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                                    🔔 ${escapeHtml(tr('expiry.alert_before_chip', `Alert ${item.alertDaysBefore}d before`, { days: item.alertDaysBefore }))}
                                </span>
                            </div>

                            <div class="flex items-center justify-between flex-wrap gap-2 mt-4 pt-3 border-t border-slate-100">
                                <div class="flex items-center gap-2 flex-wrap">
                                    ${
                                        isUsed
                                            ? `<button type="button" data-expiry-reactivate="${escapeHtml(item.id)}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 transition-colors cursor-pointer">↺ ${escapeHtml(tr('expiry.reactivate_btn', 'Mark Active'))}</button>`
                                            : `<button type="button" data-expiry-mark-used="${escapeHtml(item.id)}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer">✓ ${escapeHtml(tr('expiry.mark_used_btn', 'Mark Used / Consumed'))}</button>`
                                    }
                                    <button type="button" data-expiry-edit="${escapeHtml(item.id)}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer">
                                        ✏️ ${escapeHtml(tr('expiry.edit_btn', 'Edit Date'))}
                                    </button>
                                    ${
                                        item.barcode
                                            ? `<a href="/products/search/?barcode=${encodeURIComponent(item.barcode)}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 transition-colors">🔍 ${escapeHtml(tr('common.view_product', 'View Product'))}</a>`
                                            : ''
                                    }
                                </div>
                                <button type="button" data-expiry-delete="${escapeHtml(item.id)}" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer">
                                    🗑️ ${escapeHtml(tr('common.remove', 'Remove'))}
                                </button>
                            </div>
                        </div>
                    `;
                })
                .join('');

            root.innerHTML = `${filtersHtml}<div class="space-y-4">${cardsHtml}</div>`;
        });
    }

    // --- MODAL CONTROLLER ---
    function openModal(opts = {}) {
        const modal = document.getElementById('expiry-tracker-modal');
        if (!modal) return;

        const idInput = document.getElementById('expiry-item-id');
        const barcodeInput = document.getElementById('expiry-barcode-input');
        const nameInput = document.getElementById('expiry-name-input');
        const brandInput = document.getElementById('expiry-brand-input');
        const dateInput = document.getElementById('expiry-date-input');
        const alertSelect = document.getElementById('expiry-alert-days');
        const gs1Badge = document.getElementById('expiry-gs1-badge');
        const modalTitle = document.getElementById('expiry-modal-title');
        const errEl = document.getElementById('expiry-modal-error');

        if (errEl) {
            errEl.classList.add('hidden');
            errEl.textContent = '';
        }

        const isEdit = Boolean(opts.id);
        if (modalTitle) {
            modalTitle.textContent = isEdit
                ? tr('expiry.modal_edit_title', 'Edit Expiry Date')
                : tr('expiry.modal_add_title', 'Set Product Expiry Date');
        }

        if (idInput) idInput.value = opts.id || '';
        if (barcodeInput) barcodeInput.value = opts.barcode || '';
        if (nameInput) nameInput.value = opts.name || '';
        if (brandInput) brandInput.value = opts.brand || '';
        if (dateInput) dateInput.value = opts.expiryDate || addDaysToToday(7);
        if (alertSelect) alertSelect.value = String(opts.alertDaysBefore !== undefined ? opts.alertDaysBefore : 3);

        if (gs1Badge) {
            if (opts.fromGs1 && opts.expiryDate) {
                gs1Badge.classList.remove('hidden');
            } else {
                gs1Badge.classList.add('hidden');
            }
        }

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        if (dateInput) dateInput.focus();
    }

    function closeModal() {
        const modal = document.getElementById('expiry-tracker-modal');
        if (!modal) return;
        modal.classList.add('hidden');
        document.body.style.overflow = '';
    }

    const subscribers = [];
    function notifySubscribers() {
        renderAlertBanners();
        renderWatchlists();
        subscribers.forEach((cb) => {
            try { cb(); } catch (e) {}
        });
        window.dispatchEvent(new CustomEvent('checkbite:expiryUpdated'));
    }

    document.addEventListener('DOMContentLoaded', () => {
        const modal = document.getElementById('expiry-tracker-modal');
        const form = document.getElementById('expiry-tracker-form');
        const dateInput = document.getElementById('expiry-date-input');
        const errEl = document.getElementById('expiry-modal-error');

        // Delegated clicks for banner, watchlist, and modal controls
        document.addEventListener('click', (e) => {
            const markBtn = e.target.closest('[data-expiry-mark-used]');
            if (markBtn) {
                markItemStatus(markBtn.getAttribute('data-expiry-mark-used'), 'used');
                return;
            }

            const reactBtn = e.target.closest('[data-expiry-reactivate]');
            if (reactBtn) {
                markItemStatus(reactBtn.getAttribute('data-expiry-reactivate'), 'active');
                return;
            }

            const delBtn = e.target.closest('[data-expiry-delete]');
            if (delBtn) {
                removeItem(delBtn.getAttribute('data-expiry-delete'));
                return;
            }

            const editBtn = e.target.closest('[data-expiry-edit]');
            if (editBtn) {
                const id = editBtn.getAttribute('data-expiry-edit');
                const found = getAllItems().find((x) => x.id === id);
                if (found) openModal(found);
                return;
            }

            const openManual = e.target.closest('[data-expiry-open-modal]');
            if (openManual) {
                openModal({});
                return;
            }

            const filterBtn = e.target.closest('[data-watchlist-filter]');
            if (filterBtn) {
                activeWatchlistFilter = filterBtn.getAttribute('data-watchlist-filter') || 'all';
                renderWatchlists();
                return;
            }

            const quickChip = e.target.closest('[data-expiry-quick-days],[data-expiry-quick-months]');
            if (quickChip && dateInput) {
                const days = quickChip.getAttribute('data-expiry-quick-days');
                const months = quickChip.getAttribute('data-expiry-quick-months');
                if (days !== null) {
                    dateInput.value = addDaysToToday(parseInt(days, 10));
                } else if (months !== null) {
                    dateInput.value = addMonthsToToday(parseInt(months, 10));
                }
                return;
            }

            if (e.target.closest('[data-expiry-modal-close]') || (modal && e.target === modal)) {
                closeModal();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
                closeModal();
            }
        });

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const idVal = document.getElementById('expiry-item-id')?.value || '';
                const barcodeVal = document.getElementById('expiry-barcode-input')?.value || '';
                const nameVal = document.getElementById('expiry-name-input')?.value || '';
                const brandVal = document.getElementById('expiry-brand-input')?.value || '';
                const dateVal = dateInput ? dateInput.value : '';
                const alertDaysVal = document.getElementById('expiry-alert-days')?.value || '3';

                if (!dateVal || !parseIsoDateLocal(dateVal)) {
                    if (errEl) {
                        errEl.textContent = tr('expiry.err_invalid_date', 'Please select a valid expiry date.');
                        errEl.classList.remove('hidden');
                    }
                    return;
                }

                saveItem({
                    id: idVal || null,
                    barcode: barcodeVal,
                    name: nameVal,
                    brand: brandVal,
                    expiryDate: dateVal,
                    alertDaysBefore: parseInt(alertDaysVal, 10) || 3,
                });

                closeModal();
            });
        }

        const initialRender = () => {
            renderAlertBanners();
            renderWatchlists();
        };

        if (window.I18N && window.I18N.ready) {
            window.I18N.ready().then(initialRender);
            window.I18N.onChange(initialRender);
        } else {
            initialRender();
        }
    });

    window.ExpiryTracker = {
        parseGs1Barcode,
        getAllItems,
        getItemsByBarcode,
        saveItem,
        markItemStatus,
        removeItem,
        computeExpiryMeta,
        formatBadgeAndCountdown,
        openModal,
        closeModal,
        renderAlertBanners,
        renderWatchlists,
        onUpdate: (cb) => { if (typeof cb === 'function') subscribers.push(cb); },
    };
})();
