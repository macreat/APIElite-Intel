# data

Seeds loaded once, when their tables are empty.

| File | Content | Source |
|---|---|---|
| `seed_catalog.json` | 139 products in 6 categories | Elite Intel `PRECIOS_PRODUCTOS_PAPELERIA.xlsx`, column `VALOR / LOCAL` (invoice cost and margin are not exported) |
| `seed_topups.json` | Claro, Movistar, Tigo, WOM and 7 plans each | Reference values, marked `reference: true` |
| `seed_print_rates.json` | Black and white, color, carta, oficio, duplex surcharge | Reference values, marked `reference: true` |

Product names keep the spelling of the source spreadsheet; fixing them is a data edit from the admin console, not a code change.
