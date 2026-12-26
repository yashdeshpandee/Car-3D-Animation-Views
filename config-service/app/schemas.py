"""Request and response models. Field names stay camelCase to match the Express API."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)


class Physics(Strict):
    massKg: float = Field(gt=300, lt=5000)
    dragCoefficient: float = Field(gt=0.1, lt=1)
    frontalArea: float = Field(gt=1, lt=5)
    liftArea: float = Field(default=0, ge=-10, le=2)
    driven: Literal["front", "rear", "all"]
    rearWeight: float = Field(gt=0.2, lt=0.8)
    cgHeight: float = Field(gt=0.1, lt=1.5)
    wheelbase: float = Field(gt=1.5, lt=5)
    tyreRadius: float = Field(gt=0.2, lt=0.6)
    grip: float = Field(gt=0.3, lt=3)
    brakeGrip: float = Field(gt=0.3, lt=3)
    efficiency: float = Field(gt=0.3, le=1)
    launchRpm: float = Field(ge=0)
    redline: float = Field(gt=1000, lt=40000)
    shiftTime: float = Field(ge=0, lt=2)
    finalDrive: float = Field(gt=0)
    gears: list[float] = Field(min_length=1, max_length=12)
    torqueCurve: list[tuple[float, float]] = Field(min_length=2, max_length=50)


class Car(Strict):
    id: str
    name: str
    basePrice: float = Field(ge=0)
    physics: Physics


class Option(Strict):
    id: str
    name: str
    price: float = Field(default=0, ge=0)
    massDeltaKg: float = 0
    dragDelta: float = 0


class Options(Strict):
    paints: list[Option]
    finishes: list[Option]
    wheels: list[Option]
    rims: list[Option]
    calipers: list[Option]


class Selection(Strict):
    paint: str
    finish: str
    wheels: str
    rim: str
    caliper: str


class ProcessRequest(Strict):
    car: Car
    options: Options
    selection: Selection


class PriceLine(BaseModel):
    label: str
    amount: float


class Price(BaseModel):
    lines: list[PriceLine]
    total: float


class Performance(BaseModel):
    zeroToHundred: float | None
    zeroToTwoHundred: float | None
    quarterMileTime: float | None
    quarterMileSpeed: float | None
    topSpeed: float
    brakingDistance: float
    powerKw: float
    powerToWeight: float
    curve: list[tuple[float, float]] = Field(description="[seconds, km/h] every 0.25 s")


class ProcessResponse(BaseModel):
    buildCode: str
    price: Price
    performance: Performance


class Text(Strict):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class Customer(Text):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    phone: str = Field(min_length=8, max_length=20)


class Detail(Text):
    label: str = Field(max_length=60)
    value: str = Field(max_length=120)


class ReceiptRequest(Strict):
    receiptNumber: str = Field(pattern=r"^[A-Z0-9-]{4,40}$")
    paidAt: datetime
    demo: bool = True
    customer: Customer
    carName: str = Field(max_length=80)
    buildCode: str = Field(max_length=20)
    plan: Literal["booking", "full"]
    method: Detail
    options: list[Detail] = Field(max_length=12)
    priceLines: list[PriceLine] = Field(max_length=12)
    total: float = Field(ge=0)
    paid: float = Field(gt=0)
