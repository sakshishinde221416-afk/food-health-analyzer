from .models import Product
from .views import fetch_product_from_open_food_facts
from .catalog_data import get_catalog_item


def get_or_fetch_product(barcode):
    """
    Find product by barcode in database.
    If missing, check curated Explore catalog first (persisting to DB),
    otherwise fetch from Open Food Facts API, save to DB, and return.
    Returns tuple: (product, source_string) or (None, None).
    """
    try:
        product = Product.objects.get(barcode=barcode)
        return product, "database"
    except Product.DoesNotExist:
        pass

    catalog_item = get_catalog_item(barcode)
    if catalog_item:
        product, _ = Product.objects.update_or_create(
            barcode=barcode,
            defaults={
                "product_name": catalog_item["product_name"],
                "brand": catalog_item["brand"],
                "ingredients": catalog_item["ingredients"],
                "calories": catalog_item["calories"],
                "protein": catalog_item["protein"],
                "carbohydrates": catalog_item["carbohydrates"],
                "fat": catalog_item["fat"],
                "saturated_fat": catalog_item["saturated_fat"],
                "sugar": catalog_item["sugar"],
                "fiber": catalog_item["fiber"],
                "sodium": catalog_item["sodium"],
            },
        )
        return product, "catalog"

    product = fetch_product_from_open_food_facts(barcode)
    if product:
        return product, "open_food_facts"

    return None, None
