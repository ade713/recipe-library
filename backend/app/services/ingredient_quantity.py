"""Prepare ingredient quantities for the database's Numeric(10, 3) column."""

from decimal import ROUND_HALF_UP, Decimal

QUANTITY_QUANTUM = Decimal("0.001")
MAX_STORED_QUANTITY = Decimal("9999999.999")


def prepare_quantity_for_storage(quantity: Decimal) -> Decimal | None:
    """Return a positive, representable rounded quantity, or None if unsupported."""

    if not quantity.is_finite() or quantity <= 0:
        return None

    if quantity >= Decimal("10000000"):
        return None

    rounded_quantity = quantity.quantize(QUANTITY_QUANTUM, rounding=ROUND_HALF_UP)
    if rounded_quantity == 0 or rounded_quantity > MAX_STORED_QUANTITY:
        return None

    return rounded_quantity
