"""Serve the CaptionDude web API (standalone uvicorn runner)."""

import argparse
import os


def main() -> None:
    parser = argparse.ArgumentParser(prog="syncaption-web",
                                     description="Run the CaptionDude web backend.")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    parser.add_argument("--reload", action="store_true")
    args = parser.parse_args()

    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
    )


if __name__ == "__main__":
    main()
