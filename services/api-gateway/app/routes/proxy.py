
import logging
from typing import Optional

import httpx
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from app.core.config import settings

logger = logging.getLogger("gateway.proxy")

router = APIRouter()

_client: Optional[httpx.AsyncClient] = None


# ============================================================
# HTTP HEADERS
# ============================================================

HOP_BY_HOP_HEADERS = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
}


def filter_hop_by_hop_headers(headers):
    """
    Remove hop-by-hop headers and headers explicitly
    listed in the Connection header.
    """

    connection_tokens = {
        token.strip().lower()
        for token in headers.get("connection", "").split(",")
        if token.strip()
    }

    excluded = HOP_BY_HOP_HEADERS | connection_tokens

    return {
        key: value
        for key, value in headers.items()
        if key.lower() not in excluded
    }


# ============================================================
# HTTP CLIENT
# ============================================================

def get_client() -> httpx.AsyncClient:
    global _client

    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.request_timeout),
            follow_redirects=False,
        )

    return _client


async def close_client():
    global _client

    if _client is not None:
        await _client.aclose()
        _client = None


# ============================================================
# GENERIC PROXY
# ============================================================

async def forward(
    request: Request,
    base_url: str,
    target_path: str = "",
) -> Response:
    """
    Forward an HTTP request to a microservice.

    Preserves:
    - HTTP method
    - Query parameters
    - Request body
    - Useful HTTP headers
    - Authorization JWT
    - Upstream HTTP status code
    """

    url = base_url.rstrip("/")

    if target_path:
        url += "/" + target_path.lstrip("/")

    if request.url.query:
        url += "?" + request.url.query

    # Preserve Authorization and other end-to-end headers.
    headers = filter_hop_by_hop_headers(request.headers)

    body = await request.body()

    try:
        upstream = await get_client().request(
            method=request.method,
            url=url,
            content=body,
            headers=headers,
        )

        response_headers = filter_hop_by_hop_headers(
            upstream.headers
        )

        # HTTPX automatically decompresses response content.
        # Remove headers referring to the original compressed body.
        response_headers.pop("content-encoding", None)
        response_headers.pop("content-length", None)

        logger.info(
            "%s %s -> %s [%s]",
            request.method,
            request.url.path,
            url,
            upstream.status_code,
        )

        return Response(
            content=upstream.content,
            status_code=upstream.status_code,
            headers=response_headers,
        )

    except httpx.TimeoutException:
        logger.warning(
            "Timeout from target service: %s",
            url,
        )

        return JSONResponse(
            status_code=504,
            content={
                "detail": "The target service did not respond in time."
            },
        )

    except httpx.RequestError:
        logger.exception(
            "Target service unavailable: %s",
            url,
        )

        return JSONResponse(
            status_code=502,
            content={
                "detail": "Target service unavailable."
            },
        )


# ============================================================
# ROUTE REGISTRATION
# ============================================================

def register_proxy(
    prefix: str,
    base_url: str,
    methods: list[str],
    service_name: str,
    target_prefix: str = "",
):
    """
    Register root and dynamic proxy routes.
    """

    for suffix, route_path in [
        ("root", prefix),
        ("dynamic", f"{prefix}/{{path:path}}"),
    ]:

        for method in methods:

            async def endpoint(
                request: Request,
                path: str = "",
                _base_url: str = base_url,
                _target_prefix: str = target_prefix,
            ):

                target = _target_prefix

                if path:
                    target = (
                        f"{target.rstrip('/')}/{path}"
                        if target
                        else path
                    )

                return await forward(
                    request=request,
                    base_url=_base_url,
                    target_path=target,
                )

            endpoint.__name__ = (
                f"{service_name}_{suffix}_{method.lower()}"
            )

            router.add_api_route(
                route_path,
                endpoint,
                methods=[method],
                name=endpoint.__name__,
            )


# ============================================================
# REST SERVICE
# ============================================================

register_proxy(
    prefix="/rest",
    base_url=settings.rest_url,
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    service_name="rest",
)


# ============================================================
# GRAPHQL SERVICE
# ============================================================

async def graphql_endpoint(request: Request):
    return await forward(
        request=request,
        base_url=settings.graphql_url,
        target_path="graphql",
    )


router.add_api_route(
    "/graphql",
    graphql_endpoint,
    methods=["GET", "POST"],
    name="graphql_proxy",
)


# ============================================================
# SOAP SERVICE
# ============================================================

register_proxy(
    prefix="/soap",
    base_url=settings.soap_url,
    methods=["GET", "POST"],
    service_name="soap",
    target_prefix="ws",
)


# ============================================================
# ORCHESTRATION SERVICE
# ============================================================

register_proxy(
    prefix="/orchestration",
    base_url=settings.orchestrator_url,
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    service_name="orchestration",
)
