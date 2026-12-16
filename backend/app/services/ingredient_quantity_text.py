"""Read ingredient quantity notation without storage rounding."""

import re
from fractions import Fraction


def parse_quantity_text(text: str) -> Fraction | None:
    """Return an exact positive quantity, or None for unsupported notation."""

    trimmed_text = text.strip()
    number_parts = trimmed_text.split()
    if len(number_parts) == 2:
        whole_number, fraction = number_parts
        if (
            not re.fullmatch(r"[0-9]+", whole_number)
            or int(whole_number) <= 0
            or not re.fullmatch(r"[0-9]+/[0-9]+", fraction)
        ):
            return None

        fraction_value = parse_quantity_text(fraction)
        if fraction_value is None or fraction_value >= 1:
            return None

        return Fraction(whole_number) + fraction_value

    if len(number_parts) > 2:
        return None

    fraction_match = re.fullmatch(r"[0-9]+/[0-9]+", trimmed_text)
    decimal_match = re.fullmatch(r"[0-9]*\.?[0-9]+", trimmed_text)
    if fraction_match is None and decimal_match is None:
        return None

    if fraction_match is not None:
        denominator = trimmed_text.split("/")[1]
        if int(denominator) == 0:
            return None

    fraction_value = Fraction(trimmed_text)
    if fraction_value <= 0:
        return None

    return fraction_value
