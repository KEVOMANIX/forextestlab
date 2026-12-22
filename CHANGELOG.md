# Changelog

ForexTestLab uses [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.

- **PATCH** (1.1.1): fixes only.
- **MINOR** (1.2.0): new features that change nothing people rely on.
- **MAJOR** (2.0.0): changes that break existing sessions, data or workflows.

Every build is identified as `<version>+<commit>`, e.g. `1.1.0+a1b2c3d`. It is
shown in the app and admin footers and at `/api/version`. To release a new
version: bump `version` in package.json (`npm version minor --no-git-tag-version`),
add a section here, commit, tag `vX.Y.Z`, push with `--tags`, and run
`scripts/deploy.sh` on the server.

## 1.3.6

- Homepage: the full Pine Script section (capabilities list and Pine Editor example) now appears after the product preview, replacing the short Strategy Lab line at the bottom. Shared with the Features page.

## 1.3.5

- Features page: new Pine Script section covering v6 strategies and indicators, the Pine Editor on the replay chart, strategy tests with tick-accurate fills, and the AI script assistant.

## 1.3.4

- Features page: the Decision journal, Strategy analytics and Saved sessions cards are now equal widths, with their previews lined up along the bottom.

## 1.3.3 — 2026-12-21

- AI Analyst chat list is plainer: titles only under Pinned and Recents,
  with the date and session on hover.

## 1.3.2 — 2026-12-21

- AI Analyst chat list is compact: one line per chat with the date on the
  right, older chats grouped by month, a thin scrollbar and a one-line
  Trading plan bar.

## 1.3.1 — 2026-12-21

### Fixed
- Change password: the code is now checked before the password fields appear, it is
  6 digits (shown as "482 913"), and it arrives in the ForexTestLab branded email.

## 1.3.0 — 2026-12-21

### Added
- An occasional in-app feedback popup: how's it going (five faces), what to improve
  first, and an optional note. It appears rarely: accounts 3+ days old, about 30% of
  visits, after 45 seconds on a calm page (never during a replay), not again for 60
  days after answering or 21 days after "Not now". Answers appear in Admin → Analytics.

## 1.2.8 — 2026-12-21

### Changed
- Page loader shows a real bull flag (USD/CAD, 15-minute).

## 1.2.7 — 2026-12-21

### Fixed
- Page loader uses candles from a choppy session (AUD/USD, 30-minute) so every candle
  has a full-size body, like the original loader.

## 1.2.6 — 2026-12-21

### Fixed
- Page loader: eight full-size real candles, centred and visible straight away with
  the original pulse (the replay version only showed a few tiny candles before the
  page loaded).

## 1.2.5 — 2026-12-21

### Changed
- The page loader draws real market candles (AUD/USD, 15-minute) that print left to
  right like a replay, instead of six pulsing bars.

## 1.2.4 — 2026-12-21

### Fixed
- Phones and small tablets: the workspace menu button now opens a full menu (it did nothing).
- Dashboard challenge card lays its three figures out in a row on phones, with a
  full-width button.
- The chat button shrinks to an icon on phones so it covers less of the page.

## 1.2.3 — 2026-12-21

### Fixed
- Emails greet people by first name, or "Hi there" when only an email address is
  known, instead of "Hi name@example.com".

## 1.2.2 — 2026-12-21

### Fixed
- Support inbox: HTML emails now show with padding and one readable font instead of
  text pressed against the card edge in mixed Times/Arial.

## 1.2.1 — 2026-12-16

### Fixed
- Prices update again every day for all 39 markets (they had stopped on 22 Nov when
  Dukascopy's JSON API stopped returning data). Day files now come from the classic
  datafeed through the Oracle server.
- The economic-calendar export no longer needs every MT5 window closed.

### Added
- The operations monitor flags prices that have not been updated for 36 hours
  (60 hours over the weekend).

## 1.2.0 — 2026-12-09

### Added
- Admin → Analytics: an ordered sign-up funnel (visit → pricing → sign-up started →
  signed up → first backtest → completed → checkout → paid) with drop-off per step.
- New funnel events: sign-up started and checkout opened.
- The deploy script clears the Cloudflare cache after a release, once a purge token is installed.

### Changed
- Learn article screenshots are WebP (1.2 MB → 0.4 MB in total) and load lazily.

## 1.1.0 — 2026-12-09

### Added
- Versioned releases: every build carries its own version; app and admin footers show it.
- "New version available" banner in the app, account, admin and support inbox,
  so an open tab is refreshed before its buttons stop working.
- Deploys build beside the live site and switch over; `scripts/deploy.sh rollback`
  returns to the previous build instantly.
- Support inbox: a mailbox per company address (support@, kelvin@, info@,
  partners@, hello@, billing@, admin@); send from any of them to any address.
- Strategy Lab AI strategy builder (chat, chart and code side by side).
- Sign-up refuses throwaway email domains.

### Changed
- Emails written in the support inbox no longer repeat the subject as a banner and headline.
- Help is now "Chat with us" in the launcher and sidebar.
- AI Analyst and Insights use Gemini 3.1 Flash-Lite.

### Fixed
- /login, /signin, /signup, /register and /blog redirect to the right pages instead of 404.
- Readable text selection in light mode.
- Markets header in dark mode.
- Unused code and two stale React dependencies in the chart and backtester.

## 1.0.0

First public release.
