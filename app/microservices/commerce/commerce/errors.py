"""Uniform error envelope: {"error": {"code", "message", "field"}}."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(Exception):
    def __init__(self, code: str, status_code: int, message: str, field: str | None = None):
        self.code = code
        self.status_code = status_code
        self.message = message
        self.field = field
        super().__init__(message)

    def to_body(self) -> dict:
        return {"error": {"code": self.code, "message": self.message, "field": self.field}}


async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content=exc.to_body())


async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict) and "error" in detail:
        return JSONResponse(status_code=exc.status_code, content=detail)
    code = {401: "unauthorized", 403: "forbidden", 404: "not_found"}.get(
        exc.status_code, "http_error"
    )
    body = {"error": {"code": code, "message": str(detail), "field": None}}
    return JSONResponse(status_code=exc.status_code, content=body)


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    field = None
    if errors:
        loc = errors[0].get("loc", ())
        # loc looks like ("body", "phone") or ("query", "page")
        parts = [str(p) for p in loc if p not in ("body", "query", "path")]
        field = parts[-1] if parts else None
    body = {
        "error": {
            "code": "validation_error",
            "message": "Invalid request.",
            "field": field,
        }
    }
    return JSONResponse(status_code=422, content=body)


async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """Any bug still answers in the error envelope, so pages can show a message instead of
    failing to parse a plain-text "Internal Server Error". Starlette logs the traceback."""
    body = {
        "error": {
            "code": "internal_error",
            "message": "Tuvimos un problema de nuestro lado. Intenta de nuevo en un momento.",
            "field": None,
        }
    }
    return JSONResponse(status_code=500, content=body)


def register_error_handlers(app) -> None:
    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(Exception, unexpected_error_handler)
