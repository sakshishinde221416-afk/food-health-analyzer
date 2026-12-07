(function () {
    const SUPPORTED = ['en', 'hi', 'mr'];
    const DEFAULT_LANG = 'en';
    const STORAGE_KEY = 'checkbite_lang';
    const COOKIE_NAME = 'checkbite_lang';
    const CACHE_PREFIX = 'checkbite_i18n_v1_';

    let currentLang = DEFAULT_LANG;
    let dictionaries = {};
    let listeners = [];
    let domReady = false;

    function normalizeLang(lang) {
        if (!lang) return DEFAULT_LANG;
        const code = String(lang).trim().toLowerCase().slice(0, 2);
        return SUPPORTED.includes(code) ? code : DEFAULT_LANG;
    }

    function readCookie(name) {
        if (!document.cookie) return null;
        const parts = document.cookie.split(';');
        for (let i = 0; i < parts.length; i++) {
            const c = parts[i].trim();
            if (c.startsWith(name + '=')) {
                return decodeURIComponent(c.slice(name.length + 1));
            }
        }
        return null;
    }

    function persistLang(lang) {
        try {
            localStorage.setItem(STORAGE_KEY, lang);
        } catch (e) {}
        document.cookie = `${COOKIE_NAME}=${encodeURIComponent(lang)};path=/;max-age=31536000;SameSite=Lax`;
    }

    function loadCachedDict(lang) {
        try {
            const raw = localStorage.getItem(CACHE_PREFIX + lang);
            if (raw) {
                return JSON.parse(raw);
            }
        } catch (e) {}
        return null;
    }

    function saveCachedDict(lang, data) {
        try {
            localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(data));
        } catch (e) {}
    }

    async function fetchDictionary(lang) {
        lang = normalizeLang(lang);
        if (dictionaries[lang]) return dictionaries[lang];

        const cached = loadCachedDict(lang);
        if (cached) {
            dictionaries[lang] = cached;
        }

        try {
            const res = await fetch(`/static/i18n/${lang}.json?v=1`, { cache: 'no-cache' });
            if (res.ok) {
                const json = await res.json();
                dictionaries[lang] = json;
                saveCachedDict(lang, json);
                return json;
            }
        } catch (err) {
            console.warn('[i18n] Failed to fetch dictionary for', lang, err);
        }

        return dictionaries[lang] || {};
    }

    function resolveKey(dict, key) {
        if (!dict || !key) return null;
        const parts = key.split('.');
        let cur = dict;
        for (let i = 0; i < parts.length; i++) {
            if (cur && typeof cur === 'object' && parts[i] in cur) {
                cur = cur[parts[i]];
            } else {
                return null;
            }
        }
        return typeof cur === 'string' ? cur : null;
    }

    function interpolate(template, vars) {
        if (!vars || typeof vars !== 'object') return template;
        return template.replace(/\{(\w+)\}/g, function (match, name) {
            return vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match;
        });
    }

    function t(key, vars) {
        let str = resolveKey(dictionaries[currentLang], key);
        if (str === null && currentLang !== DEFAULT_LANG) {
            str = resolveKey(dictionaries[DEFAULT_LANG], key);
        }
        if (str === null) {
            return key;
        }
        return interpolate(str, vars);
    }

    function tRating(rating) {
        if (!rating) return t('common.not_analyzed');
        const normalized = String(rating).trim();
        if (normalized === 'Good Choice') return t('ratings.good_choice');
        if (normalized === 'Moderate') return t('ratings.moderate');
        if (normalized === 'Limit Intake') return t('ratings.limit_intake');
        if (normalized === 'Not Available') return t('ratings.not_available');
        if (normalized.toLowerCase() === 'not analyzed') return t('common.not_analyzed');
        return normalized;
    }

    function tDiet(pref) {
        if (!pref) return t('common.not_specified');
        const map = {
            'Vegetarian': 'profile.diet_veg',
            'Vegan': 'profile.diet_vegan',
            'Eggetarian': 'profile.diet_egg',
            'Non-Vegetarian': 'profile.diet_nonveg',
            'Keto': 'profile.diet_keto',
            'Gluten-Free': 'profile.diet_gluten_free',
            'Dairy-Free': 'profile.diet_dairy_free',
            'Halal': 'profile.diet_halal',
            'Other': 'profile.diet_other'
        };
        return map[pref] ? t(map[pref]) : pref;
    }

    function parseVars(el) {
        const raw = el.getAttribute('data-i18n-vars');
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch (e) {
            return null;
        }
    }

    function updateSwitcherUI() {
        const buttons = document.querySelectorAll('[data-lang-btn]');
        buttons.forEach((btn) => {
            const btnLang = btn.getAttribute('data-lang-btn');
            const isActive = btnLang === currentLang;
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            if (isActive) {
                btn.classList.add('lang-btn-active', 'bg-white', 'text-sky-700', 'shadow-sm');
                btn.classList.remove('text-slate-600', 'hover:text-slate-900');
            } else {
                btn.classList.remove('lang-btn-active', 'bg-white', 'text-sky-700', 'shadow-sm');
                btn.classList.add('text-slate-600', 'hover:text-slate-900');
            }
        });

        const selects = document.querySelectorAll('[data-lang-select]');
        selects.forEach((sel) => {
            if (sel.value !== currentLang) {
                sel.value = currentLang;
            }
        });
    }

    function applyTranslations(root) {
        const scope = root || document;
        document.documentElement.lang = currentLang;

        if (!dictionaries[currentLang] && currentLang !== DEFAULT_LANG) {
            return;
        }

        // Update page title if configured on body
        if (document.body) {
            const titleKey = document.body.getAttribute('data-i18n-page-title');
            if (titleKey) {
                const translatedTitle = t(titleKey);
                if (translatedTitle !== titleKey) {
                    document.title = translatedTitle;
                }
            }
        }

        // Standard text translations
        scope.querySelectorAll('[data-i18n]').forEach((el) => {
            let key = el.getAttribute('data-i18n');
            const vars = parseVars(el);

            // Optional singular/plural support via count
            const oneKey = el.getAttribute('data-i18n-one');
            const manyKey = el.getAttribute('data-i18n-many');
            if (oneKey && manyKey && vars && vars.count !== undefined) {
                key = Number(vars.count) === 1 ? oneKey : manyKey;
            }

            if (!key) return;
            const translated = t(key, vars);
            if (translated !== key) {
                el.textContent = translated;
            }
        });

        // Rating badge translation helper
        scope.querySelectorAll('[data-i18n-rating]').forEach((el) => {
            const rawRating = el.getAttribute('data-i18n-rating');
            el.textContent = tRating(rawRating);
        });

        // Diet preference translation helper
        scope.querySelectorAll('[data-i18n-diet]').forEach((el) => {
            const rawDiet = el.getAttribute('data-i18n-diet');
            el.textContent = tDiet(rawDiet);
        });

        // Placeholders
        scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
            const key = el.getAttribute('data-i18n-placeholder');
            const translated = t(key);
            if (translated !== key) {
                el.setAttribute('placeholder', translated);
            }
        });

        // Titles / tooltips
        scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
            const key = el.getAttribute('data-i18n-title');
            const translated = t(key);
            if (translated !== key) {
                el.setAttribute('title', translated);
            }
        });

        // Aria-labels
        scope.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
            const key = el.getAttribute('data-i18n-aria-label');
            const translated = t(key);
            if (translated !== key) {
                el.setAttribute('aria-label', translated);
            }
        });

        // Confirm message attribute on forms
        scope.querySelectorAll('[data-i18n-confirm]').forEach((el) => {
            const key = el.getAttribute('data-i18n-confirm');
            const translated = t(key);
            if (translated !== key) {
                el.setAttribute('data-confirm-text', translated);
            }
        });

        updateSwitcherUI();
    }

    async function setLang(lang) {
        const nextLang = normalizeLang(lang);
        currentLang = nextLang;
        persistLang(nextLang);
        document.documentElement.lang = nextLang;

        await Promise.all([
            fetchDictionary(DEFAULT_LANG),
            nextLang !== DEFAULT_LANG ? fetchDictionary(nextLang) : Promise.resolve()
        ]);

        if (domReady) {
            applyTranslations(document);
        }

        listeners.forEach((cb) => {
            try { cb(currentLang); } catch (e) {}
        });
        window.dispatchEvent(new CustomEvent('checkbite:languageChanged', { detail: { lang: currentLang } }));
    }

    function onChange(cb) {
        if (typeof cb === 'function') {
            listeners.push(cb);
        }
    }

    // Initialize immediately from localStorage / cookie
    let initial = DEFAULT_LANG;
    try {
        initial = localStorage.getItem(STORAGE_KEY) || readCookie(COOKIE_NAME) || DEFAULT_LANG;
    } catch (e) {
        initial = readCookie(COOKIE_NAME) || DEFAULT_LANG;
    }
    currentLang = normalizeLang(initial);
    persistLang(currentLang);
    document.documentElement.lang = currentLang;

    // Synchronously hydrate from localStorage dictionary cache if available
    const cachedEn = loadCachedDict(DEFAULT_LANG);
    if (cachedEn) dictionaries[DEFAULT_LANG] = cachedEn;
    if (currentLang !== DEFAULT_LANG) {
        const cachedCur = loadCachedDict(currentLang);
        if (cachedCur) dictionaries[currentLang] = cachedCur;
    }

    const readyPromise = Promise.all([
        fetchDictionary(DEFAULT_LANG),
        currentLang !== DEFAULT_LANG ? fetchDictionary(currentLang) : Promise.resolve()
    ]);

    document.addEventListener('DOMContentLoaded', async () => {
        domReady = true;

        // Wire click handlers for language switcher buttons
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-lang-btn]');
            if (btn) {
                e.preventDefault();
                setLang(btn.getAttribute('data-lang-btn'));
            }
        });

        // Wire change handlers for any <select data-lang-select>
        document.addEventListener('change', (e) => {
            if (e.target && e.target.matches('[data-lang-select]')) {
                setLang(e.target.value);
            }
        });

        // Wire localized confirm dialogs on forms
        document.addEventListener('submit', (e) => {
            const form = e.target;
            if (form && form.hasAttribute('data-i18n-confirm')) {
                const msg = form.getAttribute('data-confirm-text') || t(form.getAttribute('data-i18n-confirm'));
                if (!window.confirm(msg)) {
                    e.preventDefault();
                }
            }
        });

        // Apply cached dictionary immediately if present, then refresh after fetch completes
        applyTranslations(document);
        await readyPromise;
        applyTranslations(document);
        window.dispatchEvent(new CustomEvent('checkbite:i18nReady', { detail: { lang: currentLang } }));
    });

    window.I18N = {
        getLang: () => currentLang,
        setLang,
        t,
        tRating,
        tDiet,
        applyTranslations,
        onChange,
        ready: () => readyPromise
    };
})();
