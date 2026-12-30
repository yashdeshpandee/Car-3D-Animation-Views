"""The browser's offline estimate must agree with this service."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from app.schemas import Option, Physics
from app.simulation import simulate

ROOT = Path(__file__).parents[2]
CATALOGUE = json.loads((ROOT / "shared" / "cars.json").read_text())


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is not installed")
def test_browser_estimate_matches():
    script = f"""
      import {{ simulate }} from {json.dumps((ROOT / 'frontend/src/lib/estimate.js').as_uri())};
      import fs from 'node:fs';
      const c = JSON.parse(fs.readFileSync({json.dumps(str(ROOT / 'shared/cars.json'))}));
      console.log(JSON.stringify(c.cars.map((car) => c.options.wheels.map((w) => simulate(car.physics, w)))));
    """
    out = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True, check=True)
    browser = json.loads(out.stdout)
    for car, results in zip(CATALOGUE["cars"], browser):
        for wheel, js in zip(CATALOGUE["options"]["wheels"], results):
            py = simulate(Physics(**car["physics"]), Option(**wheel)).model_dump()
            for key in py.keys() - {"curve"}:
                if py[key] is None:  # e.g. 0-200 km/h for a car that never reaches 200
                    assert js[key] is None, key
                    continue
                assert js[key] == pytest.approx(py[key], abs=0.11 if key == "brakingDistance" else 1.01 if py[key] > 50 else 0.011), key
            for a, b in zip(js["curve"], py["curve"], strict=True):
                assert a == pytest.approx(list(b), abs=0.11)
