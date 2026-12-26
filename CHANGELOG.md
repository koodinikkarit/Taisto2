# Changelog

## [Unreleased]

## [0.1.43] - 2026-12-26

- Backup history now lists archive members and the files created by `--restore-runtime` separately. Migration 18 preserves older receipts without inferring their optional files.

## [0.1.42] - 2026-12-26

### Backup and recovery
- Migration 17 keeps the last 100 backup receipts. Administrators can review the latest 30 with SHA-256, file size, app and schema versions, trigger, audit count and Drive link where available.
- Encrypted recovery bundles now include configured runtime and Drive credentials plus the latest 200 audit summaries. The full audit log stays in SQLite. Recovery verifies database integrity and supports an expected archive SHA-256. Extract runtime credentials only with `--restore-runtime`.
- `npm run backup` saves a verified encrypted local copy and uploads it to the configured Drive folder. The Docker updater requires a successful pre-update backup for existing installations and creates a second backup after the health check.

## [0.1.40–0.1.41]

### Changed
- Weekly timers now run once at the configured local time on the selected weekdays. Editing, disabling or deleting a timer cancels the previous schedule.
- Web lists and selectors now use natural Finnish alphabetical order with per-user priorities and a reset option. Source priorities apply across views. Physical matrix axes and chronological logs are unchanged. SQLite migration 16 carries existing diagram preferences forward.
- Diagram lists now support per-user ordering by mouse, touch and keyboard. The home and settings views share the same order. Signed-in accounts keep it in SQLite; guests keep it in their browser.
- Diagram settings show display previews and a cancellable creation form. Output groups now show the current source, the selected source and how many displays match it in aligned rows.

### Security
- Startup now requires a database administrator or `TAISTO_PASSWORD`. Userless installations can explicitly opt in with `TAISTO_ALLOW_ANONYMOUS=true`. Restore permissions are separate.
- Automatically encrypt existing and new REST API keys and Telegram bot tokens in SQLite, and API keys in JSON exports. Keep a separate copy of the original Taisto credential key for JSON exports and database-only backups with encrypted credentials.
- Docker and Helm now run as a non-root user (default 1001:1001). Check volume ownership before upgrading. The updater checks mount access before stopping the old container and defaults to 90 days of audit history; export `TAISTO_AUDIT_RETENTION_DAYS=0` to keep older entries.
- Replaced the legacy node-schedule dependency, updated the application and Companion lockfiles, excluded local backups and secrets from Git and Docker build contexts, and added release checks for security regressions and high-severity npm advisories.
- Updated audited npm dependencies and switched the Companion build to supported Node 22 tooling. Companion now supports HTTPS and rejects REST redirects.
- Require operator authorization for raw matrix controls on authenticated installations while retaining device- and input-scoped public diagram switching.
- Require an administrator to bootstrap accounts and to manage or run Telegram; bound GraphQL query work and storage for repeated anonymous audit denials.
- Serve API documentation scripts locally, remove unused CDN JavaScript from application pages, and verify Kubernetes API certificates in the legacy deployment script.

### Added
- Manual and nightly Drive backups now bundle SQLite and the Taisto credential key (including `TAISTO_SECRET_KEY_FILE`) in a single encrypted `.tar.age` or `.tar.enc` archive when a key exists. Backups stop if encrypted credentials cannot be verified. The restore tool recovers `taisto-secrets.key` beside the database without overwriting existing files. Database-only `.sqlite.age` and `.sqlite.enc` backups remain supported.
- Drive backups can now use a public age recipient (`BACKUP_AGE_RECIPIENT_FILE`). Keep the private identity off the server for recovery with `--identity`. AES-256-GCM backups still restore with `--key`. The Drive settings page shows which format is configured for new backups.
- The Projector page (`/projector`) now shows power and active input without sign-in via the read-only `GET /projector/public-status` endpoint. Full status and control commands still require authentication or a suitably scoped API key. Only admins can configure the device. Control commands are audited.
- Added encrypted Google Drive backups of the full SQLite database with manual and daily runs, admin status, and an offline restore tool.
- Telegram audit notifications show the actor and source IP when known. For Telegram commands, the audit log identifies the sender and indicates that Telegram does not provide their IP.
- Admins can give each allowed Telegram ID an optional display name for future audit entries and notifications.
- Added an optional Telegram bot for allowlisted private-message control of default states and display groups, plus configurable audit notifications.
- Added a Chrome extension for browsing diagrams, viewing display inputs, and switching sources. Tagged releases include an installable unpacked ZIP.
- Added the official Taisto logo, an animated GIF, and retained the logo design alternatives.
- Added a documented Docker update script that pulls the selected image and safely recreates the production container with its persistent database mount.
- Diagram display cards now show the matrix output port number before the display device name.
- Added SQLite-backed user management with securely hashed passwords and `admin` and `user` roles.
- Added an admin-only user management page, persistent signed sessions, sign-out controls, and user-aware navigation.
- Added environment-credential bootstrap behavior when the database has no users while preserving the existing anonymous mode when no authentication is configured.
- The final database admin can no longer be removed or demoted unless an environment admin credential is configured; that credential becomes the fallback whenever no database admin remains.
- Added a versioned SQL schema snapshot for inspecting or initializing the complete SQLite database structure.
- Added server-side authorization for Settings routes and configuration-changing GraphQL mutations.
- User management cards now show local-time sign-in history, sign-in count, last IP address, creation time, update time, and clearer role indicators.
- The main navigation now shows a sign-in link for anonymous visitors whenever authentication is configured and returns them to the current page after sign-in.
- Audit logs can now be filtered server-side by free text, action, result, actor type, and local-time date range.
- Anonymous-capable REST, GraphQL, and WebSocket actions are now attributed to the signed-in user when a valid UI session is present; explicit API-key requests remain attributed to the key.
- Output-group displays can now be edited after a group has been created.
- Companion's Set video connection action now shows matrix, port number, and configured names in its output and input choices.
- Companion can now display the currently connected matrix input number and name as button text for a selected output.
- Companion's Video connection active feedback now shows matrix, port number, and configured names in its output and input choices.

### Fixed
- The Matrices page keeps the current connection status while open and resynchronizes after the browser reconnects. A real device disconnect is retried without reloading the page.
- Fixed GraphQL authorization and audit handling for fragments, comments and named operations.
- Reject malformed Socket.IO command arguments without crashing the server.
- Preserve user authentication in new JSON backups and require the environment password where needed on restore.
- Revoke sessions on logout or password changes, and throttle expensive login and Basic authentication requests.
- Creating the first database user now starts an admin session immediately instead of returning the sign-in page to the user-management JSON request.
- Companion releases now declare their bundled host API version instead of requiring `@companion-module/base` from the installation directory.
- Projector input feedbacks are registered as feedbacks instead of invalid actions, preventing the Companion instance from entering a restart loop.
- Companion's bundled CommonJS entrypoint is now executed as CommonJS under Node 22 instead of crashing with `require is not defined`.

## [0.1.39] - 2026-12-11

### Changed
- Refreshed the navigation, sign-in page and control panels. The new amber 3 × 3 T logo appears in Taisto and the Chrome popup, with a matching browser tab icon.
- Diagram previews show the display count and up to three display names. Each display card separates the output number and name from the active input and the source selector. A single query now loads the diagram and its controls.
- Promode shows Video, KVM or Video + KVM in connected matrix cells alongside the colour coding. The matrix selector, view switch and refresh button share one toolbar.
- Default states show the target matrix name. Matrix settings separate the device link, connection status and removal button.
- Grouped Settings into Devices and controls, Administration and Integrations. On small screens the current section opens a collapsible menu. The build identifier now sits in the page footer.
- Expanded the Finnish and English operator guides and documented how to run the demo with a separate database.

## [0.1.38] - 2026-12-05

### Added
- Restyled Taisto and its Chrome popup after the Turun Helluntaiseurakunta site: white navigation, amber accents, warm neutral surfaces and locally served web fonts for the main app.
- Added output-group and projector controls to the Chrome extension. The top bar shows connection status, diagram cards separate reported and selected sources, and projector controls reflect the permissions assigned to the key.

### Security
- Enforce per-operation API key permissions for matrix and projector control. Migrate existing keys with all integration permissions; new keys start with none. REST configuration writes now require administrator authentication and cannot use API keys or temporary anonymous access.

## [0.1.32] - 2026-11-23
### Fixed
- Updated all Docker release workflow actions to versions that run on Node.js 24, removing the Node.js 20 deprecation warning from future release runs.

## [0.1.30] - 2026-11-16
### Changed
- Refreshed the shared application theme, navigation, sign-in page, diagram display cards, and default-state list with responsive layouts.

## [0.1.21] - 2026-08-16
### Fixed
- Dependency safety validation now uses the committed lockfile directly and no longer regenerates platform-specific lockfile entries on Linux runners.

## [0.1.20] - 2026-08-16
### Fixed
- Docker release builds now synchronize the application version before validating the dependency lockfile.

## [0.1.19] - 2026-08-16
### Added
- Added an output-group REST status endpoint and Companion feedback that becomes active only after every output in the group has switched to the selected input.
- Added a read-only Output groups page to the main navigation for running configured groups without exposing editing controls.
- Output groups can now allow every matrix input or restrict execution to inputs selected in Settings.
- The Output groups settings page and its Settings navigation entries now follow the selected Finnish or English language.
- Output group cards now list their outputs individually, show the selected input explicitly, and use clearer active, inactive, and pending status indicators.
- Output group cards always show the currently active input without requiring a target input selection, including mixed and unknown output states.
- The Output group Execute button now has a two-second per-group UI cooldown to prevent accidental repeated commands.
- Default state Execute buttons now use the same two-second per-state UI cooldown.

## [0.1.18] - 2026-08-12
### Fixed
- Protected Promode and Settings content now waits for browser-side session validation before rendering, including navigation without a full page reload.
- Open protected pages now revalidate the session periodically and return to login when the session expires.
- Audit log entries now use a responsive card layout that does not require horizontal scrolling on narrow screens.

## [0.1.17] - 2026-08-12
### Changed
- Tag builds now assign the GHCR `latest` tag only to the newest stable semantic version and create a GitHub Release with the Companion ZIP attached.

## [0.1.16] - 2026-08-11
### Added
- Added normalized SQLite persistence with schema migrations, transactions, foreign keys, and WAL journaling.
- Added automatic one-time migration from `database/database.json`, including a timestamped JSON backup.
- Added commands for explicit JSON-to-SQLite migration and SQLite-to-JSON export.

### Changed
- Application data, output groups, and REST API keys are now persisted in `database/taisto.sqlite`.
- REST API keys remain stored in plaintext so they can be viewed again in Settings.
- npm dependency resolution now requires releases to be at least seven days old and disables dependency install scripts.
- GitHub Actions verifies the dependency lock against the npm safety policy before building a release image.
- The Companion module can execute output groups, load group/input choices from Taisto, and authenticate mutations with a REST API key.
- The tag-triggered GitHub Actions release builds the Companion module, uploads its ZIP as a workflow artifact, and includes the same download on the Help page inside the Docker image.
- SQLite-backed audit logging now records REST changes, GraphQL mutations, API-key administration, login attempts, and WebSocket video/KVM commands without storing credentials. Retention is time-based, configured with `TAISTO_AUDIT_RETENTION_DAYS`, and defaults to 90 days.

## [0.1.15] - 2026-08-09
### Fixed
- Fixed route parameter handling in diagram, matrix, and default-state detail views, preventing blank pages when opening an item by name.

## [0.1.14] - 2026-08-09
### Fixed
- Fixed every GraphQL list to return database records rather than Immutable Map key-value pairs.
- Fixed diagrams, diagram screens, default states, weekly timers, matrix ports, and their nested lists so existing database content appears in the interface.

## [0.1.13] - 2026-08-09
### Fixed
- Added JSON request-body parsing for GraphQL POST requests, restoring data loading in the browser interface.

## [0.1.12] - 2026-08-09
### Fixed
- Matrix list queries now return Map values rather than key-value tuples.

## [0.1.11] - 2026-08-09
### Fixed
- Matrix GraphQL list queries now convert Immutable Maps to arrays before returning them to GraphQL.

## [0.1.10] - 2026-08-09
### Fixed
- GraphQL resolvers now support both legacy plain-object database records and Immutable records.

## [0.1.9] - 2026-08-09
### Fixed
- Docker build now includes `CHANGELOG.md`, allowing the embedded Help-page changelog to compile.

## [0.1.8] - 2026-08-09
### Fixed
- GraphQL now resolves Immutable Matrix, ConPort and CpuPort records correctly instead of returning `null` fields.
- Matrix names and port data from existing `database.json` files are displayed correctly.

## [0.1.7] - 2026-08-09
### Added
- React 18 and modern Apollo Client runtime.
- Finnish and English interface language selection.
- Markdown-based Help page with source and release links.
- Visible application version and unique GitHub Actions build identifier.
- Web login page for optional Promode and Settings password protection.

### Changed
- Docker images are built and published only from `v*` Git tags.
- Docker build embeds the release version, build identifier, and Help content.
- Promode route handling and Finnish character encoding were fixed.

## [2026-02-04]
### Added
- `GET /rest/con-ports/{id}/video-connection` for fetching the last known video-connection state.
- In-memory tracking of video and KWM connection states to back REST status queries.
- Bitfocus Companion quick-start documentation in `README.md` and `REST_API.md` (includes polling guidance, performance note, and compatibility).
- Companion module skeleton for Taisto REST control and red active feedback in `companion-module-taisto/`, plus a disconnect action.
- Companion module structure aligned with the template (`companion/manifest.json`, `companion/HELP.md`, `main.js`, `src/`).
- Companion module polling now logs per-port errors and only marks connection failure after 3 consecutive poll errors.
- Companion module adds projector power action and power-on feedback with REST polling.
- Companion module adds discrete projector power on/off actions with configurable codes.
- Companion module adds projector quick command presets for inputs and common controls.
- Companion module adds projector poll interval configuration.
- Companion module adds projector input feedback based on `current_input`.
- Companion module adds current input label feedback based on `label`.
