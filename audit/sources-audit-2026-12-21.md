# Sources audit 2026-12-21T00:10:34Z

## Find a Tender, live: releases updated 2026-12-13T00:10:34Z to 2026-12-20T00:10:34Z
Pages read: 28.

| notice type | live releases | our stage | construction | stored | missing examples |
|---|---|---|---|---|---|
| UK1 | 22 | planning 22 | 4 | 4 |  |
| UK2 | 199 | planning 199 | 38 | 38 |  |
| UK3 | 39 | planning 39 | 11 | 11 |  |
| UK4 | 525 | tender 525 | 201 | 201 |  |
| UK5 | 96 | award 96 | 14 | 14 |  |
| UK6 | 446 | award 446 | 101 | 101 |  |
| UK7 | 1024 | award 1024 | 248 | 248 |  |
| UK9 | 8 | other 8 | 0 | 0 |  |
| UK10 | 17 | other 17 | 0 | 0 |  |
| UK11 | 11 | other 11 | 0 | 0 |  |
| UK12 | 34 | other 34 | 0 | 0 |  |
| UK13 | 1 | tender 1 | 0 | 0 |  |
| UK14 | 3 | other 3 | 0 | 0 |  |
| UK15 | 19 | other 19 | 0 | 0 |  |
| UK16 | 1 | other 1 | 0 | 0 |  |
| old rules: award+contract | 211 | award 211 | 29 | 29 |  |
| old rules: awardUpdate+contractUpdate | 12 | award 12 | 1 | 1 |  |
| old rules: planning | 23 | planning 23 | 2 | 2 |  |
| old rules: tender | 46 | tender 46 | 15 | 15 |  |
| old rules: tenderUpdate | 25 | tender 25 | 3 | 3 |  |

"other" = never stored (UK9-UK12, UK14-UK17: not a tender, award or plan). Stored = the state holds a row of that procurement (ocid) at that stage.

## The stored state

| source, stage, notice type | rows |
|---|---|
| cf, award, - | 19229 |
| cf, tender, - | 85 |
| fts, award, - | 4065 |
| fts, award, UK5 | 157 |
| fts, award, UK6 | 2272 |
| fts, award, UK7 | 7310 |
| fts, planning, - | 1240 |
| fts, tender, - | 1034 |
| pcs, award, type 103 | 318 |
| pcs, award, type 104 | 67 |
| pcs, award, type 15 | 11 |
| pcs, award, type 25 | 1 |
| pcs, award, type 3 | 168 |
| pcs, award, type 6 | 2 |
| pcs, planning, - | 237 |
| pcs, tender, - | 78 |

Award rows with an estimate: cf no: 3007, cf yes: 16222, fts no: 13551, fts yes: 253, pcs no: 547, pcs yes: 20
UK5 rows (direct award announced, status pending): 1548
UK5/UK6/UK7 rows of one award not yet merged: 1 (the next daily run merges them)
Text that looks like an email address or phone number: 0 

## Public Contracts Scotland, 2026-11 (TLS: shipped intermediates or a full chain)

| notice type | answer | releases | construction |
|---|---|---|---|
| 1 | ok | 33 | 10 |
| 2 | ok | 87 | 28 |
| 3 | ok | 99 | 24 |
| 4 | ok | 1 | 0 |
| 5 | ok | 0 | 0 |
| 6 | ok | 1 | 1 |
| 15 | ok | 22 | 3 |
| 21 | ok | 18 | 0 |
| 22 | ok | 0 | 0 |
| 24 | ok | 1 | 0 |
| 25 | ok | 0 | 0 |
| 101 | ok | 29 | 15 |
| 102 | ok | 121 | 55 |
| 103 | ok | 318 | 74 |
| 104 | ok | 65 | 11 |

## Sell2Wales, 2026-11 (TLS: shipped intermediates or a full chain)

| notice type | answer | releases | construction |
|---|---|---|---|
| 1 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=1&outputType=0 |  |  |
| 2 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=2&outputType=0 |  |  |
| 3 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=3&outputType=0 |  |  |
| 4 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=4&outputType=0 |  |  |
| 5 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=5&outputType=0 |  |  |
| 6 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=6&outputType=0 |  |  |
| 15 | ok | 0 | 0 |
| 21 | ok | 0 | 0 |
| 22 | ok | 0 | 0 |
| 24 | ok | 0 | 0 |
| 25 | ok | 0 | 0 |
| 51 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=51&outputType=0 |  |  |
| 52 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=52&outputType=0 |  |  |
| 53 | HTTP 500 for https://api.sell2wales.gov.wales/v1/Notices?dateFrom=11-2026&noticeType=53&outputType=0 |  |  |
| 54 | ok | 0 | 0 |
| 55 | ok | 0 | 0 |
| 56 | ok | 0 | 0 |

Sell2Wales bulk download page (https://www.sell2wales.gov.wales/Notice/Download/Download.aspx): did not open: HTTPError: HTTP Error 403: Forbidden: Access is denied.

