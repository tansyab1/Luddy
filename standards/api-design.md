# API Design Standard

Applies to HTTP APIs the app exposes (REST by default; GraphQL/gRPC allowed via ADR).

## 1. Contract first

- Define the contract (OpenAPI 3.1 / GraphQL SDL / protobuf) in the specification stage, before implementation.
- The contract is versioned in the repo and is the source for generated clients/types and contract tests.

## 2. Resource design (REST)

- Plural nouns, kebab-case paths: `/v1/invoices`, `/v1/invoices/{invoiceId}/line-items`.
- Methods: `GET` (safe), `POST` (create/action), `PUT` (replace), `PATCH` (partial), `DELETE`. Idempotency for `PUT`/`DELETE`; `Idempotency-Key` header for non-idempotent `POST`s that create money/side effects.
- JSON fields in camelCase; timestamps ISO 8601 UTC; money as integer minor units + currency code; IDs opaque strings.

## 3. Response envelope

```json
{ "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 143 } }
```

Errors use RFC 9457 Problem Details:

```json
{ "type": "https://example.com/errors/validation", "title": "Validation failed",
  "status": 422, "detail": "email is invalid", "errors": [{ "field": "email", "code": "invalid_format" }] }
```

## 4. Status codes

`200` OK · `201` Created (+ `Location`) · `204` No Content · `400` malformed · `401` unauthenticated · `403` forbidden · `404` not found · `409` conflict · `422` validation · `429` rate limited (+ `Retry-After`) · `5xx` server errors (never leak internals).

## 5. Collections

- Cursor pagination for large/real-time sets (`?cursor=…&limit=…`), offset for small admin lists. Enforce a max `limit`.
- Filtering `?status=paid`, sorting `?sort=-createdAt`, sparse fields `?fields=id,total` where useful.

## 6. Versioning & evolution

- URL major version (`/v1`). Additive changes are non-breaking; removing/renaming fields or changing semantics requires a new major version and a deprecation period with `Deprecation`/`Sunset` headers.

## 7. Security & operations

- AuthN on every non-public endpoint; authZ at resource level (see [security.md](security.md)).
- Rate limits per client; request size limits; timeouts.
- Correlation ID (`X-Request-Id`) accepted/generated and logged.
- Health endpoints: `/healthz` (liveness), `/readyz` (readiness, checks dependencies).

## 8. Testing

- Contract tests validate responses against the schema.
- Integration tests for each endpoint: success, validation error, unauthorised, forbidden, not found.
