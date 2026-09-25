# print-jobs Specification

## Purpose

Define private, validated print uploads, page counting, pricing, pickup codes and file retention.

> **Archive provenance (2026-09-25)**: created from change `elite-commerce-mvp` (archived at `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`).
> Every requirement below was verified by automated tests on revision `78f79e1`; see that change's `verify-report.md`.

## Requirements

### Requirement: Files SHALL be uploaded through short-lived signed URLs (RF-IMP-01)

`POST /api/v1/print-jobs/uploads` MUST return an `upload_id` and an `upload_url` signed with HMAC and valid for 10 minutes.
Accepted types are PDF, DOCX, JPG and PNG, verified by content signature (magic bytes), not by extension.
Maximum size is 25 MB per file.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Disguised file rejected
- GIVEN a file named `tarea.pdf` whose bytes are an executable
- WHEN it is uploaded
- THEN the API responds 415 `unsupported_media_type`

### Requirement: Pages SHALL be counted and the price estimated (RF-IMP-02, RF-IMP-03)

For PDF the service MUST count pages; JPG and PNG count as 1 page; DOCX pages are `null` and priced at operator validation (`estimated: true`).
Per file the customer sets `copies` (1-99), `page_range` (for example `1-3,5`), `color`, `size` (`carta` | `oficio`) and `duplex`.
Price per file = printed pages x copies x rate(color, size), plus the duplex rate when applicable, using admin-managed print rates.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: PDF priced
- GIVEN a 12-page PDF, range `1-10`, 2 copies, black and white carta at 300 COP
- WHEN the print job is quoted
- THEN the file total is 6000 COP

### Requirement: Print jobs SHALL produce a pickup code (RF-IMP-04, RF-IMP-06)

Creating a print job MUST return the order plus a 4-digit `pickup_code`.
The operator marks `READY_FOR_PICKUP` after printing and `DELIVERED` when the customer shows the code.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Delivery requires the code
- GIVEN an order in `READY_FOR_PICKUP` with pickup code `4821`
- WHEN the operator marks `DELIVERED` with code `1111`
- THEN the API responds 422 `pickup_code_mismatch`

### Requirement: Files SHALL expire (RF-IMP-07, RNF-05)

Files MUST be deleted from storage N days after upload (default 7, configurable) and the file row MUST keep only metadata.
Download URLs for the agent MUST be signed and expire in 5 minutes.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Purge
- GIVEN a file uploaded 8 days ago with retention 7
- WHEN the retention sweep runs
- THEN the stored bytes are removed and `purged_at` is set
