import hashlib

from .schemas import Car, Option, Options, Price, PriceLine, Selection


class UnknownOption(ValueError):
    def __init__(self, field: str, value: str) -> None:
        super().__init__(f'"{value}" is not an available {field}')
        self.field = field


def pick(items: list[Option], value: str, field: str) -> Option:
    for item in items:
        if item.id == value:
            return item
    raise UnknownOption(field, value)


def resolve(options: Options, selection: Selection) -> dict[str, Option]:
    return {
        "paint": pick(options.paints, selection.paint, "paint"),
        "finish": pick(options.finishes, selection.finish, "finish"),
        "wheels": pick(options.wheels, selection.wheels, "wheels"),
        "rim": pick(options.rims, selection.rim, "rim"),
        "caliper": pick(options.calipers, selection.caliper, "caliper"),
    }


SUFFIX = {"paint": "paint", "finish": "finish", "wheels": "wheels", "rim": "rims", "caliper": "calipers"}


def price(car: Car, chosen: dict[str, Option]) -> Price:
    lines = [PriceLine(label=car.name, amount=car.basePrice)]
    lines += [
        PriceLine(label=f"{option.name} {SUFFIX[key]}", amount=option.price)
        for key, option in chosen.items()
        if option.price > 0
    ]
    return Price(lines=lines, total=sum(line.amount for line in lines))


def build_code(car: Car, selection: Selection) -> str:
    """Same car and options always give the same short code."""
    raw = "|".join([car.id, selection.paint, selection.finish, selection.wheels, selection.rim, selection.caliper])
    return hashlib.sha256(raw.encode()).hexdigest()[:8].upper()
