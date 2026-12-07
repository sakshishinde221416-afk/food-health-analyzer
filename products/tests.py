import json
import re
from pathlib import Path
from unittest.mock import Mock, patch
from django.conf import settings
from django.contrib.auth.models import User
from django.test import Client, TestCase
from django.urls import reverse

from food_health_app.i18n import get_request_lang, t
from products.models import Product, ScanHistory


def _flatten_dict(d, prefix=""):
    out = {}
    for k, v in d.items():
        full_key = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            out.update(_flatten_dict(v, full_key))
        else:
            out[full_key] = v
    return out


class LocalizationTests(TestCase):
    def setUp(self):
        self.base = Path(settings.BASE_DIR)
        self.client = Client()
        self.user = User.objects.create_user(
            username="i18ntester",
            email="tester@example.com",
            password="StrongPass123!",
        )
        self.product = Product.objects.create(
            barcode="3017620422003",
            product_name="Test Spread",
            brand="TestBrand",
            ingredients="Sugar, palm oil, hazelnuts",
            calories=539.0,
            protein=6.3,
            carbohydrates=57.5,
            fat=30.9,
            saturated_fat=10.6,
            sugar=56.3,
            fiber=3.4,
            sodium=0.107,
        )

    def test_translation_json_files_have_identical_keys_and_nonempty_values(self):
        dicts = {}
        for code in ("en", "hi", "mr"):
            path = self.base / "static" / "i18n" / f"{code}.json"
            self.assertTrue(path.exists(), f"Missing {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            dicts[code] = _flatten_dict(data)

        en_keys = set(dicts["en"].keys())
        self.assertGreater(len(en_keys), 100)

        for code in ("hi", "mr"):
            code_keys = set(dicts[code].keys())
            self.assertEqual(en_keys, code_keys, f"Key mismatch in {code}.json")
            for k, val in dicts[code].items():
                self.assertTrue(str(val).strip(), f"Empty value for {k} in {code}.json")

    def test_all_template_and_js_and_python_i18n_keys_exist(self):
        en_dict = _flatten_dict(
            json.loads((self.base / "static" / "i18n" / "en.json").read_text(encoding="utf-8"))
        )
        en_keys = set(en_dict.keys())

        # Verify template attributes
        attrs = (
            "data-i18n",
            "data-i18n-one",
            "data-i18n-many",
            "data-i18n-placeholder",
            "data-i18n-title",
            "data-i18n-aria-label",
            "data-i18n-confirm",
            "data-i18n-page-title",
        )
        for tpl in (self.base / "templates").rglob("*.html"):
            txt = tpl.read_text(encoding="utf-8")
            for attr in attrs:
                for key in re.findall(rf'{attr}="([^"]+)"', txt):
                    if "{{" in key:
                        continue
                    self.assertIn(key, en_keys, f"Missing key '{key}' in template {tpl.name}")

        # Verify EXPLORE_CATEGORIES i18n keys
        from products.catalog_data import EXPLORE_CATEGORIES
        for cat in EXPLORE_CATEGORIES:
            self.assertIn(cat["i18n"], en_keys, f"Missing category key '{cat['i18n']}'")

        # Verify JS tr() / t() keys
        for js_file in [
            self.base / "static" / "js" / "barcode_search.js",
            self.base / "static" / "js" / "food_insights.js",
            self.base / "static" / "js" / "explore.js",
            self.base / "static" / "js" / "expiry_tracker.js",
            self.base / "templates" / "products" / "compare.html",
            self.base / "templates" / "accounts" / "dashboard.html",
        ]:
            txt = js_file.read_text(encoding="utf-8")
            for key in re.findall(r"""\b(?:tr|t)\(\s*['"]([a-z0-9_]+\.[a-z0-9_]+)['"]""", txt):
                self.assertIn(key, en_keys, f"Missing JS key '{key}' in {js_file.name}")

        # Verify Python backend t() keys
        for py_file in [
            self.base / "accounts" / "views.py",
            self.base / "products" / "views.py",
            self.base / "health_analysis" / "views.py",
        ]:
            txt = py_file.read_text(encoding="utf-8")
            for key in re.findall(r'\bt\("([^"]+)"', txt):
                self.assertIn(key, en_keys, f"Missing Python key '{key}' in {py_file.name}")

    def test_backend_translation_helper_and_cookie_detection(self):
        self.assertEqual(t("nav.dashboard", "en"), "Dashboard")
        self.assertEqual(t("nav.dashboard", "hi"), "डैशबोर्ड")
        self.assertEqual(t("nav.dashboard", "mr"), "डॅशबोर्ड")
        self.assertEqual(t("messages.signup_welcome", "hi", username="Aarav"), "स्वागत है Aarav! आपका अकाउंट सफलतापूर्वक बन गया है।")

        # Fallback to English for unknown language
        self.assertEqual(t("nav.dashboard", "fr"), "Dashboard")

        # Cookie + query param handling
        self.client.cookies["checkbite_lang"] = "mr"
        resp = self.client.get(reverse("barcode_lookup", args=[self.product.barcode]))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(get_request_lang(resp.wsgi_request), "mr")

    def test_all_pages_render_with_language_switcher(self):
        # Public pages
        for url_name in ("home", "offline", "login", "signup"):
            resp = self.client.get(reverse(url_name))
            self.assertEqual(resp.status_code, 200, f"Failed on {url_name}")
            self.assertContains(resp, 'data-lang-btn="en"')
            self.assertContains(resp, 'data-lang-btn="hi"')
            self.assertContains(resp, 'data-lang-btn="mr"')
            self.assertContains(resp, "i18n.js")

        # Authenticated pages
        self.client.force_login(self.user)
        ScanHistory.objects.create(
            user=self.user,
            product=self.product,
            analysis_rating="Moderate",
            analysis_summary="Sample summary",
        )
        for url_name in (
            "dashboard",
            "profile",
            "barcode_search",
            "compare_products",
            "saved_products",
            "food_insights",
            "scan_history",
        ):
            resp = self.client.get(reverse(url_name))
            self.assertEqual(resp.status_code, 200, f"Failed on {url_name}")
            self.assertContains(resp, 'data-lang-btn="en"')
            self.assertContains(resp, 'data-lang-btn="hi"')
            self.assertContains(resp, 'data-lang-btn="mr"')

    def test_localized_backend_error_responses(self):
        self.client.force_login(self.user)
        resp_hi = self.client.get(reverse("barcode_lookup", args=["9999999999999"]) + "?lang=hi")
        self.assertEqual(resp_hi.status_code, 404)
        self.assertEqual(resp_hi.json()["message"], "प्रोडक्ट नहीं मिला।")

        resp_mr = self.client.get(reverse("barcode_lookup", args=["9999999999999"]) + "?lang=mr")
        self.assertEqual(resp_mr.status_code, 404)
        self.assertEqual(resp_mr.json()["message"], "प्रोडक्ट सापडला नाही.")


class ExploreProductsTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username="explorer",
            email="explorer@example.com",
            password="StrongPass123!",
        )

    def test_explore_page_requires_login_and_renders_after_login(self):
        # Unauthenticated users cannot see Explore/Expiry in public navbar or access Explore directly
        home_resp = self.client.get(reverse("home"))
        self.assertEqual(home_resp.status_code, 200)
        self.assertNotContains(home_resp, reverse("explore_products"))
        self.assertNotContains(home_resp, reverse("expiry_watchlist"))

        resp_pub = self.client.get(reverse("explore_products"))
        self.assertEqual(resp_pub.status_code, 302)
        self.assertIn(reverse("login"), resp_pub.url)

        self.client.force_login(self.user)
        resp_auth = self.client.get(reverse("explore_products"))
        self.assertEqual(resp_auth.status_code, 200)
        self.assertContains(resp_auth, "explore-search-input")
        self.assertContains(resp_auth, "explore-detail-modal")
        self.assertContains(resp_auth, "explore.js")
        self.assertContains(resp_auth, 'id="modal-save-btn"')

    def test_explore_api_multi_brand_yogurt_search_and_empty_results(self):
        self.client.force_login(self.user)
        with patch("products.catalog_data.requests.get", side_effect=OSError("offline")):
            resp = self.client.get(reverse("explore_catalog_api"), {"q": "yogurt"})
            self.assertEqual(resp.status_code, 200)
            data = resp.json()
            self.assertTrue(data["success"])
            self.assertTrue(data["live_error"])
            self.assertEqual(data["source"], "catalog_fallback")
            self.assertGreaterEqual(data["count"], 5)
            brands = {p["brand"] for p in data["products"]}
            self.assertIn("Epigamia", brands)
            self.assertIn("Amul", brands)
            self.assertIn("Nestlé", brands)

            resp_empty = self.client.get(reverse("explore_catalog_api"), {"q": "nonexistent_xyz_999"})
            self.assertEqual(resp_empty.status_code, 200)
            self.assertEqual(resp_empty.json()["count"], 0)

    def test_explore_api_live_open_food_facts_normalization_and_pagination(self):
        self.client.force_login(self.user)
        mock_resp = Mock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "count": 48,
            "products": [
                {
                    "code": "8901058000016",
                    "product_name": "Maggi 2-Minute Masala Noodles",
                    "brands": "Maggi, Nestlé",
                    "image_front_small_url": "https://images.openfoodfacts.org/maggi_small.jpg",
                    "image_front_url": "https://images.openfoodfacts.org/maggi.jpg",
                    "quantity": "70 g",
                    "categories": "Instant noodles, Noodles",
                    "ingredients_text": "Wheat flour, palm oil, spices",
                    "nutriscore_grade": "d",
                    "allergens_tags": ["en:gluten"],
                    "nutriments": {
                        "energy-kcal_100g": 427,
                        "proteins_100g": 8.0,
                        "carbohydrates_100g": 63.5,
                        "fat_100g": 15.7,
                        "saturated-fat_100g": 7.1,
                        "sugars_100g": 2.1,
                        "fiber_100g": 3.6,
                        "sodium_100g": 1.17,
                    },
                }
            ],
        }

        with patch("products.catalog_data.requests.get", return_value=mock_resp):
            resp = self.client.get(reverse("explore_catalog_api"), {"q": "maggi", "page": "1"})
            self.assertEqual(resp.status_code, 200)
            data = resp.json()
            self.assertTrue(data["success"])
            self.assertFalse(data["live_error"])
            self.assertEqual(data["source"], "live")
            self.assertTrue(data["has_more"])
            self.assertEqual(data["products"][0]["brand"], "Maggi")
            self.assertEqual(data["products"][0]["nutriscore_grade"], "d")
            self.assertEqual(data["products"][0]["allergens"], ["Gluten"])
            self.assertIn("high_protein", data["products"][0]["tags"])
            self.assertIn("high_sodium", data["products"][0]["tags"])

    def test_catalog_product_integrates_with_lookup_and_save(self):
        catalog_barcode = "8908005471012"
        lookup_resp = self.client.get(reverse("barcode_lookup", args=[catalog_barcode]))
        self.assertEqual(lookup_resp.status_code, 200)
        payload = lookup_resp.json()
        self.assertTrue(payload["success"])
        self.assertEqual(payload["source"], "catalog")
        self.assertEqual(payload["product"]["brand"], "Epigamia")
        self.assertTrue(Product.objects.filter(barcode=catalog_barcode).exists())

        self.client.force_login(self.user)
        fav_resp = self.client.post(
            reverse("toggle_favorite", args=[catalog_barcode]),
            HTTP_X_REQUESTED_WITH="XMLHttpRequest",
        )
        self.assertEqual(fav_resp.status_code, 200)
        self.assertTrue(fav_resp.json()["saved"])


class ExpiryWatchlistTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username="expiryuser",
            email="expiry@example.com",
            password="StrongPass123!",
        )

    def test_expiry_watchlist_page_and_banners_render(self):
        resp_pub = self.client.get(reverse("expiry_watchlist"))
        self.assertEqual(resp_pub.status_code, 302)
        self.assertIn(reverse("login"), resp_pub.url)

        self.client.force_login(self.user)
        resp_auth = self.client.get(reverse("expiry_watchlist"))
        self.assertEqual(resp_auth.status_code, 200)
        self.assertContains(resp_auth, "data-expiry-watchlist-container")
        self.assertContains(resp_auth, "expiry-tracker-modal")
        self.assertContains(resp_auth, "expiry_tracker.js")
        resp_dash = self.client.get(reverse("dashboard"))
        self.assertEqual(resp_dash.status_code, 200)
        self.assertContains(resp_dash, "data-expiry-alert-banner")
        self.assertContains(resp_dash, "expiry_tracker.js")

        resp_scan = self.client.get(reverse("barcode_search"))
        self.assertEqual(resp_scan.status_code, 200)
        self.assertContains(resp_scan, "data-expiry-alert-banner")
        self.assertContains(resp_scan, 'id="set-expiry-btn"')
        self.assertContains(resp_scan, "expiry-tracker-modal")
        self.assertContains(resp_scan, "expiry_tracker.js")
