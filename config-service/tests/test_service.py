import io
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app import main
from app.receipt import rupees

CATALOGUE = json.loads((Path(__file__).parents[2] / "shared" / "cars.json").read_text())
client = TestClient(main.app)


def payload(car, **changes):
    return {"car": car, "options": CATALOGUE["options"], "selection": {**car["defaults"], **changes}}


def by_id(car_id):
    return next(c for c in CATALOGUE["cars"] if c["id"] == car_id)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


@pytest.mark.parametrize("car", CATALOGUE["cars"], ids=lambda c: c["id"])
def test_process_gives_plausible_figures(car):
    r = client.post("/v1/process", json=payload(car))
    assert r.status_code == 200, r.text
    perf = r.json()["performance"]
    assert 1.8 < perf["zeroToHundred"] < 4
    assert perf["zeroToHundred"] < perf["zeroToTwoHundred"] < perf["quarterMileTime"] + 5
    assert 280 < perf["topSpeed"] < 420
    assert 25 < perf["brakingDistance"] < 40
    speeds = [v for _, v in perf["curve"]]
    assert speeds == sorted(speeds)


def test_price_adds_up():
    car = by_id("noctis-r")
    body = client.post("/v1/process", json=payload(car, paint="copper", wheels="lattice")).json()
    assert body["price"]["total"] == car["basePrice"] + 295000 + 575000


def test_lighter_wheels_are_quicker():
    car = by_id("noctis-r")
    light = client.post("/v1/process", json=payload(car, wheels="lattice")).json()["performance"]
    heavy = client.post("/v1/process", json=payload(car, wheels="monolith")).json()["performance"]
    assert light["zeroToTwoHundred"] <= heavy["zeroToTwoHundred"]
    assert heavy["topSpeed"] >= light["topSpeed"]


def test_unknown_option_is_rejected():
    r = client.post("/v1/process", json=payload(by_id("noctis-r"), paint="nope"))
    assert r.status_code == 422
    assert r.json()["field"] == "paint"


def test_internal_key(monkeypatch):
    monkeypatch.setattr(main, "INTERNAL_KEY", "secret")
    body = payload(by_id("noctis-r"))
    assert client.post("/v1/process", json=body).status_code == 401
    assert client.post("/v1/process", json=body, headers={"X-Internal-Key": "secret"}).status_code == 200


RECEIPT = {
    "receiptNumber": "C3D-20261226-ABC123",
    "paidAt": "2026-12-26T10:05:00Z",
    "demo": True,
    "customer": {"name": "Asha Kulkarni", "email": "asha@example.com", "phone": "+91 98765 43210"},
    "carName": "Noctis R",
    "buildCode": "1A2B3C4D",
    "plan": "booking",
    "method": {"label": "UPI", "value": "demo@upi"},
    "options": [{"label": "Paint", "value": "Copper"}],
    "priceLines": [{"label": "Noctis R", "amount": 42500000}, {"label": "Copper paint", "amount": 295000}],
    "total": 42795000,
    "paid": 500000,
}


@pytest.mark.parametrize("amount, text", [(5, "₹5"), (999, "₹999"), (500000, "₹5,00,000"), (42795000, "₹4,27,95,000")])
def test_indian_number_format(amount, text):
    assert rupees(amount) == text


def test_receipt_pdf():
    r = client.post("/v1/receipt", json=RECEIPT)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    pages = PdfReader(io.BytesIO(r.content)).pages
    assert len(pages) == 1
    text = pages[0].extract_text()
    for expected in ["C3D-20261226-ABC123", "26 December 2026, 03:35 PM IST", "₹5,00,000", "₹4,22,95,000", "Demo receipt"]:
        assert expected in text, expected


def test_receipt_handles_hindi_and_long_names():
    customer = {**RECEIPT["customer"], "name": "यशवंत देशपांडे " * 5}
    assert client.post("/v1/receipt", json={**RECEIPT, "customer": customer}).status_code == 200
