from __future__ import annotations

import argparse
import os


def main() -> None:
    parser = argparse.ArgumentParser(description="Portfolio")
    parser.add_argument(
        "--mode",
        choices=["debug", "production"],
        default=os.environ.get("DEPLOYMENT_TYPE", "debug"),
        help="Run mode (default: debug)",
    )
    args = parser.parse_args()
    os.environ["DEPLOYMENT_TYPE"] = args.mode

    import uvicorn

    uvicorn.run(
        "apps:create_app",
        factory=True,
        host="127.0.0.1",
        port=8000,
        reload=args.mode == "debug",
    )


if __name__ == "__main__":
    main()
