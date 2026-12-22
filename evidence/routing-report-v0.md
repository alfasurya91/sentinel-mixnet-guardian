# Routing Report v0 (generated, real run data only)

Generated: 2026-12-22T04:28:09.239Z

| Flow | Transport | Mixnet success | Mixnet latency ms (min/p50/p95/max) | Baseline clearnet |
|------|-----------|----------------|-------------------------------------|-------------------|
| F1-echo | mixnet (guardedFetch, fail-closed) | 5/5 | 855/954/1128/1128 (n=5) | 904 ms, HTTP 200 |
| F2-eth_call | mixnet (guardedFetch, fail-closed) | 5/5 | 643/670/7488/7488 (n=5) | 546 ms, HTTP 200 |
| F3-sourcify | mixnet (guardedFetch, fail-closed) | 5/5 | 585/901/13008/13008 (n=5) | 714 ms, HTTP 200 |
| F4-price | mixnet (guardedFetch, fail-closed) | 5/5 | 749/789/9114/9114 (n=5) | 1003 ms, HTTP 200 |

Stability: 20/20, setup 12302 ms
Pipelines: day2-pipeline-65J9UgWSxR9W3dx8nfK7HPdP4jDtKxZLAW78uv2q8sbZ.json ok=true ipDiffers=true byteIdentical=true; day2-pipeline-9Lf7mj1iHMiV72anBpJEkEaTkXLKJeHC9Ex9fV5ZJu81.json ok=true ipDiffers=true byteIdentical=true; day2-pipeline-A66AJnqH9tDNm5BMsWP9aEGFowcMZB6aRgsU4jH37DRK.json ok=true ipDiffers=true byteIdentical=true
Fail-closed counts: {"mixnet":3,"baselineClearnet":1,"productClearnet":0,"blocked":1}

Sources: {"flows":"day2-flows.json","stability":"day2-stability.json","failclosed":"day2-failclosed.json","baseline":"day2-baseline-clearnet.json","pipelines":["day2-pipeline-65J9UgWSxR9W3dx8nfK7HPdP4jDtKxZLAW78uv2q8sbZ.json","day2-pipeline-9Lf7mj1iHMiV72anBpJEkEaTkXLKJeHC9Ex9fV5ZJu81.json","day2-pipeline-A66AJnqH9tDNm5BMsWP9aEGFowcMZB6aRgsU4jH37DRK.json"]}
