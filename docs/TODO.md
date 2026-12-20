# CodeSync progress tracker

Legend: [x] done, [~] partly done, [ ] not started

## Phase 1: Project initialization
- [x] Architecture, directory structure, security architecture, roadmap, risks (approved 2026-12-20)
- [x] Git initialized, remote configured, initial commit

## Phase 2: Extension foundation (v0.2.0)
- [x] Manifest V3 (least-privilege, optional per-platform host access)
- [x] Background service worker (lifecycle, message router, sender validation)
- [x] Dynamic content-script registration per enabled platform
- [x] Storage: settings, secrets (access-locked), history, pending queue
- [x] Strict schema validation for messages and settings patches
- [x] Popup: Dashboard, Platforms, GitHub, Sync, History, dark/light theme
- [x] Content script handshake (CONTENT_READY) through the bridge
- [x] Unit tests (worker routing, schema, settings, constants) + jsdom popup smoke tests
- [ ] Manual check: load unpacked in Chrome and walk the popup (see docs/ARCHITECTURE.md)

## Phase 3: GitHub integration
- [ ] Verify current GitHub App device-flow and token-expiry behavior against GitHub docs
- [ ] Device flow sign-in, token storage, revoke on disconnect
- [ ] Repository listing/selection, optional create
- [ ] Contents API uploader: existence check, create/update, 409 handling, rate limits
- [ ] Duplicate detection (submission id + content hash)

## Phase 4: Platform adapters (all start as UNTESTED, see PLATFORM_SUPPORT.md)
- [ ] Codeforces
- [ ] LeetCode
- [ ] CodeChef
- [ ] GeeksforGeeks

## Phase 5: Automation
- [ ] Submission detection, verdict verification, extraction, upload pipeline
- [ ] Pending queue retry with alarms, notifications, history records

## Phase 6: Testing and security
- [ ] Adapter fixtures per platform, integration checklists
- [ ] Security review

## Phase 7: Finalization
- [ ] README, LICENSE, CONTRIBUTING, SECURITY, packaging, install guide
