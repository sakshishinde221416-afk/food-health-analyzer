import json
from functools import lru_cache
from pathlib import Path

from django.conf import settings

SUPPORTED_LANGUAGES = ("en", "hi", "mr")
DEFAULT_LANGUAGE = "en"
LANG_COOKIE_NAME = "checkbite_lang"


@lru_cache(maxsize=4)
def _load_dictionary(lang: str) -> dict:
    """Load and cache the translation dictionary JSON from static/i18n/<lang>.json."""
    if lang not in SUPPORTED_LANGUAGES:
        lang = DEFAULT_LANGUAGE
    path = Path(settings.BASE_DIR) / "static" / "i18n" / f"{lang}.json"
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        if lang != DEFAULT_LANGUAGE:
            return _load_dictionary(DEFAULT_LANGUAGE)
        return {}


def _resolve_key(dictionary: dict, key: str):
    node = dictionary
    for part in key.split("."):
        if isinstance(node, dict) and part in node:
            node = node[part]
        else:
            return None
    return node if isinstance(node, str) else None


def normalize_lang(lang: str | None) -> str:
    if not lang:
        return DEFAULT_LANGUAGE
    code = str(lang).strip().lower()[:2]
    return code if code in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE


def get_request_lang(request) -> str:
    """Read active language from query param (?lang=) or cookie (checkbite_lang)."""
    if request is None:
        return DEFAULT_LANGUAGE
    param_lang = request.GET.get("lang") or request.POST.get("lang")
    if param_lang and param_lang.strip().lower()[:2] in SUPPORTED_LANGUAGES:
        return normalize_lang(param_lang)
    cookie_lang = request.COOKIES.get(LANG_COOKIE_NAME)
    return normalize_lang(cookie_lang)


def t(key: str, lang: str = DEFAULT_LANGUAGE, **kwargs) -> str:
    """Translate a dot-separated key into the requested language with optional formatting."""
    lang = normalize_lang(lang)
    text = _resolve_key(_load_dictionary(lang), key)
    if text is None and lang != DEFAULT_LANGUAGE:
        text = _resolve_key(_load_dictionary(DEFAULT_LANGUAGE), key)
    if text is None:
        return key
    if kwargs:
        try:
            return text.format(**kwargs)
        except Exception:
            return text
    return text
