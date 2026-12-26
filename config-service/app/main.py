"""Configuration processing service.

Internal only: Express is the sole caller. Express sends the car, the option
catalogue and the visitor's selection; this service validates the selection,
prices it and simulates the performance. It also draws payment receipts as
PDF files. It keeps no state of its own.
"""

import logging
import os
import secrets
from functools import lru_cache

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse, Response

from .pricing import UnknownOption, build_code, price, resolve
from .receipt import render_receipt
from .schemas import Option, Performance, Physics, ProcessRequest, ProcessResponse, ReceiptRequest
from .simulation import simulate

log = logging.getLogger("config-service")
INTERNAL_KEY = os.getenv("INTERNAL_API_KEY", "")
if not INTERNAL_KEY:
    log.warning("INTERNAL_API_KEY is not set: requests are not authenticated. Set it before deploying.")

app = FastAPI(title="Car configuration service", version="1.0.0")


def require_key(x_internal_key: str = Header(default="")) -> None:
    if INTERNAL_KEY and not secrets.compare_digest(x_internal_key.encode(), INTERNAL_KEY.encode()):
        raise HTTPException(status_code=401, detail="Invalid internal key")


@app.exception_handler(UnknownOption)
async def unknown_option(_: Request, exc: UnknownOption) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc), "field": exc.field})


@lru_cache(maxsize=256)
def _simulate_cached(physics_json: str, wheel_json: str) -> Performance:
    return simulate(Physics.model_validate_json(physics_json), Option.model_validate_json(wheel_json))


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "config-service"}


# A plain `def` runs in FastAPI's thread pool, so the simulation never blocks the event loop.
@app.post("/v1/process", response_model=ProcessResponse, dependencies=[Depends(require_key)])
def process(body: ProcessRequest) -> ProcessResponse:
    chosen = resolve(body.options, body.selection)
    return ProcessResponse(
        buildCode=build_code(body.car, body.selection),
        price=price(body.car, chosen),
        performance=_simulate_cached(body.car.physics.model_dump_json(), chosen["wheels"].model_dump_json()),
    )


@app.post("/v1/receipt", dependencies=[Depends(require_key)], response_class=Response)
def receipt(body: ReceiptRequest) -> Response:
    return Response(render_receipt(body), media_type="application/pdf")
