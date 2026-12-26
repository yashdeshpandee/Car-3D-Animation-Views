import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main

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
    assert body["price"]["total"] == car["basePrice"] + 3400 + 6800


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
