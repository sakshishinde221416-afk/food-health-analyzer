document.addEventListener('DOMContentLoaded', () => {
    const catalogEl = document.getElementById('explore-catalog-data');
    const savedEl = document.getElementById('explore-saved-barcodes');
    if (!catalogEl) return;

    const localCatalog = JSON.parse(catalogEl.textContent || '[]');
    const savedSet = new Set(savedEl ? JSON.parse(savedEl.textContent || '[]') : []);
    const initCfg = window.EXPLORE_INIT || {};

    const searchForm = document.getElementById('explore-search-form');
    const searchInput = document.getElementById('explore-search-input');
    const clearBtn = document.getElementById('explore-clear-btn');
    const browseAllBtn = document.getElementById('explore-browse-all-btn');
    const resetViewBtn = document.getElementById('explore-reset-view-btn');
    const emptyClearBtn = document.getElementById('explore-empty-clear-btn');
    const retryBtn = document.getElementById('explore-retry-btn');

    const apiBanner = document.getElementById('explore-api-banner');
    const skeletonGrid = document.getElementById('explore-skeleton-grid');
    const initialState = document.getElementById('explore-initial-state');
    const emptyState = document.getElementById('explore-empty-state');
    const noResultsDesc = document.getElementById('explore-no-results-desc');
    const resultsControls = document.getElementById('explore-results-controls');
    const resultsSummary = document.getElementById('explore-results-summary');
    const sourcePill = document.getElementById('explore-source-pill');
    const resultsGrid = document.getElementById('explore-results-grid');
    const loadMoreWrap = document.getElementById('explore-load-more-wrap');
    const loadMoreBtn = document.getElementById('explore-load-more-btn');

    const brandFilterSelect = document.getElementById('explore-brand-filter');
    const nutriscoreFilterSelect = document.getElementById('explore-nutriscore-filter');

    // Modal DOM
    const modal = document.getElementById('explore-detail-modal');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalFooterCloseBtn = document.getElementById('modal-footer-close-btn');
    const modalImg = document.getElementById('modal-product-img');
    const modalEmoji = document.getElementById('modal-emoji');
    const modalBrand = document.getElementById('modal-brand');
    const modalPackSize = document.getElementById('modal-pack-size');
    const modalNutriscore = document.getElementById('modal-nutriscore');
    const modalProductName = document.getElementById('modal-product-name');
    const modalBarcode = document.getElementById('modal-barcode');
    const modalSummary = document.getElementById('modal-summary');
    const modalAllergensWrap = document.getElementById('modal-allergens-wrap');
    const modalAllergens = document.getElementById('modal-allergens');
    const modalTags = document.getElementById('modal-tags');
    const modalIngredients = document.getElementById('modal-ingredients');
    const modalAnalyzeLink = document.getElementById('modal-analyze-link');
    const modalCompareLink = document.getElementById('modal-compare-link');
    const modalTrackExpiryBtn = document.getElementById('modal-track-expiry-btn');
    const modalSaveBtn = document.getElementById('modal-save-btn');

    let currentQuery = initCfg.initialQuery || '';
    let activeCategory = initCfg.initialCategory || '';
    let activeCategoryQuery = '';
    let loadedProducts = [];
    let currentPage = 1;
    let totalCount = 0;
    let hasMore = false;
    let lastSource = 'live';
    let lastLiveError = false;
    let selectedBrand = '';
    let selectedNutriScore = '';
    let selectedQuickTag = '';
    let activeProduct = null;
    let debounceTimer = null;
    let currentAbort = null;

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

    function getCurrentLang() {
        return window.I18N && typeof window.I18N.getLang === 'function' ? window.I18N.getLang() : 'en';
    }

    function getCookie(name) {
        let cookieValue = null;
        if (document.cookie && document.cookie !== '') {
            const cookies = document.cookie.split(';');
            for (let i = 0; i < cookies.length; i++) {
                const cookie = cookies[i].trim();
                if (cookie.substring(0, name.length + 1) === (name + '=')) {
                    cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                    break;
                }
            }
        }
        return cookieValue;
    }

    function getLocalizedSummary(item) {
        if (!item || !item.summary) return '';
        if (typeof item.summary === 'string') return item.summary;
        const lang = getCurrentLang();
        return item.summary[lang] || item.summary.en || '';
    }

    function getNutriScoreBadge(grade) {
        const g = String(grade || '').trim().toLowerCase();
        const styles = {
            a: 'bg-emerald-100 text-emerald-800 border-emerald-300',
            b: 'bg-lime-100 text-lime-800 border-lime-300',
            c: 'bg-amber-100 text-amber-800 border-amber-300',
            d: 'bg-orange-100 text-orange-800 border-orange-300',
            e: 'bg-rose-100 text-rose-800 border-rose-300',
        };
        if (!styles[g]) return null;
        return {
            text: `Nutri-Score ${g.toUpperCase()}`,
            shortText: g.toUpperCase(),
            cls: styles[g],
        };
    }

    function getTagLabel(tag) {
        const map = {
            high_protein: ['explore.tag_high_protein', 'High Protein', 'bg-sky-50 text-sky-700 border-sky-200'],
            probiotic: ['explore.tag_probiotic', 'Probiotic', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
            no_added_sugar: ['explore.tag_no_added_sugar', 'No Added Sugar', 'bg-teal-50 text-teal-700 border-teal-200'],
            high_fiber: ['explore.tag_high_fiber', 'High Fiber', 'bg-green-50 text-green-700 border-green-200'],
            high_sugar: ['explore.tag_high_sugar', 'High Sugar', 'bg-rose-50 text-rose-700 border-rose-200'],
            high_sodium: ['explore.tag_high_sodium', 'High Sodium', 'bg-amber-50 text-amber-700 border-amber-200'],
            whole_grain: ['explore.tag_whole_grain', 'Whole Grain', 'bg-indigo-50 text-indigo-700 border-indigo-200'],
            vegetarian: ['explore.tag_vegetarian', 'Vegetarian', 'bg-slate-100 text-slate-700 border-slate-200'],
        };
        const def = map[tag];
        if (!def) return { label: tag, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
        return { label: tr(def[0], def[1]), cls: def[2] };
    }

    function syncControlsUI() {
        if (clearBtn) {
            if (currentQuery.trim().length > 0) {
                clearBtn.classList.remove('hidden');
            } else {
                clearBtn.classList.add('hidden');
            }
        }

        document.querySelectorAll('.explore-cat-btn').forEach((btn) => {
            const cat = btn.getAttribute('data-cat-filter');
            const isSelected = activeCategory === cat;
            if (isSelected) {
                btn.classList.add('bg-sky-50', 'border-sky-500', 'ring-2', 'ring-sky-500/20');
                btn.classList.remove('bg-slate-50/70', 'bg-slate-100', 'border-slate-200/80', 'border-slate-200');
            } else {
                btn.classList.remove('bg-sky-50', 'border-sky-500', 'ring-2', 'ring-sky-500/20');
                if (cat === 'all') {
                    btn.classList.add('bg-slate-100', 'border-slate-200');
                } else {
                    btn.classList.add('bg-slate-50/70', 'border-slate-200/80');
                }
            }
        });

        document.querySelectorAll('.explore-tag-filter').forEach((btn) => {
            const tag = btn.getAttribute('data-quick-tag');
            if (selectedQuickTag === tag) {
                btn.classList.add('bg-sky-600', 'text-white', 'border-sky-600');
                btn.classList.remove('bg-slate-50', 'text-slate-600', 'border-slate-200');
            } else {
                btn.classList.remove('bg-sky-600', 'text-white', 'border-sky-600');
                btn.classList.add('bg-slate-50', 'text-slate-600', 'border-slate-200');
            }
        });
    }

    function filterLocalFallback(q, cat) {
        const cleanQ = (q || '').trim().toLowerCase();
        const cleanCat = (cat || '').trim().toLowerCase();
        return localCatalog.filter((item) => {
            if (cleanCat && cleanCat !== 'all' && item.category !== cleanCat) return false;
            if (!cleanQ) return true;
            const hay = [
                item.product_name,
                item.brand,
                item.pack_size,
                item.category.replace(/_/g, ' '),
                item.ingredients,
                (item.tags || []).join(' ').replace(/_/g, ' '),
                item.summary?.en || '',
            ].join(' ').toLowerCase();
            return hay.includes(cleanQ);
        });
    }

    function populateBrandDropdown() {
        if (!brandFilterSelect) return;
        const brands = Array.from(
            new Set(loadedProducts.map((p) => (p.brand || '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));

        const prev = selectedBrand;
        brandFilterSelect.innerHTML = '';
        const allOpt = document.createElement('option');
        allOpt.value = '';
        allOpt.textContent = tr('explore.filter_all_brands', 'All Brands');
        brandFilterSelect.appendChild(allOpt);

        brands.forEach((b) => {
            const opt = document.createElement('option');
            opt.value = b;
            opt.textContent = b;
            brandFilterSelect.appendChild(opt);
        });

        if (prev && brands.includes(prev)) {
            brandFilterSelect.value = prev;
        } else {
            selectedBrand = '';
            brandFilterSelect.value = '';
        }
    }

    function applyClientFilters() {
        return loadedProducts.filter((item) => {
            if (selectedBrand && (item.brand || '').trim() !== selectedBrand) return false;
            if (selectedNutriScore) {
                const g = (item.nutriscore_grade || '').toLowerCase();
                if (selectedNutriScore === 'ab') {
                    if (g !== 'a' && g !== 'b') return false;
                } else if (g !== selectedNutriScore) {
                    return false;
                }
            }
            if (selectedQuickTag && !(item.tags || []).includes(selectedQuickTag)) return false;
            return true;
        });
    }

    function renderGrid() {
        syncControlsUI();

        const hasActiveSearch = currentQuery.trim().length > 0 || activeCategory.trim().length > 0;
        if (!hasActiveSearch) {
            initialState.classList.remove('hidden');
            emptyState.classList.add('hidden');
            resultsControls.classList.add('hidden');
            resultsGrid.classList.add('hidden');
            loadMoreWrap.classList.add('hidden');
            apiBanner.classList.add('hidden');
            resultsGrid.innerHTML = '';
            return;
        }

        initialState.classList.add('hidden');

        if (lastLiveError) {
            apiBanner.classList.remove('hidden');
        } else {
            apiBanner.classList.add('hidden');
        }

        const filtered = applyClientFilters();

        if (filtered.length === 0) {
            resultsGrid.classList.add('hidden');
            resultsGrid.innerHTML = '';
            loadMoreWrap.classList.add('hidden');
            resultsControls.classList.toggle('hidden', loadedProducts.length === 0);
            emptyState.classList.remove('hidden');

            if (noResultsDesc) {
                const qText = currentQuery.trim() || activeCategoryQuery || activeCategory;
                noResultsDesc.textContent = tr(
                    'explore.no_results_desc',
                    `No packaged food items matched "${qText}". Try searching "yogurt", "amul", "maggi", or "oats".`,
                    { query: qText }
                );
            }
            return;
        }

        emptyState.classList.add('hidden');
        resultsControls.classList.remove('hidden');
        resultsGrid.classList.remove('hidden');

        const brandCount = new Set(filtered.map((m) => m.brand).filter(Boolean)).size || 1;
        if (resultsSummary) {
            const key = filtered.length === 1 ? 'explore.results_count_one' : 'explore.results_count_many';
            resultsSummary.textContent = tr(
                key,
                `Showing ${filtered.length} products across ${brandCount} brands`,
                { count: filtered.length, brands: brandCount }
            );
        }

        if (sourcePill) {
            sourcePill.textContent =
                lastSource === 'live'
                    ? tr('explore.source_live', '🌐 Live Market Catalog')
                    : tr('explore.source_offline', '📦 Local Catalog');
        }

        if (hasMore && !selectedBrand && !selectedNutriScore && !selectedQuickTag) {
            loadMoreWrap.classList.remove('hidden');
        } else {
            loadMoreWrap.classList.add('hidden');
        }

        resultsGrid.innerHTML = '';
        filtered.forEach((item) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'text-left bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all flex flex-col justify-between gap-4 cursor-pointer group';

            const topWrap = document.createElement('div');

            // Top row: Thumbnail / Emoji + Brand + Pack size + Nutri-Score
            const topRow = document.createElement('div');
            topRow.className = 'flex items-start gap-3 mb-3';

            const mediaBox = document.createElement('div');
            mediaBox.className = 'w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0';
            if (item.image_small) {
                const img = document.createElement('img');
                img.src = item.image_small;
                img.alt = item.product_name;
                img.loading = 'lazy';
                img.className = 'w-full h-full object-contain p-1';
                img.onerror = () => {
                    mediaBox.innerHTML = `<span class="text-2xl">${item.image_emoji || '🛒'}</span>`;
                };
                mediaBox.appendChild(img);
            } else {
                mediaBox.innerHTML = `<span class="text-2xl">${item.image_emoji || '🛒'}</span>`;
            }

            const metaCol = document.createElement('div');
            metaCol.className = 'min-w-0 flex-1';

            const badgesLine = document.createElement('div');
            badgesLine.className = 'flex items-center gap-1.5 flex-wrap mb-1';

            if (item.brand) {
                const brandPill = document.createElement('span');
                brandPill.className = 'px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200 truncate max-w-[140px]';
                brandPill.textContent = item.brand;
                badgesLine.appendChild(brandPill);
            }

            if (item.pack_size) {
                const packBadge = document.createElement('span');
                packBadge.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-600 truncate max-w-[100px]';
                packBadge.textContent = item.pack_size;
                badgesLine.appendChild(packBadge);
            }

            const ns = getNutriScoreBadge(item.nutriscore_grade);
            if (ns) {
                const nsPill = document.createElement('span');
                nsPill.className = `px-2 py-0.5 rounded-md text-[10px] font-black border ${ns.cls}`;
                nsPill.textContent = ns.shortText;
                nsPill.title = ns.text;
                badgesLine.appendChild(nsPill);
            }

            const titleEl = document.createElement('h3');
            titleEl.className = 'text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-sky-700 transition-colors leading-snug line-clamp-2';
            titleEl.textContent = item.product_name;

            metaCol.appendChild(badgesLine);
            metaCol.appendChild(titleEl);
            topRow.appendChild(mediaBox);
            topRow.appendChild(metaCol);
            topWrap.appendChild(topRow);

            const summaryTxt = getLocalizedSummary(item);
            if (summaryTxt) {
                const summaryEl = document.createElement('p');
                summaryEl.className = 'text-xs text-slate-500 leading-relaxed mb-3 line-clamp-2';
                summaryEl.textContent = summaryTxt;
                topWrap.appendChild(summaryEl);
            }

            // Macro quick chips
            const macroRow = document.createElement('div');
            macroRow.className = 'flex items-center gap-1.5 flex-wrap mb-3';

            if (item.calories !== null && item.calories !== undefined) {
                const calChip = document.createElement('span');
                calChip.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700';
                calChip.textContent = `${item.calories} kcal`;
                macroRow.appendChild(calChip);
            }
            if (item.protein !== null && item.protein !== undefined) {
                const protChip = document.createElement('span');
                protChip.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700';
                protChip.textContent = tr('saved.protein_chip', `Protein: ${item.protein}g`, { val: item.protein });
                macroRow.appendChild(protChip);
            }
            if (item.sugar !== null && item.sugar !== undefined) {
                const sugChip = document.createElement('span');
                sugChip.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700';
                sugChip.textContent = tr('saved.sugar_chip', `Sugar: ${item.sugar}g`, { val: item.sugar });
                macroRow.appendChild(sugChip);
            }
            if (macroRow.childElementCount > 0) {
                topWrap.appendChild(macroRow);
            }

            // Tags (up to 3)
            if (Array.isArray(item.tags) && item.tags.length > 0) {
                const tagRow = document.createElement('div');
                tagRow.className = 'flex items-center gap-1.5 flex-wrap';
                item.tags.slice(0, 3).forEach((tagKey) => {
                    const { label, cls } = getTagLabel(tagKey);
                    const chip = document.createElement('span');
                    chip.className = `px-2 py-0.5 rounded-full text-[11px] font-bold border ${cls}`;
                    chip.textContent = label;
                    tagRow.appendChild(chip);
                });
                topWrap.appendChild(tagRow);
            }

            // Card footer
            const cardFooter = document.createElement('div');
            cardFooter.className = 'pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-sky-600';
            const ctaSpan = document.createElement('span');
            ctaSpan.textContent = tr('explore.view_details_cta', 'View Details & Nutrition');
            const arrowSpan = document.createElement('span');
            arrowSpan.textContent = '→';
            cardFooter.appendChild(ctaSpan);
            cardFooter.appendChild(arrowSpan);

            card.appendChild(topWrap);
            card.appendChild(cardFooter);

            card.addEventListener('click', () => openDetailModal(item));
            resultsGrid.appendChild(card);
        });
    }

    async function fetchExploreResults({ page = 1, append = false } = {}) {
        const hasSearch = currentQuery.trim().length > 0 || activeCategory.trim().length > 0;
        if (!hasSearch) {
            loadedProducts = [];
            totalCount = 0;
            hasMore = false;
            lastLiveError = false;
            renderGrid();
            return;
        }

        if (currentAbort) {
            try { currentAbort.abort(); } catch (e) {}
        }
        currentAbort = new AbortController();

        if (!append) {
            syncControlsUI();
            initialState.classList.add('hidden');
            emptyState.classList.add('hidden');
            resultsGrid.classList.add('hidden');
            loadMoreWrap.classList.add('hidden');
            apiBanner.classList.add('hidden');
            skeletonGrid.classList.remove('hidden');
        } else if (loadMoreBtn) {
            loadMoreBtn.disabled = true;
            loadMoreBtn.textContent = tr('explore.loading_more', 'Loading more...');
        }

        const params = new URLSearchParams();
        if (currentQuery.trim()) params.set('q', currentQuery.trim());
        if (activeCategory.trim()) params.set('category', activeCategory.trim());
        params.set('page', String(page));

        try {
            const res = await fetch(`/products/api/explore/?${params.toString()}`, {
                signal: currentAbort.signal,
            });
            const data = await res.json();

            if (res.ok && data.success) {
                const incoming = Array.isArray(data.products) ? data.products : [];
                if (append) {
                    const seen = new Set(loadedProducts.map((p) => p.barcode));
                    incoming.forEach((p) => {
                        if (!seen.has(p.barcode)) {
                            seen.add(p.barcode);
                            loadedProducts.push(p);
                        }
                    });
                } else {
                    loadedProducts = incoming;
                }

                currentPage = data.page || page;
                totalCount = data.total_count || loadedProducts.length;
                hasMore = Boolean(data.has_more);
                lastSource = data.source || 'live';
                lastLiveError = Boolean(data.live_error);
            } else {
                throw new Error('Search API returned error');
            }
        } catch (err) {
            if (err && err.name === 'AbortError') return;
            console.warn('[Explore] Live API error, falling back to local catalog:', err);
            if (!append) {
                loadedProducts = filterLocalFallback(currentQuery, activeCategory);
                lastSource = 'catalog_fallback';
                lastLiveError = true;
                hasMore = false;
            }
        } finally {
            skeletonGrid.classList.add('hidden');
            if (loadMoreBtn) {
                loadMoreBtn.disabled = false;
                loadMoreBtn.textContent = tr('explore.load_more', 'Load More Products ↓');
            }
            populateBrandDropdown();
            renderGrid();
        }
    }

    function scheduleDebouncedSearch() {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            fetchExploreResults({ page: 1, append: false });
        }, 400);
    }

    function updateModalSaveButton(barcode) {
        if (!modalSaveBtn) return;
        const isSaved = savedSet.has(barcode);
        if (isSaved) {
            modalSaveBtn.textContent = tr('scanner.saved_product', '⭐ Saved');
            modalSaveBtn.classList.add('bg-amber-500', 'text-white', 'border-amber-600');
            modalSaveBtn.classList.remove('bg-amber-50', 'text-amber-700', 'border-amber-200');
        } else {
            modalSaveBtn.textContent = tr('scanner.save_product', '☆ Save Product');
            modalSaveBtn.classList.remove('bg-amber-500', 'text-white', 'border-amber-600');
            modalSaveBtn.classList.add('bg-amber-50', 'text-amber-700', 'border-amber-200');
        }
    }

    function openDetailModal(item) {
        activeProduct = item;
        if (!modal || !item) return;

        // Image with graceful fallback
        if (modalImg && modalEmoji) {
            const imgSrc = item.image_url || item.image_small || '';
            modalEmoji.textContent = item.image_emoji || '🛒';
            if (imgSrc) {
                modalImg.src = imgSrc;
                modalImg.alt = item.product_name;
                modalImg.classList.remove('hidden');
                modalEmoji.classList.add('hidden');
                modalImg.onerror = () => {
                    modalImg.classList.add('hidden');
                    modalEmoji.classList.remove('hidden');
                };
            } else {
                modalImg.classList.add('hidden');
                modalEmoji.classList.remove('hidden');
            }
        }

        modalBrand.textContent = item.brand || tr('common.not_available', 'Not available');
        if (item.pack_size) {
            modalPackSize.textContent = item.pack_size;
            modalPackSize.classList.remove('hidden');
        } else {
            modalPackSize.classList.add('hidden');
        }

        const ns = getNutriScoreBadge(item.nutriscore_grade);
        if (ns && modalNutriscore) {
            modalNutriscore.textContent = ns.text;
            modalNutriscore.className = `px-2.5 py-0.5 rounded-full text-xs font-black uppercase border ${ns.cls}`;
            modalNutriscore.classList.remove('hidden');
        } else if (modalNutriscore) {
            modalNutriscore.classList.add('hidden');
        }

        modalProductName.textContent = item.product_name;
        modalBarcode.textContent = item.barcode;

        const sumTxt = getLocalizedSummary(item);
        if (sumTxt) {
            modalSummary.textContent = sumTxt;
            modalSummary.classList.remove('hidden');
        } else {
            modalSummary.classList.add('hidden');
        }

        if (modalAllergensWrap && modalAllergens) {
            if (Array.isArray(item.allergens) && item.allergens.length > 0) {
                modalAllergens.textContent = item.allergens.join(', ');
                modalAllergensWrap.classList.remove('hidden');
            } else {
                modalAllergensWrap.classList.add('hidden');
            }
        }

        modalIngredients.textContent = item.ingredients || tr('scanner.ingredients_unavailable', 'Ingredient information is not available for this product.');

        modalTags.innerHTML = '';
        (item.tags || []).forEach((tagKey) => {
            const { label, cls } = getTagLabel(tagKey);
            const chip = document.createElement('span');
            chip.className = `px-2.5 py-1 rounded-full text-xs font-bold border ${cls}`;
            chip.textContent = label;
            modalTags.appendChild(chip);
        });

        const fmt = (v, unit) => (v !== null && v !== undefined ? `${v} ${unit}` : tr('common.na', 'N/A'));
        document.getElementById('modal-val-calories').textContent = fmt(item.calories, 'kcal');
        document.getElementById('modal-val-protein').textContent = fmt(item.protein, 'g');
        document.getElementById('modal-val-carbs').textContent = fmt(item.carbohydrates, 'g');
        document.getElementById('modal-val-fat').textContent = fmt(item.fat, 'g');
        document.getElementById('modal-val-sat-fat').textContent = fmt(item.saturated_fat, 'g');
        document.getElementById('modal-val-sugar').textContent = fmt(item.sugar, 'g');
        document.getElementById('modal-val-fiber').textContent = fmt(item.fiber, 'g');
        document.getElementById('modal-val-sodium').textContent = fmt(item.sodium, 'g');

        modalAnalyzeLink.href = `/products/search/?barcode=${encodeURIComponent(item.barcode)}&analyze=true`;
        modalCompareLink.href = `/products/compare/?barcode_a=${encodeURIComponent(item.barcode)}`;
        updateModalSaveButton(item.barcode);

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    function closeDetailModal() {
        if (!modal) return;
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        activeProduct = null;
    }

    function clearAllSearch() {
        if (debounceTimer) clearTimeout(debounceTimer);
        currentQuery = '';
        activeCategory = '';
        activeCategoryQuery = '';
        selectedBrand = '';
        selectedNutriScore = '';
        selectedQuickTag = '';
        loadedProducts = [];
        hasMore = false;
        lastLiveError = false;
        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
        if (brandFilterSelect) brandFilterSelect.value = '';
        if (nutriscoreFilterSelect) nutriscoreFilterSelect.value = '';
        renderGrid();
    }

    // Event Listeners
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            currentQuery = searchInput.value;
            selectedBrand = '';
            selectedNutriScore = '';
            selectedQuickTag = '';
            syncControlsUI();
            scheduleDebouncedSearch();
        });
    }

    if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (debounceTimer) clearTimeout(debounceTimer);
            currentQuery = searchInput ? searchInput.value : '';
            selectedBrand = '';
            selectedNutriScore = '';
            selectedQuickTag = '';
            fetchExploreResults({ page: 1, append: false });
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            currentQuery = '';
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus();
            }
            fetchExploreResults({ page: 1, append: false });
        });
    }

    if (resetViewBtn) resetViewBtn.addEventListener('click', clearAllSearch);
    if (emptyClearBtn) emptyClearBtn.addEventListener('click', clearAllSearch);
    if (retryBtn) {
        retryBtn.addEventListener('click', () => {
            fetchExploreResults({ page: 1, append: false });
        });
    }

    if (browseAllBtn) {
        browseAllBtn.addEventListener('click', () => {
            activeCategory = 'all';
            currentQuery = '';
            if (searchInput) searchInput.value = '';
            fetchExploreResults({ page: 1, append: false });
        });
    }

    if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', () => {
            if (!hasMore) return;
            fetchExploreResults({ page: currentPage + 1, append: true });
        });
    }

    document.querySelectorAll('.explore-quick-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            const q = chip.getAttribute('data-quick-query') || '';
            currentQuery = q;
            activeCategory = '';
            activeCategoryQuery = '';
            selectedBrand = '';
            selectedNutriScore = '';
            selectedQuickTag = '';
            if (searchInput) searchInput.value = q;
            fetchExploreResults({ page: 1, append: false });
        });
    });

    document.querySelectorAll('.explore-cat-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            const cat = btn.getAttribute('data-cat-filter') || '';
            const catQuery = btn.getAttribute('data-cat-query') || '';

            if (activeCategory === cat) {
                activeCategory = '';
                activeCategoryQuery = '';
            } else {
                activeCategory = cat;
                activeCategoryQuery = catQuery;
                if (cat === 'all') {
                    currentQuery = '';
                    if (searchInput) searchInput.value = '';
                } else if (catQuery) {
                    currentQuery = catQuery;
                    if (searchInput) searchInput.value = catQuery;
                }
            }
            selectedBrand = '';
            selectedNutriScore = '';
            selectedQuickTag = '';
            fetchExploreResults({ page: 1, append: false });
        });
    });

    if (brandFilterSelect) {
        brandFilterSelect.addEventListener('change', () => {
            selectedBrand = brandFilterSelect.value;
            renderGrid();
        });
    }

    if (nutriscoreFilterSelect) {
        nutriscoreFilterSelect.addEventListener('change', () => {
            selectedNutriScore = nutriscoreFilterSelect.value;
            renderGrid();
        });
    }

    document.querySelectorAll('.explore-tag-filter').forEach((btn) => {
        btn.addEventListener('click', () => {
            const tag = btn.getAttribute('data-quick-tag') || '';
            selectedQuickTag = selectedQuickTag === tag ? '' : tag;
            renderGrid();
        });
    });

    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeDetailModal);
    if (modalFooterCloseBtn) modalFooterCloseBtn.addEventListener('click', closeDetailModal);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeDetailModal();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
            closeDetailModal();
        }
    });

    if (modalTrackExpiryBtn) {
        modalTrackExpiryBtn.addEventListener('click', () => {
            if (!activeProduct || !window.ExpiryTracker) return;
            const target = activeProduct;
            closeDetailModal();
            window.ExpiryTracker.openModal({
                barcode: target.barcode,
                name: target.product_name,
                brand: target.brand,
            });
        });
    }

    if (modalSaveBtn) {
        modalSaveBtn.addEventListener('click', async () => {
            if (!activeProduct) return;
            const barcode = activeProduct.barcode;
            modalSaveBtn.disabled = true;
            try {
                const csrftoken = getCookie('csrftoken');
                const lang = getCurrentLang();
                const res = await fetch(`/products/saved/toggle/${encodeURIComponent(barcode)}/?lang=${encodeURIComponent(lang)}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRFToken': csrftoken || ''
                    }
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    const isSaved = Boolean(data.saved !== undefined ? data.saved : data.is_saved);
                    if (isSaved) {
                        savedSet.add(barcode);
                    } else {
                        savedSet.delete(barcode);
                    }
                    updateModalSaveButton(barcode);
                }
            } catch (err) {
                console.error('Failed to toggle favorite from Explore:', err);
            } finally {
                modalSaveBtn.disabled = false;
            }
        });
    }

    const startInitial = () => {
        if (currentQuery.trim() || activeCategory.trim()) {
            fetchExploreResults({ page: 1, append: false });
        } else {
            renderGrid();
        }
    };

    if (window.I18N && window.I18N.ready) {
        window.I18N.ready().then(startInitial);
        window.I18N.onChange(() => {
            populateBrandDropdown();
            renderGrid();
            if (activeProduct && modal && !modal.classList.contains('hidden')) {
                openDetailModal(activeProduct);
            }
        });
    } else {
        startInitial();
    }
});
