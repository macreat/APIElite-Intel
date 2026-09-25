# tests/e2e

Playwright journeys against the running stack, the way a customer and an operator use it.

| Journey | Proves |
|---|---|
| Top-up | Phone validation with `+57`, the order reaches the agent (it shows "En preparación" without staff action), staff closes it, tracking says "Recarga exitosa." |
| Print | A 12-page PDF is counted, priced at $6.000 for 10 pages x 2 copies, and delivered only with its pickup code |
| Catalog | Search, product, cart and a pickup order with a code |

Every journey runs at 390 px (phone) and 1366 px (desktop), fails on any browser console error, and checks for horizontal scroll.

```bash
docker compose --profile agent up -d --build
python -m venv tests/e2e/.venv && tests/e2e/.venv/bin/pip install -r tests/e2e/requirements.txt
tests/e2e/.venv/bin/playwright install chromium   # once
tests/e2e/.venv/bin/python -m pytest -q tests/e2e
```

`E2E_BASE_URL` changes the target, `CHROMIUM_PATH` points at an existing browser, and `E2E_SCREENSHOTS=<dir>` saves a screenshot per step.
