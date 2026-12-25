# Mandren production launch

Production origin: https://mandren.com.

The public site includes privacy and browser-storage pages. The sales form saves inquiries to the Platform Admin queue. Password recovery uses SMTP under the production profile. Tenant creation is handled by the platform administrator in production.

## Before publishing

- Confirm the legal operator’s name, address, monitored privacy contact and launch markets. Set `VITE_LEGAL_BUSINESS_NAME`, `VITE_LEGAL_ADDRESS` and `VITE_PRIVACY_EMAIL` before building the frontend. The current privacy text is based on the application code and needs approval against the live service’s providers, purposes and legal bases, retention, processing locations, transfers and user-rights workflow. [GDPR Article 13](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32016R0679) · [India DPDP Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)
- Approve the customer agreement and any required data processing agreement. Set `VITE_TERMS_URL` to the approved public terms URL when available. Decide who responds to privacy requests and monitors the Platform Admin sales queue. Set and test a deletion schedule for inquiries, logs, workspace data and backups.
- Review the production domain in a clean browser for `Set-Cookie`, site storage and outbound requests. Mandren’s source has no analytics or advertising integration. If the hosting edge adds storage or scripts, document their purpose and duration and add prior consent wherever required. [ICO storage and access guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/)

## Build and configure

Build with Node 22.12 or newer and Java 21.

```sh
npm ci
npm run build
(cd backend && ./gradlew bootJar)
```

Serve `dist/` with the frontend host. Run the executable JAR from `backend/build/libs/` as a dedicated service user with the settings below supplied through your host’s secret manager. Use a clean production PostgreSQL database or a verified migration of an authorized production database. The `prod` profile runs Flyway and skips development users and example data.

For local Spring development, `./gradlew bootRun` defaults to `dev`. Set `SPRING_PROFILES_ACTIVE=dev` when launching locally from an IDE.

| Setting | Production value |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `PUBLIC_ORIGIN` | `https://mandren.com` (include a nonstandard port only when used) |
| `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | Production PostgreSQL JDBC URL and dedicated credentials |
| `JWT_SECRET` | Newly generated Base64-encoded signing secret of at least 32 random bytes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | Authenticated SMTP with STARTTLS, normally port 587, and a verified sender |
| `STORAGE_LOCAL_DIR` | Persistent writable document directory for a single backend instance |
| `STORAGE_MODE`, `STORAGE_PROVIDER`, `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | Existing S3-compatible settings for shared storage across backend instances |
| `GSP_SECRET_KEY` | Production credential storage key if GST provider integration is enabled |

For the first startup only, run one backend instance with `BOOTSTRAP_PLATFORM_ADMIN=true`, `PLATFORM_ADMIN_EMAIL` and a unique `PLATFORM_ADMIN_PASSWORD` from the secret manager. Once the administrator is created, remove those settings, restart, and enroll the administrator in two-factor authentication. Create customer workspaces through the Platform Admin console.

Use `deploy/nginx.conf.example` for a same-host reverse proxy, or apply equivalent rules in the hosting platform. Set the production domain and certificate paths, route `/api/` to Spring, and serve `index.html` for frontend routes. Keep Spring and Actuator private. The example applies request limits to sign-in, recovery and inquiries. When a load balancer is in front of Nginx, configure its trusted client-IP forwarding before enabling the limits. Add the exact S3 origin to the relevant content-security-policy directives and configure bucket CORS if browser uploads use S3. Keep old hashed assets available during rollout to serve tabs that are already open. [Nginx request limits](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) · [OWASP HTTP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)

## Verify in staging

- Validate the reverse-proxy configuration, HTTPS redirects, certificates, private readiness endpoint at `/actuator/health/readiness`, and direct loads of `/privacy`, `/cookies`, `/contact-sales` and `/platform/quality`.
- Submit a test inquiry and confirm it appears once in Platform Admin. Verify validation, temporary API failure, and request limiting. Exercise sign-in, recovery email delivery, reset-link expiry, second use of a reset link, and two-factor authentication.
- Verify users from separate workspaces see only their own records and attachments. Test file upload and download, and check the kiosk while online, offline and after reconnecting.
- Enable alerts for availability, application errors, email failures and storage capacity. Back up PostgreSQL and documents, test restoring a backup, and agree on a rollback plan before applying production migrations.
