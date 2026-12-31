# VELORA design context

## North star
A premium Arabic-first loyalty platform that feels like a merchant's membership card, not a generic financial dashboard. Preserve the existing forest green, warm paper and gold identity. Merchants own their card branding; legibility and honest reward balances take precedence over decoration.

## Runtime ownership
Existing `velora-ui.css` is the canonical runtime token source, not this document. `--v-ink` #172d2b, `--v-green` #18594e, `--v-deep` #102b28, `--v-gold` #e8bd71, `--v-paper` #f7f6f1, `--v-line` #dce5df. Keep established merchant dashboard dark/light variables and card-specific brand variables. Cairo for Arabic body, labels and display weights; tabular numerals for balances; fallbacks Segoe UI/Tahoma/Arial. Use existing rounded card and field shapes; do not introduce a second UI library.

## Register
Public enrollment: one full-width primary action, legible store branding, two-step progress and a private card handoff. Member card: merchant identity, balance and cashier QR are the focal points. Manager/cashier workspaces favor speed, accuracy, explicit scope and readable financial tables. Marketing may be expressive but must not imply demo codes create memberships.

## Constraints
Arabic RTL by default; public English LTR. Visible keyboard focus, no reliance on color alone, touch-friendly primary actions, reduced motion and narrow layouts. Never display a balance the server has not confirmed. Keep private links out of logs and persistent storage. See AGENTS.md and UX-CONTRACT.md. This is an incremental record of the existing system, not a claim of complete visual/accessibility certification.

## Public card studio
The landing-page studio has three explicit stages: choose, customize, preview/share. Existing marketing stylesheet owns its scoped tokens. Four sample industries, palettes, local raster logo/cover positioning, and selectable sample stamp goals reduce setup friction. Preview remains labeled demo at all sizes; no real QR or payment. Preserve recognizable merchant card hierarchy, clear ink on colored stamp surfaces, and one primary export action.

## Marketing typography (owner feedback 2026-12-31)
Public home/designer use Alexandria variable Arabic/Latin, weights 100–900, served locally with OFL notice. Display 700–750, body 400, control 550–650; no letter spacing on connected Arabic text. Keep system fallbacks for unavailable font. Offline export embeds the same licensed font, with a narrow data-font CSP exception; hosted marketing permits only same-origin fonts and still denies network connections. Existing authenticated pages retain Cairo until a separate visual review. Source: google/fonts ofl/alexandria, git blob 2c6c226dc74899321d4939f32d55f6acb97a59b2. Do not call a font upgrade visually accepted without browser QA.

## Merchant card studio
Three labeled stages in the existing authenticated dashboard: palette, identity/media, reward and apply. Existing Cairo and dashboard theme tokens remain unchanged; reuse wallet preview hierarchy, with readable ink, bounded stamp marks and explicit demo label. Registration poster is a distinct public action, not the sample membership QR.

Merchant cover upload includes a local 2.6:1 crop canvas with axis sliders and reset; the actual encoded crop is the uploaded asset. Existing remote URL entry and card renderer remain unchanged; exact display framing varies with viewport.

Merchant stamp artwork uses four allowlisted earned marks: check, star, heart and coffee. Uncollected stamps retain neutral markers, final unearned reward star remains unchanged. Card count/progress and financial rules are independent. Legacy/malformed style falls back to check. Points-only disables the artwork control while preserving its saved value.
