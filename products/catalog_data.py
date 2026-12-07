"""
Pre-purchase packaged food catalog & live Open Food Facts Search API integration.
Combines an instant local fallback catalog with live Open Food Facts market search.
"""

import requests

OPEN_FOOD_FACTS_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl"
OFF_SEARCH_FIELDS = (
    "code,product_name,brands,image_front_small_url,image_front_url,"
    "quantity,categories,ingredients_text,nutriments,nutriscore_grade,allergens_tags"
)

EXPLORE_CATEGORIES = [
    {"key": "yogurt_dairy", "emoji": "🥛", "query": "yogurt", "i18n": "explore.cat_yogurt_dairy"},
    {"key": "breakfast_grains", "emoji": "🌾", "query": "oats", "i18n": "explore.cat_breakfast_grains"},
    {"key": "spreads", "emoji": "🥜", "query": "peanut butter", "i18n": "explore.cat_spreads"},
    {"key": "snacks_biscuits", "emoji": "🍪", "query": "biscuits", "i18n": "explore.cat_snacks_biscuits"},
    {"key": "chips_namkeen", "emoji": "🥔", "query": "chips", "i18n": "explore.cat_chips_namkeen"},
    {"key": "beverages", "emoji": "🧃", "query": "juice", "i18n": "explore.cat_beverages"},
    {"key": "chocolates_sweets", "emoji": "🍫", "query": "chocolate", "i18n": "explore.cat_chocolates_sweets"},
    {"key": "noodles_instant", "emoji": "🍜", "query": "noodles", "i18n": "explore.cat_noodles_instant"},
    {"key": "oils_staples", "emoji": "🫒", "query": "oil", "i18n": "explore.cat_oils_staples"},
    {"key": "health_protein", "emoji": "💪", "query": "protein", "i18n": "explore.cat_health_protein"},
]

CATEGORY_DEFAULT_QUERY = {c["key"]: c["query"] for c in EXPLORE_CATEGORIES}

CATALOG_PRODUCTS = [
    # --- YOGURT & DAIRY (Multiple Brands) ---
    {
        "barcode": "8908005471012",
        "product_name": "Greek Yogurt Natural",
        "brand": "Epigamia",
        "category": "yogurt_dairy",
        "pack_size": "90g Cup",
        "image_emoji": "🥛",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "a",
        "allergens": ["Milk"],
        "tags": ["high_protein", "probiotic", "no_added_sugar", "vegetarian"],
        "summary": {
            "en": "Thick strained Greek yogurt with live active cultures and no added sugar.",
            "hi": "लाइव प्रोबायोटिक कल्चर और बिना अतिरिक्त चीनी वाला गाढ़ा ग्रीक दही।",
            "mr": "लाइव्ह प्रोबायोटिक आणि साखर न घातलेले घट्ट ग्रीक दही."
        },
        "ingredients": "Pasteurized toned milk, milk solids, active probiotic cultures (Lactobacillus acidophilus, Bifidobacterium).",
        "calories": 89.0,
        "protein": 8.2,
        "carbohydrates": 4.8,
        "fat": 4.0,
        "saturated_fat": 2.6,
        "sugar": 4.2,
        "fiber": 0.0,
        "sodium": 0.05,
        "source": "catalog",
    },
    {
        "barcode": "8908005471029",
        "product_name": "Greek Yogurt Strawberry",
        "brand": "Epigamia",
        "category": "yogurt_dairy",
        "pack_size": "90g Cup",
        "image_emoji": "🍓",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "b",
        "allergens": ["Milk"],
        "tags": ["high_protein", "probiotic", "vegetarian"],
        "summary": {
            "en": "Creamy Greek yogurt blended with real strawberry fruit preparation.",
            "hi": "असली स्ट्रॉबेरी के स्वाद वाला क्रीमी ग्रीक दही।",
            "mr": "अस्सल स्ट्रॉबेरीच्या चवीसह क्रीमी ग्रीक दही."
        },
        "ingredients": "Pasteurized toned milk, strawberry preparation (sugar, strawberry puree, pectin), milk solids, live cultures.",
        "calories": 106.0,
        "protein": 7.1,
        "carbohydrates": 12.4,
        "fat": 3.0,
        "saturated_fat": 1.9,
        "sugar": 10.5,
        "fiber": 0.4,
        "sodium": 0.04,
        "source": "catalog",
    },
    {
        "barcode": "8901262150118",
        "product_name": "Masti Dahi (Plain Yogurt)",
        "brand": "Amul",
        "category": "yogurt_dairy",
        "pack_size": "400g Cup",
        "image_emoji": "🥣",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "a",
        "allergens": ["Milk"],
        "tags": ["probiotic", "no_added_sugar", "vegetarian"],
        "summary": {
            "en": "Everyday plain set curd made from pasteurized milk with zero added sugar.",
            "hi": "रोज़मर्रा के उपयोग के लिए ताज़ा और सादा दही, बिना अतिरिक्त चीनी के।",
            "mr": "रोजच्या वापरासाठी साखर नसलेले ताजे आणि साधे दही."
        },
        "ingredients": "Pasteurized toned milk, milk solids, active lactic acid bacteria cultures.",
        "calories": 62.0,
        "protein": 3.5,
        "carbohydrates": 4.7,
        "fat": 3.2,
        "saturated_fat": 2.1,
        "sugar": 4.5,
        "fiber": 0.0,
        "sodium": 0.05,
        "source": "catalog",
    },
    {
        "barcode": "8901058892017",
        "product_name": "a+ Grekyo Mango Yogurt",
        "brand": "Nestlé",
        "category": "yogurt_dairy",
        "pack_size": "100g Cup",
        "image_emoji": "🥭",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "c",
        "allergens": ["Milk"],
        "tags": ["probiotic", "vegetarian"],
        "summary": {
            "en": "Smooth mango-flavored yogurt fortified with calcium and vitamin D.",
            "hi": "आम के स्वाद वाला स्मूथ योगर्ट, कैल्शियम और विटामिन D से भरपूर।",
            "mr": "आंब्याच्या चवीचे स्मूथ योगर्ट, कॅल्शियम आणि व्हिटॅमिन D युक्त."
        },
        "ingredients": "Toned milk, sugar, mango pulp (7%), milk solids, stabilizer (INS 440), live cultures, natural flavour.",
        "calories": 98.0,
        "protein": 4.8,
        "carbohydrates": 14.5,
        "fat": 2.2,
        "saturated_fat": 1.4,
        "sugar": 12.1,
        "fiber": 0.2,
        "sodium": 0.05,
        "source": "catalog",
    },
    {
        "barcode": "8904043905121",
        "product_name": "Fruit Yogurt Blueberry",
        "brand": "Milky Mist",
        "category": "yogurt_dairy",
        "pack_size": "100g Cup",
        "image_emoji": "🫐",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "c",
        "allergens": ["Milk"],
        "tags": ["probiotic", "vegetarian"],
        "summary": {
            "en": "Chilled probiotic fruit yogurt swirled with sweet blueberry compote.",
            "hi": "ब्लूबेरी कम्पोर्ट के साथ ठंडा और स्वादिष्ट प्रोबायोटिक फ्रूट योगर्ट।",
            "mr": "ब्लूबेरीसह थंडगार आणि चविष्ट प्रोबायोटिक फ्रूट योगर्ट."
        },
        "ingredients": "Pasteurized milk, sugar, blueberry pulp (8%), milk solids, pectin, active yogurt cultures.",
        "calories": 102.0,
        "protein": 3.8,
        "carbohydrates": 15.2,
        "fat": 2.8,
        "saturated_fat": 1.8,
        "sugar": 13.0,
        "fiber": 0.3,
        "sodium": 0.04,
        "source": "catalog",
    },
    {
        "barcode": "8901648021045",
        "product_name": "Mishti Doi Sweetened Yogurt",
        "brand": "Mother Dairy",
        "category": "yogurt_dairy",
        "pack_size": "80g Cup",
        "image_emoji": "🍮",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": ["Milk"],
        "tags": ["probiotic", "high_sugar", "vegetarian"],
        "summary": {
            "en": "Traditional caramelized sweet Bengali-style yogurt dessert.",
            "hi": "पारंपरिक कैरामलाइज़्ड और मीठा बंगाली स्टाइल मिष्टी दोई योगर्ट।",
            "mr": "पारंपारिक गोड आणि मलईदार बंगाली पद्धतीचे मिष्टी दोई योगर्ट."
        },
        "ingredients": "Milk, cane sugar, caramelized sugar syrup, milk solids, active curd cultures.",
        "calories": 138.0,
        "protein": 3.6,
        "carbohydrates": 21.5,
        "fat": 4.2,
        "saturated_fat": 2.7,
        "sugar": 19.2,
        "fiber": 0.0,
        "sodium": 0.06,
        "source": "catalog",
    },

    # --- BREAKFAST & GRAINS ---
    {
        "barcode": "8901491101837",
        "product_name": "100% Wholegrain Rolled Oats",
        "brand": "Quaker",
        "category": "breakfast_grains",
        "pack_size": "1kg Pouch",
        "image_emoji": "🌾",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "a",
        "allergens": ["Oats"],
        "tags": ["whole_grain", "high_fiber", "no_added_sugar", "vegetarian"],
        "summary": {
            "en": "Single-ingredient wholegrain rolled oats rich in soluble beta-glucan fiber.",
            "hi": "घुलनशील फाइबर से भरपूर 100% साबुत ओट्स, बिना किसी अतिरिक्त चीनी के।",
            "mr": "सॉल्युबल फायबरने भरपूर 100% होलग्रेन ओट्स, साखर न घातलेले."
        },
        "ingredients": "100% Wholegrain Rolled Oats.",
        "calories": 389.0,
        "protein": 13.5,
        "carbohydrates": 66.3,
        "fat": 6.9,
        "saturated_fat": 1.2,
        "sugar": 1.0,
        "fiber": 10.6,
        "sodium": 0.01,
        "source": "catalog",
    },
    {
        "barcode": "8901088142106",
        "product_name": "Masala Oats Classic",
        "brand": "Saffola",
        "category": "breakfast_grains",
        "pack_size": "500g Pack",
        "image_emoji": "🍲",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "b",
        "allergens": ["Oats"],
        "tags": ["whole_grain", "high_fiber", "high_sodium", "vegetarian"],
        "summary": {
            "en": "Savory instant spiced oats with dehydrated vegetables and seasoning.",
            "hi": "सब्जियों और मसालों के साथ झटपट बनने वाले चटपटे मसाला ओट्स।",
            "mr": "भाज्या आणि मसाल्यांसह झटपट तयार होणारे चवदार मसाला ओट्स."
        },
        "ingredients": "Oats (72%), dehydrated vegetables (carrot, green peas, onion), iodized salt, spices and condiments, maltodextrin, yeast extract.",
        "calories": 368.0,
        "protein": 10.8,
        "carbohydrates": 65.0,
        "fat": 6.2,
        "saturated_fat": 1.3,
        "sugar": 3.5,
        "fiber": 8.4,
        "sodium": 1.15,
        "source": "catalog",
    },
    {
        "barcode": "8901499008114",
        "product_name": "Corn Flakes Original",
        "brand": "Kellogg's",
        "category": "breakfast_grains",
        "pack_size": "475g Box",
        "image_emoji": "🥣",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "c",
        "allergens": ["Gluten"],
        "tags": ["vegetarian"],
        "summary": {
            "en": "Crispy toasted corn breakfast cereal fortified with iron and B vitamins.",
            "hi": "आयरन और विटामिन B से भरपूर क्रिस्पी भुने हुए कॉर्न फ्लेक्स।",
            "mr": "लोह आणि व्हिटॅमिन B ने समृद्ध कुरकुरीत भाजलेले कॉर्न फ्लेक्स."
        },
        "ingredients": "Corn grits (88%), sugar, malt extract, iodized salt, vitamins and minerals.",
        "calories": 378.0,
        "protein": 7.0,
        "carbohydrates": 84.0,
        "fat": 0.9,
        "saturated_fat": 0.2,
        "sugar": 8.0,
        "fiber": 3.0,
        "sodium": 0.52,
        "source": "catalog",
    },

    # --- SPREADS & NUT BUTTERS ---
    {
        "barcode": "8906120950014",
        "product_name": "All Natural Peanut Butter Unsweetened",
        "brand": "Pintola",
        "category": "spreads",
        "pack_size": "350g Jar",
        "image_emoji": "🥜",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "a",
        "allergens": ["Peanuts"],
        "tags": ["high_protein", "high_fiber", "no_added_sugar", "vegetarian"],
        "summary": {
            "en": "100% roasted peanuts with zero added sugar, salt, or hydrogenated oils.",
            "hi": "100% भुनी हुई मूंगफली, बिना किसी अतिरिक्त चीनी, नमक या पाम ऑयल के।",
            "mr": "100% भाजलेल्या शेंगदाण्यांचे पीनट बटर, साखर किंवा मीठ न घातलेले."
        },
        "ingredients": "100% Roasted Peanuts.",
        "calories": 625.0,
        "protein": 30.0,
        "carbohydrates": 18.0,
        "fat": 50.0,
        "saturated_fat": 7.5,
        "sugar": 3.5,
        "fiber": 9.0,
        "sodium": 0.01,
        "source": "catalog",
    },
    {
        "barcode": "8906109890126",
        "product_name": "Chocolate Peanut Butter Crispy",
        "brand": "MyFitness",
        "category": "spreads",
        "pack_size": "510g Jar",
        "image_emoji": "🍫",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "c",
        "allergens": ["Peanuts", "Soy"],
        "tags": ["high_protein", "vegetarian"],
        "summary": {
            "en": "Crunchy dark-chocolate flavored peanut spread blended with brown sugar.",
            "hi": "ब्राउन शुगर और डार्क चॉकलेट फ्लेवर वाला क्रंची पीनट बटर।",
            "mr": "डार्क चॉकलेट आणि ब्राउन शुगरच्या चवीसह क्रंची पीनट बटर."
        },
        "ingredients": "Roasted peanuts (70%), dark chocolate paste, brown sugar, cocoa solids, salt.",
        "calories": 598.0,
        "protein": 22.5,
        "carbohydrates": 29.0,
        "fat": 44.0,
        "saturated_fat": 8.9,
        "sugar": 16.5,
        "fiber": 6.0,
        "sodium": 0.18,
        "source": "catalog",
    },
    {
        "barcode": "3017620422003",
        "product_name": "Nutella Hazelnut Cocoa Spread",
        "brand": "Ferrero",
        "category": "spreads",
        "pack_size": "350g Jar",
        "image_emoji": "🌰",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "e",
        "allergens": ["Milk", "Nuts", "Soybeans"],
        "tags": ["high_sugar", "vegetarian"],
        "summary": {
            "en": "Sweet cocoa and roasted hazelnut spread high in sugar and palm oil.",
            "hi": "मीठा कोको और हेज़लनट स्प्रेड, जिसमें शुगर और फैट की मात्रा अधिक है।",
            "mr": "गोड कोको आणि हेझलनट स्प्रेड, ज्यामध्ये साखर आणि फॅटचे प्रमाण जास्त आहे."
        },
        "ingredients": "Sugar, palm oil, hazelnuts (13%), skimmed milk powder (8.7%), fat-reduced cocoa (7.4%), emulsifier: lecithins (soya), vanillin.",
        "calories": 539.0,
        "protein": 6.3,
        "carbohydrates": 57.5,
        "fat": 30.9,
        "saturated_fat": 10.6,
        "sugar": 56.3,
        "fiber": 3.4,
        "sodium": 0.04,
        "source": "catalog",
    },

    # --- SNACKS, BISCUITS & CHIPS ---
    {
        "barcode": "8901063142015",
        "product_name": "NutriChoice Digestive Biscuits",
        "brand": "Britannia",
        "category": "snacks_biscuits",
        "pack_size": "250g Pack",
        "image_emoji": "🍪",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "c",
        "allergens": ["Wheat", "Gluten"],
        "tags": ["high_fiber", "whole_grain", "vegetarian"],
        "summary": {
            "en": "Whole-wheat digestive biscuits offering higher dietary fiber than cream cookies.",
            "hi": "साबुत गेहूं के आटे से बने फाइबर युक्त डाइजेस्टिव बिस्कुट।",
            "mr": "संपूर्ण गव्हाच्या पिठापासून बनवलेले फायबरयुक्त डायजेस्टिव्ह बिस्किटे."
        },
        "ingredients": "Whole wheat flour (58%), edible vegetable oil (palm), sugar, wheat bran, invert sugar syrup, raising agents, iodized salt.",
        "calories": 478.0,
        "protein": 7.5,
        "carbohydrates": 66.0,
        "fat": 20.5,
        "saturated_fat": 9.8,
        "sugar": 16.0,
        "fiber": 6.2,
        "sodium": 0.45,
        "source": "catalog",
    },
    {
        "barcode": "8901719110016",
        "product_name": "Parle-G Original Gluco Biscuits",
        "brand": "Parle",
        "category": "snacks_biscuits",
        "pack_size": "250g Pack",
        "image_emoji": "🍘",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": ["Wheat", "Milk"],
        "tags": ["high_sugar", "vegetarian"],
        "summary": {
            "en": "Classic sweet glucose tea-time biscuits made with refined wheat flour.",
            "hi": "मैदा और ग्लूकोज़ से बने पारंपरिक मीठे चाय के बिस्कुट।",
            "mr": "मैदा आणि ग्लुकोजपासून बनवलेली पारंपारिक गोड चहाची बिस्किटे."
        },
        "ingredients": "Refined wheat flour (maida), sugar, edible vegetable oil (palm), invert syrup, milk solids, salt, leavening agents.",
        "calories": 451.0,
        "protein": 6.5,
        "carbohydrates": 78.2,
        "fat": 12.5,
        "saturated_fat": 6.1,
        "sugar": 25.5,
        "fiber": 1.8,
        "sodium": 0.29,
        "source": "catalog",
    },
    {
        "barcode": "8901491100519",
        "product_name": "Classic Salted Potato Chips",
        "brand": "Lay's",
        "category": "chips_namkeen",
        "pack_size": "50g Pack",
        "image_emoji": "🥔",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": [],
        "tags": ["high_sodium", "vegetarian"],
        "summary": {
            "en": "Deep-fried crispy salted potato chips, calorie-dense with higher sodium.",
            "hi": "तले हुए कुरकुरे नमकीन आलू के चिप्स, जिनमें कैलोरी और सोडियम अधिक है।",
            "mr": "तळलेले कुरकुरीत खारट बटाट्याचे वेफर्स, ज्यामध्ये कॅलरीज आणि सोडियम जास्त आहे."
        },
        "ingredients": "Potato (63%), edible vegetable oil (palmolein, sunflower), iodized salt.",
        "calories": 538.0,
        "protein": 7.0,
        "carbohydrates": 52.0,
        "fat": 34.0,
        "saturated_fat": 13.5,
        "sugar": 0.6,
        "fiber": 3.8,
        "sodium": 0.65,
        "source": "catalog",
    },
    {
        "barcode": "8901262200158",
        "product_name": "Dark Chocolate 55% Cocoa",
        "brand": "Amul",
        "category": "chocolates_sweets",
        "pack_size": "150g Bar",
        "image_emoji": "🍫",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": ["Soy"],
        "tags": ["vegetarian"],
        "summary": {
            "en": "Rich 55% cocoa dark chocolate bar with moderate sugar compared to milk chocolate.",
            "hi": "मिल्क चॉकलेट की तुलना में कम चीनी और 55% कोको वाली डार्क चॉकलेट।",
            "mr": "मिल्क चॉकलेटच्या तुलनेत कमी साखर असलेले 55% कोको डार्क चॉकलेट."
        },
        "ingredients": "Cocoa solids (55%), sugar, cocoa butter, permitted emulsifier (INS 322), artificial vanilla flavour.",
        "calories": 530.0,
        "protein": 6.2,
        "carbohydrates": 51.0,
        "fat": 33.5,
        "saturated_fat": 20.5,
        "sugar": 41.0,
        "fiber": 6.5,
        "sodium": 0.02,
        "source": "catalog",
    },

    # --- BEVERAGES ---
    {
        "barcode": "8901888001014",
        "product_name": "Fruit Power Mixed Fruit Juice",
        "brand": "Réal",
        "category": "beverages",
        "pack_size": "1L Tetra Pak",
        "image_emoji": "🧃",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": [],
        "tags": ["high_sugar", "vegetarian"],
        "summary": {
            "en": "Mixed fruit beverage made from fruit concentrates and added sugar.",
            "hi": "फलों के कॉन्सेंट्रेट और अतिरिक्त चीनी से बना मिक्स्ड फ्रूट जूस।",
            "mr": "फळांच्या अर्कापासून आणि साखर घालून बनवलेले मिक्स्ड फ्रूट ज्यूस."
        },
        "ingredients": "Water, mixed fruit juice concentrate (guava, mango, apple, orange, pineapple), sugar, acidity regulator (INS 330), vitamin C.",
        "calories": 56.0,
        "protein": 0.2,
        "carbohydrates": 13.8,
        "fat": 0.0,
        "saturated_fat": 0.0,
        "sugar": 13.0,
        "fiber": 0.2,
        "sodium": 0.01,
        "source": "catalog",
    },
    {
        "barcode": "8906069340112",
        "product_name": "Aamras Mango Fruit Drink",
        "brand": "Paper Boat",
        "category": "beverages",
        "pack_size": "250ml Pack",
        "image_emoji": "🥭",
        "image_small": "",
        "image_url": "",
        "nutriscore_grade": "d",
        "allergens": [],
        "tags": ["high_sugar", "vegetarian"],
        "summary": {
            "en": "Thick Alphonso mango drink without added preservatives, contains added cane sugar.",
            "hi": "बिना प्रिजर्वेटिव वाला गाढ़ा अल्फांसो आमरस ड्रिंक, जिसमें चीनी मिलाई गई है।",
            "mr": "प्रिझर्व्हेटिव्हशिवाय घट्ट हापूस आमरस पेय, ज्यामध्ये साखर आहे."
        },
        "ingredients": "Water, mango pulp (20%), sugar, acidity regulator (citric acid), antioxidant (ascorbic acid).",
        "calories": 60.0,
        "protein": 0.2,
        "carbohydrates": 14.8,
        "fat": 0.0,
        "saturated_fat": 0.0,
        "sugar": 14.1,
        "fiber": 0.3,
        "sodium": 0.02,
        "source": "catalog",
    },
]


def _safe_float(val):
    if val is None or val == "":
        return None
    try:
        return round(float(val), 2)
    except (ValueError, TypeError):
        return None


def get_catalog_item(barcode: str):
    """Return a single local catalog dict matching the barcode, or None."""
    clean = (barcode or "").strip()
    for item in CATALOG_PRODUCTS:
        if item["barcode"] == clean:
            return item
    return None


def search_catalog(query: str = "", category: str = ""):
    """
    Filter local catalog items by search text (name, brand, category, tags, ingredients)
    and optional category key.
    """
    q = (query or "").strip().lower()
    cat = (category or "").strip().lower()

    results = []
    for item in CATALOG_PRODUCTS:
        if cat and cat != "all" and item["category"] != cat:
            continue

        if q:
            haystack_parts = [
                item["product_name"],
                item["brand"],
                item["category"].replace("_", " "),
                item["pack_size"],
                item["ingredients"],
                " ".join(item.get("tags", [])).replace("_", " "),
                item["summary"].get("en", ""),
            ]
            haystack = " ".join(haystack_parts).lower()
            if q not in haystack:
                continue

        results.append(item)

    return results


def _normalize_off_product(raw: dict) -> dict | None:
    """Convert an Open Food Facts search result item into our unified Explore card schema."""
    code = str(raw.get("code") or "").strip()
    name = str(raw.get("product_name") or "").strip()
    if not code or not name:
        return None

    brands_raw = str(raw.get("brands") or "").strip()
    brand = brands_raw.split(",")[0].strip() if brands_raw else ""

    nutriments = raw.get("nutriments") or {}
    calories = _safe_float(nutriments.get("energy-kcal_100g"))
    if calories is None:
        calories = _safe_float(nutriments.get("energy-kcal_value"))

    protein = _safe_float(nutriments.get("proteins_100g"))
    carbs = _safe_float(nutriments.get("carbohydrates_100g"))
    fat = _safe_float(nutriments.get("fat_100g"))
    sat_fat = _safe_float(nutriments.get("saturated-fat_100g"))
    sugar = _safe_float(nutriments.get("sugars_100g"))
    fiber = _safe_float(nutriments.get("fiber_100g"))
    sodium = _safe_float(nutriments.get("sodium_100g"))

    grade = str(raw.get("nutriscore_grade") or "").strip().lower()
    if grade not in {"a", "b", "c", "d", "e"}:
        grade = ""

    allergens = []
    for tag in raw.get("allergens_tags") or []:
        if isinstance(tag, str) and tag.strip():
            clean_tag = tag.split(":", 1)[-1].replace("-", " ").strip().title()
            if clean_tag and clean_tag not in allergens:
                allergens.append(clean_tag)

    tags = []
    if protein is not None and protein >= 8.0:
        tags.append("high_protein")
    if fiber is not None and fiber >= 5.0:
        tags.append("high_fiber")
    if sugar is not None and sugar <= 1.0:
        tags.append("no_added_sugar")
    elif sugar is not None and sugar >= 15.0:
        tags.append("high_sugar")
    if sodium is not None and sodium >= 0.5:
        tags.append("high_sodium")

    categories_text = str(raw.get("categories") or "").strip()
    first_cat = categories_text.split(",")[0].strip() if categories_text else ""

    return {
        "barcode": code,
        "product_name": name,
        "brand": brand,
        "category": first_cat,
        "pack_size": str(raw.get("quantity") or "").strip(),
        "image_emoji": "🛒",
        "image_small": str(raw.get("image_front_small_url") or raw.get("image_front_url") or "").strip(),
        "image_url": str(raw.get("image_front_url") or raw.get("image_front_small_url") or "").strip(),
        "nutriscore_grade": grade,
        "allergens": allergens,
        "tags": tags,
        "summary": {"en": first_cat} if first_cat else {"en": ""},
        "ingredients": str(raw.get("ingredients_text") or "").strip(),
        "calories": calories,
        "protein": protein,
        "carbohydrates": carbs,
        "fat": fat,
        "saturated_fat": sat_fat,
        "sugar": sugar,
        "fiber": fiber,
        "sodium": sodium,
        "source": "open_food_facts",
    }


def search_open_food_facts_live(query: str, page: int = 1, page_size: int = 24) -> dict:
    """
    Query Open Food Facts Search API with clean normalization and relevance ordering.
    Returns dict with keys: products, total_count, has_more, live_error.
    """
    clean_query = (query or "").strip()
    if not clean_query:
        return {"products": [], "total_count": 0, "has_more": False, "live_error": False}

    params = {
        "search_terms": clean_query,
        "search_simple": 1,
        "action": "process",
        "json": 1,
        "page": max(1, int(page)),
        "page_size": max(1, min(48, int(page_size))),
        "fields": OFF_SEARCH_FIELDS,
    }
    headers = {
        "User-Agent": "CheckBiteAI/1.0 (Contact: admin@checkbite.local)"
    }

    try:
        resp = requests.get(OPEN_FOOD_FACTS_SEARCH_URL, params=params, headers=headers, timeout=10)
        if resp.status_code != 200:
            return {"products": [], "total_count": 0, "has_more": False, "live_error": True}

        payload = resp.json()
        raw_products = payload.get("products") or []
        total_count = int(payload.get("count") or 0)

        normalized = []
        seen_codes = set()
        for raw in raw_products:
            item = _normalize_off_product(raw)
            if item and item["barcode"] not in seen_codes:
                seen_codes.add(item["barcode"])
                normalized.append(item)

        # Light relevance boost: items with brand + image + nutrition data appear first
        def _rank_key(item):
            score = 0
            if item["brand"]:
                score += 2
            if item["image_small"]:
                score += 2
            if item["calories"] is not None:
                score += 1
            if clean_query.lower() in item["product_name"].lower():
                score += 2
            if clean_query.lower() in item["brand"].lower():
                score += 2
            return -score

        normalized.sort(key=_rank_key)

        has_more = (page * page_size) < total_count and len(raw_products) > 0
        return {
            "products": normalized,
            "total_count": total_count,
            "has_more": has_more,
            "live_error": False,
        }
    except Exception:
        return {"products": [], "total_count": 0, "has_more": False, "live_error": True}
