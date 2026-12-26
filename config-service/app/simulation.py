"""Straight-line vehicle simulation.

A point-mass car is stepped forward 10 ms at a time. Drive force is the lower
of what the powertrain can deliver in the current gear and what the driven
tyres can hold, including weight transfer and downforce.

frontend/src/lib/estimate.js is a line-by-line port used when the API is
offline. Change both together; tests/test_parity.py compares them.
"""

from math import pi

from .schemas import Option, Performance, Physics

G = 9.81
AIR = 1.2
ROLLING = 0.012
DT = 0.01
SAMPLE_EVERY = 25  # steps between curve points
MAX_STEPS = 6000  # 60 s
CURVE_POINTS = 81  # 20 s
ROTATING_MASS_FACTOR = 1.6


def interpolate(curve: list[tuple[float, float]], x: float) -> float:
    if x <= curve[0][0]:
        return curve[0][1]
    for (x0, y0), (x1, y1) in zip(curve, curve[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return curve[-1][1]


def simulate(p: Physics, wheel: Option) -> Performance:
    mass = p.massKg + wheel.massDeltaKg
    inertia_mass = p.massKg * 1.04 + wheel.massDeltaKg * ROTATING_MASS_FACTOR
    cda = (p.dragCoefficient + wheel.dragDelta) * p.frontalArea
    share = {"rear": p.rearWeight, "front": 1 - p.rearWeight, "all": 1.0}[p.driven]
    transfer = {"rear": 1, "front": -1, "all": 0}[p.driven] * p.cgHeight / p.wheelbase
    rev_limit_speed = p.redline * 2 * pi / 60 / (p.gears[-1] * p.finalDrive) * p.tyreRadius

    v = x = top = 0.0
    gear = 0
    shift_left = 0.0
    t100 = t200 = quarter_t = quarter_v = None
    curve: list[tuple[float, float]] = [(0.0, 0.0)]

    for step in range(1, MAX_STEPS + 1):
        rpm = v / p.tyreRadius * p.gears[gear] * p.finalDrive * 60 / (2 * pi)
        if rpm >= p.redline and gear < len(p.gears) - 1:
            gear += 1
            shift_left = p.shiftTime
            rpm = v / p.tyreRadius * p.gears[gear] * p.finalDrive * 60 / (2 * pi)

        q = 0.5 * AIR * v * v
        downforce = -q * p.liftArea
        if shift_left > 0:
            engine = 0.0
            shift_left -= DT
        else:
            torque = interpolate(p.torqueCurve, max(rpm, p.launchRpm if gear == 0 else 0))
            engine = torque * p.gears[gear] * p.finalDrive * p.efficiency / p.tyreRadius
        limit = p.grip * share * (mass * G + downforce) / (1 - p.grip * transfer)
        drive = min(engine, limit)
        resist = q * cda + ROLLING * (mass * G + downforce)
        a = (drive - resist) / inertia_mass

        v = min(max(0.0, v + a * DT), rev_limit_speed)
        x += v * DT
        t = step * DT
        kph = v * 3.6
        top = max(top, kph)
        if t100 is None and kph >= 100:
            t100 = t
        if t200 is None and kph >= 200:
            t200 = t
        if quarter_t is None and x >= 402.336:
            quarter_t, quarter_v = t, kph
        if step % SAMPLE_EVERY == 0 and len(curve) < CURVE_POINTS:
            curve.append((round(t, 2), round(kph, 1)))

    # Braking from 100 km/h, downforce included
    bv, bx = 100 / 3.6, 0.0
    while bv > 0:
        q = 0.5 * AIR * bv * bv
        a = (p.brakeGrip * (mass * G - q * p.liftArea) + q * cda) / inertia_mass
        bv -= a * DT
        bx += max(bv, 0) * DT

    power = max(torque * rpm * 2 * pi / 60 / 1000 for rpm, torque in p.torqueCurve)
    return Performance(
        zeroToHundred=_r(t100, 2),
        zeroToTwoHundred=_r(t200, 2),
        quarterMileTime=_r(quarter_t, 2),
        quarterMileSpeed=_r(quarter_v, 0),
        topSpeed=round(top),
        brakingDistance=round(bx, 1),
        powerKw=round(power),
        powerToWeight=round(power / mass * 1000),
        curve=curve,
    )


def _r(value: float | None, digits: int) -> float | None:
    return None if value is None else round(value, digits)
