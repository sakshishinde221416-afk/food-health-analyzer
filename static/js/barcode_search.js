document.addEventListener('DOMContentLoaded', () => {
    const searchForm = document.getElementById('search-form');
    const barcodeInput = document.getElementById('barcode-input');
    const searchBtn = document.getElementById('search-btn');
    const loadingBox = document.getElementById('loading-box');
    const errorBox = document.getElementById('error-box');
    const favoriteBtn = document.getElementById('favorite-btn');
    const setExpiryBtn = document.getElementById('set-expiry-btn');
    const productExpiryStatus = document.getElementById('product-expiry-status');
    const errorExpiryAction = document.getElementById('error-expiry-action');
    const errorTrackExpiryBtn = document.getElementById('error-track-expiry-btn');
    const resetScanBtn = document.getElementById('reset-scan-btn');
    const resultCard = document.getElementById('result-card');

    // Camera Scanner DOM Elements
    const startScanBtn = document.getElementById('start-scan-btn');
    const stopScanBtn = document.getElementById('stop-scan-btn');
    const scannerContainer = document.getElementById('scanner-container');
    const cameraStatusMsg = document.getElementById('camera-status-msg');

    // DOM Elements for Product Details
    const productNameEl = document.getElementById('product-name');
    const productBrandEl = document.getElementById('product-brand');
    const productBarcodeEl = document.getElementById('product-barcode');
    const productSourceFooter = document.getElementById('product-source-footer');
    const ingredientsEl = document.getElementById('ingredients');

    // Nutrition DOM Elements
    const caloriesEl = document.getElementById('val-calories');
    const proteinEl = document.getElementById('val-protein');
    const carbsEl = document.getElementById('val-carbs');
    const fatEl = document.getElementById('val-fat');
    const satFatEl = document.getElementById('val-sat-fat');
    const sugarEl = document.getElementById('val-sugar');
    const fiberEl = document.getElementById('val-fiber');
    const sodiumEl = document.getElementById('val-sodium');

    // Analysis Action & Results DOM Elements
    const analyzeBtn = document.getElementById('analyze-btn');
    const analysisLoadingBox = document.getElementById('analysis-loading-box');
    const analysisErrorBox = document.getElementById('analysis-error-box');
    const analysisContainer = document.getElementById('analysis-container');
    const overallRatingBadge = document.getElementById('overall-rating-badge');
    const analysisSummary = document.getElementById('analysis-summary');
    const analysisDisclaimer = document.getElementById('analysis-disclaimer');

    let currentBarcode = '';
    let currentProduct = null;
    let currentSource = 'database';
    let currentIsSaved = false;
    let currentRating = null;
    let currentErrorKey = null;
    let currentCameraStatus = null;
    let pendingGs1Expiry = null;
    let html5QrCode = null;
    let nutritionChart = null;

    function tr(key, fallback, vars) {
        if (window.I18N && typeof window.I18N.t === 'function') {
            const res = window.I18N.t(key, vars);
            return res !== key ? res : fallback;
        }
        return fallback;
    }

    function trRating(rating) {
        if (window.I18N && typeof window.I18N.tRating === 'function') {
            return window.I18N.tRating(rating);
        }
        return rating;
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

    function updateFavoriteButtonUI(isSaved) {
        currentIsSaved = Boolean(isSaved);
        if (!favoriteBtn) return;
        if (currentIsSaved) {
            favoriteBtn.textContent = tr('scanner.saved_product', '⭐ Saved');
            favoriteBtn.classList.add('active');
        } else {
            favoriteBtn.textContent = tr('scanner.save_product', '☆ Save Product');
            favoriteBtn.classList.remove('active');
        }
    }

    function destroyNutritionChart() {
        if (nutritionChart) {
            try {
                nutritionChart.destroy();
            } catch (e) {
                console.warn('Error destroying chart:', e);
            }
            nutritionChart = null;
        }
        const chartSection = document.getElementById('nutrition-chart-section');
        if (chartSection) {
            chartSection.style.display = 'none';
        }
    }

    function parseNutrientValue(val) {
        if (val === null || val === undefined || val === '') return null;
        const num = parseFloat(val);
        return isNaN(num) ? null : num;
    }

    function renderNutritionChart(product) {
        destroyNutritionChart();

        const chartSection = document.getElementById('nutrition-chart-section');
        const canvas = document.getElementById('nutritionChartCanvas');

        if (!chartSection || !canvas) return;

        if (typeof Chart === 'undefined') {
            console.warn('Chart.js library is not loaded.');
            return;
        }

        const nutrientDefs = [
            { label: tr('nutrients.protein', 'Protein'), key: 'protein', color: '#38bdf8' },
            { label: tr('nutrients.carbohydrates', 'Carbohydrates'), key: 'carbohydrates', color: '#10b981' },
            { label: tr('nutrients.fat', 'Fat'), key: 'fat', color: '#f59e0b' },
            { label: tr('nutrients.saturated_fat', 'Saturated Fat'), key: 'saturated_fat', color: '#ef4444' },
            { label: tr('nutrients.sugar', 'Sugar'), key: 'sugar', color: '#a855f7' },
            { label: tr('nutrients.fiber', 'Fiber'), key: 'fiber', color: '#34d399' }
        ];

        const chartLabels = [];
        const chartData = [];
        const chartColors = [];

        nutrientDefs.forEach(def => {
            const val = parseNutrientValue(product[def.key]);
            if (val !== null) {
                chartLabels.push(def.label);
                chartData.push(val);
                chartColors.push(def.color);
            }
        });

        if (chartData.length === 0) {
            chartSection.style.display = 'none';
            return;
        }

        chartSection.style.display = 'block';

        const gramsLabel = tr('nutrients.grams_per_100g', 'Grams per 100g');
        const ctx = canvas.getContext('2d');
        nutritionChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: chartLabels,
                datasets: [{
                    label: gramsLabel,
                    data: chartData,
                    backgroundColor: chartColors,
                    borderRadius: 6,
                    borderWidth: 0,
                    maxBarThickness: 45
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return `${context.dataset.label || ''}: ${context.parsed.y}g`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: '#64748b',
                            font: {
                                family: 'Inter',
                                size: 11,
                                weight: '500'
                            }
                        },
                        grid: {
                            display: false
                        }
                    },
                    y: {
                        title: {
                            display: true,
                            text: gramsLabel,
                            color: '#64748b',
                            font: {
                                family: 'Inter',
                                size: 12,
                                weight: '600'
                            }
                        },
                        ticks: {
                            color: '#64748b',
                            font: {
                                family: 'Inter',
                                size: 11
                            }
                        },
                        grid: {
                            color: '#e2e8f0'
                        },
                        beginAtZero: true
                    }
                }
            }
        });
    }

    function formatVal(val, unit = '') {
        if (val === null || val === undefined || val === '') {
            return tr('common.na', 'N/A');
        }
        return `${val} ${unit}`.trim();
    }

    function renderProductDetails(product, source) {
        if (productNameEl) productNameEl.textContent = product.product_name || tr('common.unknown_product', 'Unknown Product');
        if (productBrandEl) {
            productBrandEl.textContent = product.brand
                ? tr('common.brand_prefix', `Brand: ${product.brand}`, { brand: product.brand })
                : `${tr('common.brand_label', 'Brand:')} ${tr('common.not_available', 'Not available')}`;
        }
        if (productBarcodeEl) productBarcodeEl.textContent = product.barcode || currentBarcode;

        if (ingredientsEl) {
            if (product.ingredients && product.ingredients.trim()) {
                ingredientsEl.textContent = product.ingredients;
            } else {
                ingredientsEl.textContent = tr('scanner.ingredients_unavailable', 'Ingredient information is not available for this product.');
            }
        }

        if (productSourceFooter) {
            if (source === 'open_food_facts') {
                productSourceFooter.textContent = tr('scanner.source_off', 'Product information source: Open Food Facts');
            } else {
                productSourceFooter.textContent = tr('scanner.source_db', 'Product information source: Saved Database');
            }
        }

        if (caloriesEl) caloriesEl.textContent = formatVal(product.calories, 'kcal');
        if (proteinEl) proteinEl.textContent = formatVal(product.protein, 'g');
        if (carbsEl) carbsEl.textContent = formatVal(product.carbohydrates, 'g');
        if (fatEl) fatEl.textContent = formatVal(product.fat, 'g');
        if (satFatEl) satFatEl.textContent = formatVal(product.saturated_fat, 'g');
        if (sugarEl) sugarEl.textContent = formatVal(product.sugar, 'g');
        if (fiberEl) fiberEl.textContent = formatVal(product.fiber, 'g');
        if (sodiumEl) sodiumEl.textContent = formatVal(product.sodium, 'g');
    }

    function showError(message, key = null) {
        currentErrorKey = key;
        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }
    }

    function renderProductExpiryStatus() {
        if (!productExpiryStatus || !window.ExpiryTracker || !currentBarcode) {
            if (productExpiryStatus) productExpiryStatus.classList.add('hidden');
            return;
        }
        const tracked = window.ExpiryTracker.getItemsByBarcode(currentBarcode);
        productExpiryStatus.classList.remove('hidden');

        if (tracked.length > 0) {
            const latest = tracked[0];
            const info = window.ExpiryTracker.formatBadgeAndCountdown(latest);
            productExpiryStatus.className = 'mb-6 p-4 rounded-2xl border bg-slate-50 border-slate-200/80 flex items-center justify-between flex-wrap gap-3';
            productExpiryStatus.innerHTML = '';

            const left = document.createElement('div');
            left.className = 'flex items-center gap-2.5 flex-wrap text-xs font-semibold text-slate-700';

            const badge = document.createElement('span');
            badge.className = `px-2.5 py-1 rounded-full font-extrabold border ${info.badgeCls}`;
            badge.textContent = info.badgeText;

            const desc = document.createElement('span');
            desc.textContent = `${tr('expiry.tracked_label', 'Tracked expiry:')} ${latest.expiryDate} (${info.detailText})`;

            left.appendChild(badge);
            left.appendChild(desc);

            const right = document.createElement('div');
            right.className = 'flex items-center gap-2 flex-wrap';

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer';
            editBtn.textContent = `✏️ ${tr('expiry.edit_btn', 'Edit Date')}`;
            editBtn.addEventListener('click', () => window.ExpiryTracker.openModal(latest));

            const watchLink = document.createElement('a');
            watchLink.href = '/products/expiry/';
            watchLink.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors';
            watchLink.textContent = tr('expiry.view_watchlist', 'Open Expiry Watchlist →');

            right.appendChild(editBtn);
            right.appendChild(watchLink);

            productExpiryStatus.appendChild(left);
            productExpiryStatus.appendChild(right);
        } else {
            productExpiryStatus.className = 'mb-6 p-4 rounded-2xl border bg-emerald-50/60 border-emerald-200/80 flex items-center justify-between flex-wrap gap-3';
            productExpiryStatus.innerHTML = '';

            const textSpan = document.createElement('span');
            textSpan.className = 'text-xs font-semibold text-emerald-900';
            textSpan.textContent = tr('expiry.not_tracked_prompt', 'Want an alert before this item expires? Add its expiry date to your watchlist.');

            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer whitespace-nowrap';
            addBtn.textContent = tr('expiry.set_expiry_btn', '📅 Set Expiry Date');
            addBtn.addEventListener('click', () => openExpiryForCurrentProduct());

            productExpiryStatus.appendChild(textSpan);
            productExpiryStatus.appendChild(addBtn);
        }
    }

    function openExpiryForCurrentProduct(overrideDate = null, fromGs1 = false) {
        if (!window.ExpiryTracker) return;
        const existing = window.ExpiryTracker.getItemsByBarcode(currentBarcode);
        if (existing.length > 0 && !overrideDate) {
            window.ExpiryTracker.openModal(existing[0]);
            return;
        }
        window.ExpiryTracker.openModal({
            barcode: currentBarcode,
            name: currentProduct ? currentProduct.product_name : '',
            brand: currentProduct ? currentProduct.brand : '',
            expiryDate: overrideDate || undefined,
            fromGs1,
        });
    }

    function showCameraStatus(message, type = 'info', key = null, vars = null) {
        currentCameraStatus = key ? { key, type, vars } : null;
        if (cameraStatusMsg) {
            cameraStatusMsg.textContent = message;
            cameraStatusMsg.className = `camera-status-msg ${type}`;
            cameraStatusMsg.style.display = 'block';
        }
    }

    function hideCameraStatus() {
        currentCameraStatus = null;
        if (cameraStatusMsg) {
            cameraStatusMsg.style.display = 'none';
            cameraStatusMsg.textContent = '';
        }
    }

    function resetAnalysisUI() {
        currentRating = null;
        const allergyAlertCard = document.getElementById('allergy-alert-card');
        if (allergyAlertCard) allergyAlertCard.style.display = 'none';

        const container = analysisContainer || document.getElementById('analysis-container');
        if (container) container.style.display = 'none';

        const errBox = analysisErrorBox || document.getElementById('analysis-error-box');
        if (errBox) {
            errBox.style.display = 'none';
            errBox.textContent = '';
        }

        const loadBox = analysisLoadingBox || document.getElementById('analysis-loading-box');
        if (loadBox) loadBox.style.display = 'none';

        const btn = analyzeBtn || document.getElementById('analyze-btn');
        if (btn) {
            btn.disabled = false;
            btn.style.display = 'inline-block';
            btn.textContent = tr('scanner.analyze_btn', '✨ Analyze Health Impact with AI');
        }
    }

    function clearUI() {
        currentProduct = null;
        currentErrorKey = null;
        const errBox = errorBox || document.getElementById('error-box');
        if (errBox) {
            errBox.style.display = 'none';
            errBox.textContent = '';
        }
        if (errorExpiryAction) {
            errorExpiryAction.classList.add('hidden');
        }
        if (productExpiryStatus) {
            productExpiryStatus.classList.add('hidden');
            productExpiryStatus.innerHTML = '';
        }

        const card = resultCard || document.getElementById('result-card');
        if (card) {
            card.style.display = 'none';
        }

        destroyNutritionChart();
        resetAnalysisUI();
    }

    function renderListSection(sectionId, listId, itemsArray) {
        const sectionEl = document.getElementById(sectionId);
        const listEl = document.getElementById(listId);

        if (!sectionEl || !listEl) return;

        if (Array.isArray(itemsArray) && itemsArray.length > 0) {
            listEl.innerHTML = '';
            itemsArray.forEach(item => {
                if (item && item.trim()) {
                    const li = document.createElement('li');
                    li.textContent = item;
                    listEl.appendChild(li);
                }
            });
            sectionEl.style.display = 'block';
        } else {
            sectionEl.style.display = 'none';
        }
    }

    // --- CAMERA SCANNER LOGIC ---

    async function stopCameraScanner() {
        if (html5QrCode) {
            try {
                if (html5QrCode.isScanning) {
                    await html5QrCode.stop();
                }
            } catch (e) {}
            html5QrCode = null;
        }
        if (scannerContainer) scannerContainer.style.display = 'none';
    }

    async function startCameraScanner() {
        await stopCameraScanner();
        hideCameraStatus();
        clearUI();

        if (scannerContainer) scannerContainer.style.display = 'block';

        if (typeof Html5Qrcode === 'undefined') {
            showCameraStatus(
                tr('scanner.err_lib_failed', 'Scanner library failed to load. Please enter barcode manually.'),
                'error',
                'scanner.err_lib_failed'
            );
            if (scannerContainer) scannerContainer.style.display = 'none';
            return;
        }

        try {
            html5QrCode = new Html5Qrcode("reader");

            const config = {
                fps: 10,
                qrbox: { width: 260, height: 160 },
                formatsToSupport: [
                    Html5QrcodeSupportedFormats.EAN_13,
                    Html5QrcodeSupportedFormats.EAN_8,
                    Html5QrcodeSupportedFormats.UPC_A,
                    Html5QrcodeSupportedFormats.UPC_E,
                    Html5QrcodeSupportedFormats.CODE_128,
                ]
            };

            await html5QrCode.start(
                { facingMode: "environment" },
                config,
                onBarcodeDetected,
                onScanFailure
            );
        } catch (err) {
            if (scannerContainer) scannerContainer.style.display = 'none';
            const errStr = (err && err.toString()) ? err.toString().toLowerCase() : '';
            const errName = (err && err.name) ? err.name : '';

            if (errName === 'NotAllowedError' || errStr.includes('permission') || errStr.includes('denied')) {
                showCameraStatus(
                    tr('scanner.err_cam_denied', 'Camera permission was denied. You can still enter the barcode manually.'),
                    'error',
                    'scanner.err_cam_denied'
                );
            } else if (errName === 'NotFoundError' || errStr.includes('not found') || errStr.includes('no camera')) {
                showCameraStatus(
                    tr('scanner.err_cam_not_found', 'No camera was found on this device. Please enter the barcode manually.'),
                    'error',
                    'scanner.err_cam_not_found'
                );
            } else {
                showCameraStatus(
                    tr('scanner.err_cam_access', 'Unable to access camera. Please enter the barcode manually.'),
                    'error',
                    'scanner.err_cam_access'
                );
            }
        }
    }

    async function onBarcodeDetected(decodedText) {
        await stopCameraScanner();
        const barcode = decodedText.trim();
        if (barcodeInput) barcodeInput.value = barcode;
        showCameraStatus(
            tr('scanner.cam_detected', `Barcode detected: ${barcode}`, { barcode }),
            'success',
            'scanner.cam_detected',
            { barcode }
        );

        performProductSearch(barcode);
    }

    function onScanFailure(error) {}

    // --- PRODUCT SEARCH LOGIC ---

    async function performProductSearch(rawInput) {
        clearUI();

        const raw = String(rawInput || '').trim();
        if (!raw) {
            showError(tr('scanner.err_empty_barcode', 'Please enter a barcode number.'), 'scanner.err_empty_barcode');
            return;
        }

        let barcode = raw;
        pendingGs1Expiry = null;
        if (window.ExpiryTracker && typeof window.ExpiryTracker.parseGs1Barcode === 'function') {
            const parsed = window.ExpiryTracker.parseGs1Barcode(raw);
            if (parsed && parsed.lookupBarcode) {
                barcode = parsed.lookupBarcode;
            }
            if (parsed && parsed.expiryDate) {
                pendingGs1Expiry = parsed.expiryDate;
            }
        }

        if (!/^\d+$/.test(barcode)) {
            showError(tr('scanner.err_digits_only', 'Barcode must contain digits only.'), 'scanner.err_digits_only');
            return;
        }

        currentBarcode = barcode;
        if (barcodeInput && barcodeInput.value.trim() !== barcode) {
            barcodeInput.value = barcode;
        }
        if (loadingBox) loadingBox.style.display = 'flex';
        if (searchBtn) searchBtn.disabled = true;

        try {
            const lang = window.I18N ? window.I18N.getLang() : 'en';
            const targetUrl = `/products/lookup/${encodeURIComponent(barcode)}/?lang=${encodeURIComponent(lang)}`;
            const response = await fetch(targetUrl);
            const data = await response.json();

            if (response.ok && data.success) {
                const product = data.product;
                currentProduct = product;
                currentSource = data.source || 'database';

                renderProductDetails(product, currentSource);

                if (resultCard) resultCard.style.display = 'block';
                const savedFlag = Boolean((product && product.is_saved) || data.is_saved);
                updateFavoriteButtonUI(savedFlag);
                renderProductExpiryStatus();
                try {
                    renderNutritionChart(product);
                } catch (chartErr) {
                    console.warn('Error rendering nutrition chart:', chartErr);
                }

                if (pendingGs1Expiry) {
                    const detectedDate = pendingGs1Expiry;
                    pendingGs1Expiry = null;
                    openExpiryForCurrentProduct(detectedDate, true);
                }

            } else if (response.status === 404 || !data.success) {
                showError(tr('scanner.err_not_found', 'Product not found. Please check the barcode and try again.'), 'scanner.err_not_found');
                if (errorExpiryAction) errorExpiryAction.classList.remove('hidden');
                if (pendingGs1Expiry) {
                    const detectedDate = pendingGs1Expiry;
                    pendingGs1Expiry = null;
                    openExpiryForCurrentProduct(detectedDate, true);
                }
            } else {
                showError(tr('scanner.err_fetch_failed', 'Something went wrong while fetching the product. Please try again.'), 'scanner.err_fetch_failed');
                if (errorExpiryAction) errorExpiryAction.classList.remove('hidden');
            }

        } catch (error) {
            console.error("Product lookup fetch error:", error);
            showError(tr('scanner.err_fetch_failed', 'Something went wrong while fetching the product. Please try again.'), 'scanner.err_fetch_failed');
        } finally {
            if (loadingBox) loadingBox.style.display = 'none';
            if (searchBtn) searchBtn.disabled = false;
        }
    }

    // --- EVENT LISTENERS ---

    if (favoriteBtn) {
        favoriteBtn.addEventListener('click', async () => {
            if (!currentBarcode) return;
            favoriteBtn.disabled = true;
            try {
                const csrftoken = getCookie('csrftoken');
                const lang = window.I18N ? window.I18N.getLang() : 'en';
                const response = await fetch(`/products/saved/toggle/${encodeURIComponent(currentBarcode)}/?lang=${encodeURIComponent(lang)}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRFToken': csrftoken || ''
                    }
                });
                const data = await response.json();
                if (response.ok && data.success) {
                    const nextSaved = data.saved !== undefined ? data.saved : data.is_saved;
                    updateFavoriteButtonUI(nextSaved);
                }
            } catch (err) {
                console.error('Error toggling favorite:', err);
            } finally {
                favoriteBtn.disabled = false;
            }
        });
    }

    if (setExpiryBtn) {
        setExpiryBtn.addEventListener('click', () => {
            openExpiryForCurrentProduct();
        });
    }

    if (errorTrackExpiryBtn) {
        errorTrackExpiryBtn.addEventListener('click', () => {
            openExpiryForCurrentProduct();
        });
    }

    if (window.ExpiryTracker && typeof window.ExpiryTracker.onUpdate === 'function') {
        window.ExpiryTracker.onUpdate(() => {
            if (currentProduct || currentBarcode) {
                renderProductExpiryStatus();
            }
        });
    }

    if (startScanBtn) {
        startScanBtn.addEventListener('click', () => {
            startCameraScanner();
        });
    }

    if (stopScanBtn) {
        stopScanBtn.addEventListener('click', () => {
            stopCameraScanner();
            hideCameraStatus();
        });
    }

    if (resetScanBtn) {
        resetScanBtn.addEventListener('click', () => {
            stopCameraScanner();
            hideCameraStatus();
            if (barcodeInput) barcodeInput.value = '';
            currentBarcode = '';
            clearUI();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (barcodeInput) barcodeInput.focus();
        });
    }

    if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            stopCameraScanner();
            hideCameraStatus();
            if (barcodeInput) {
                const barcode = barcodeInput.value.trim();
                performProductSearch(barcode);
            }
        });
    }

    // --- AI HEALTH IMPACT ANALYSIS BUTTON LOGIC ---

    if (analyzeBtn) {
        analyzeBtn.addEventListener('click', async () => {
            if (!currentBarcode && barcodeInput) {
                const inputVal = barcodeInput.value.trim();
                if (inputVal && /^\d+$/.test(inputVal)) {
                    currentBarcode = inputVal;
                }
            }

            if (!currentBarcode) {
                if (analysisErrorBox) {
                    analysisErrorBox.textContent = tr('scanner.err_valid_first', 'Please enter or search a valid barcode first.');
                    analysisErrorBox.style.display = 'block';
                }
                return;
            }

            const lang = window.I18N ? window.I18N.getLang() : 'en';
            analyzeBtn.disabled = true;
            analyzeBtn.textContent = tr('scanner.analyzing_btn', 'Analyzing...');
            if (analysisErrorBox) {
                analysisErrorBox.style.display = 'none';
                analysisErrorBox.textContent = '';
            }
            if (analysisContainer) analysisContainer.style.display = 'none';
            if (analysisLoadingBox) analysisLoadingBox.style.display = 'flex';

            try {
                const targetUrl = `/health-analysis/product/${encodeURIComponent(currentBarcode)}/?lang=${encodeURIComponent(lang)}`;
                const response = await fetch(targetUrl);
                const data = await response.json();

                if (response.ok && data.success && data.analysis) {
                    const analysis = data.analysis;

                    // 1. Overall Rating Badge
                    const rating = analysis.overall_rating || 'Moderate';
                    currentRating = rating;
                    if (overallRatingBadge) {
                        overallRatingBadge.textContent = trRating(rating);

                        if (rating === 'Good Choice') {
                            overallRatingBadge.className = 'rating-badge rating-good';
                        } else if (rating === 'Limit Intake') {
                            overallRatingBadge.className = 'rating-badge rating-limit';
                        } else {
                            overallRatingBadge.className = 'rating-badge rating-moderate';
                        }
                    }

                    // 2. Summary
                    if (analysisSummary) {
                        analysisSummary.textContent = analysis.summary || tr('scanner.default_summary', 'Nutritional evaluation completed.');
                    }

                    // 3. Personalized Guidance Note
                    const sectionPersonalized = document.getElementById('section-personalized');
                    const personalizedNoteEl = document.getElementById('analysis-personalized-note');

                    if (sectionPersonalized && personalizedNoteEl) {
                        if (analysis.personalized_note && analysis.personalized_note.trim()) {
                            personalizedNoteEl.textContent = analysis.personalized_note;
                            sectionPersonalized.style.display = 'block';
                        } else {
                            sectionPersonalized.style.display = 'none';
                        }
                    }

                    // 4. Positive Points
                    renderListSection('section-positives', 'list-positives', analysis.positive_points);

                    // 5. Nutritional Concerns
                    renderListSection('section-concerns', 'list-concerns', analysis.concerns);

                    // 6. Body Impacts
                    renderListSection('section-impacts', 'list-impacts', analysis.body_impacts);

                    // 7. Health Condition Guidance
                    renderListSection('section-condition-notes', 'list-condition-notes', analysis.condition_specific_notes);

                    // 8. Possible Long-Term Health Risks
                    renderListSection('section-risks', 'list-risks', analysis.possible_long_term_risks);

                    // 9. Who Should Be Careful
                    renderListSection('section-caution', 'list-caution', analysis.who_should_be_careful);

                    // 10. Consumption Advice
                    renderListSection('section-advice', 'list-advice', analysis.consumption_advice);

                    // 11. Allergy Alert Card
                    const allergyAlertCard = document.getElementById('allergy-alert-card');
                    const allergyWarningText = document.getElementById('allergy-warning-text');

                    if (allergyAlertCard && allergyWarningText) {
                        if (analysis.allergy_alert && analysis.allergy_warning && analysis.allergy_warning.trim()) {
                            allergyWarningText.textContent = analysis.allergy_warning;
                            allergyAlertCard.style.display = 'block';
                        } else {
                            allergyAlertCard.style.display = 'none';
                        }
                    }

                    // 12. Medical Disclaimer
                    if (analysisDisclaimer) {
                        analysisDisclaimer.textContent = analysis.disclaimer || tr(
                            'scanner.default_disclaimer',
                            'This is general educational nutrition information and does not constitute medical advice. Always verify allergen information on the product packaging before consumption.'
                        );
                    }

                    if (analysisContainer) analysisContainer.style.display = 'block';

                } else {
                    if (analysisErrorBox) {
                        analysisErrorBox.textContent = data.error || data.message || tr('scanner.err_ai_unavailable', 'AI analysis is temporarily unavailable. Please try again.');
                        analysisErrorBox.style.display = 'block';
                    }
                }

            } catch (error) {
                console.error("Fetch error:", error);
                if (analysisErrorBox) {
                    analysisErrorBox.textContent = tr('scanner.err_ai_failed', 'Unable to analyze this product right now. Please try again.');
                    analysisErrorBox.style.display = 'block';
                }
            } finally {
                if (analysisLoadingBox) analysisLoadingBox.style.display = 'none';
                analyzeBtn.disabled = false;
                analyzeBtn.textContent = tr('scanner.analyze_btn', '✨ Analyze Health Impact with AI');
            }
        });
    }

    // Re-translate dynamic JS UI when language switches
    if (window.I18N && window.I18N.onChange) {
        window.I18N.onChange(() => {
            if (currentProduct) {
                renderProductDetails(currentProduct, currentSource);
                updateFavoriteButtonUI(currentIsSaved);
                renderProductExpiryStatus();
                try {
                    renderNutritionChart(currentProduct);
                } catch (e) {}
            }
            if (currentRating && overallRatingBadge) {
                overallRatingBadge.textContent = trRating(currentRating);
            }
            if (currentErrorKey && errorBox && errorBox.style.display !== 'none') {
                errorBox.textContent = tr(currentErrorKey, errorBox.textContent);
            }
            if (currentCameraStatus && cameraStatusMsg && cameraStatusMsg.style.display !== 'none') {
                cameraStatusMsg.textContent = tr(currentCameraStatus.key, cameraStatusMsg.textContent, currentCameraStatus.vars);
            }
            if (analyzeBtn && !analyzeBtn.disabled) {
                analyzeBtn.textContent = tr('scanner.analyze_btn', '✨ Analyze Health Impact with AI');
            }
        });
    }

    // Check if barcode parameter exists in URL (e.g. from Scan History "View Product" or "Analyze Again")
    const urlParams = new URLSearchParams(window.location.search);
    const barcodeFromUrl = urlParams.get('barcode');
    const autoAnalyze = urlParams.get('analyze') === 'true' || urlParams.get('auto_analyze') === 'true';

    if (barcodeFromUrl && barcodeFromUrl.trim()) {
        const cleanBarcode = barcodeFromUrl.trim();
        if (barcodeInput) barcodeInput.value = cleanBarcode;
        const startSearch = () => performProductSearch(cleanBarcode).then(() => {
            if (autoAnalyze) {
                setTimeout(() => {
                    const btn = document.getElementById('analyze-btn');
                    if (btn && !btn.disabled) {
                        btn.click();
                        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 300);
            }
        });
        if (window.I18N && window.I18N.ready) {
            window.I18N.ready().then(startSearch);
        } else {
            startSearch();
        }
    }
});
