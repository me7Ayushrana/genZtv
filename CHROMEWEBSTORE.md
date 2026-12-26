# Chrome Web Store Listing — genZtv Frame Helper

> Last Updated: 2026-12-26

## Store Listing

**Extension Name** [REQUIRED]
genZtv Frame Helper

**Short Description** [REQUIRED]
Lets websites you explicitly approve open inside genZtv workspace panels, scoped strictly to genZtv tabs while they remain open.

**Detailed Description** [REQUIRED]
Open your approved websites directly inside genZtv workspace panels instead of juggling extra browser tabs.

Key features:
Works exclusively inside genZtv tabs and never modifies how sites load during normal browsing.
Asks for your explicit approval before enabling any website domain.
Automatically clears temporary tab rules as soon as you close a genZtv tab or navigate away.
Lets you review and revoke approved domains at any time from the toolbar popup or inside genZtv.

How to use:
1. Install genZtv Frame Helper.
2. Open genZtv and add a website panel.
3. For sites that restrict embedding, click "Approve & Embed" inside the panel (or open the toolbar popup and enter the domain).
4. Grant browser access only for the domains you trust.
5. Revoke any domain anytime from the popup or the shield button in the panel address bar.

Privacy & safety:
genZtv Frame Helper does not collect, track, or transmit any browsing data, history, cookies, or page content. Approved domain names stay stored only on your device. Removing framing restrictions lowers built-in browser protections inside approved genZtv panels, so approve only websites you trust.

Support & feedback:
https://github.com/me7Ayushrana/genZtv/issues

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Enables user-approved websites to display inside genZtv workspace panels using temporary, tab-scoped rules limited to genZtv tabs.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ⬜ Not created | `extension/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |

### Screenshot Notes
- Screenshot 1: Show genZtv displaying an approved website (e.g., GitHub) cleanly inside a workspace panel alongside study notes.
- Screenshot 2: Show the toolbar popup displaying an approved domain list, active rule count, and Revoke button.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `declarativeNetRequest` | permissions | Applies temporary session-only header modification rules strictly for `sub_frame` requests inside genZtv tabs and only for user-approved domains, removing them automatically when the tab closes. |
| `storage` | permissions | Stores the user's approved domain list locally on the device and tracks active temporary session rule IDs per open genZtv tab. No data is synced or transmitted off-device. |
| `tabs` | permissions | Detects when a genZtv tab closes or navigates away from an allowed genZtv origin so its temporary session rules can be removed immediately. |
| `https://*/*`, `http://*/*` | optional_host_permissions | Not granted at install. Requested individually only when a user explicitly approves a specific domain to embed inside genZtv. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | N/A | No |
| Health info | No | No | N/A | No |
| Financial info | No | No | N/A | No |
| Authentication info | No | No | N/A | No |
| Personal communications | No | No | N/A | No |
| Location | No | No | N/A | No |
| Web history | No | No | N/A | No |
| User activity | No | No | N/A | No |
| Website content | No | No | N/A | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
<!-- Publish a simple privacy policy page (e.g. GitHub Pages or repo markdown link) confirming zero data collection before submission. -->

## Distribution

**Visibility**: Unlisted (recommended first) or Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
Ayush Rana

**Contact Email** [REQUIRED]
<!-- Add your monitored contact email before submitting to the Chrome Web Store Developer Dashboard. -->

**Support URL / Email** [RECOMMENDED]
https://github.com/me7Ayushrana/genZtv/issues

**Homepage URL** [RECOMMENDED]
https://github.com/me7Ayushrana/genZtv

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-26 | Initial release of genZtv Frame Helper (per-domain opt-in, tab-scoped session rules, popup management UI). | Draft |

## Review Notes

### Known Issues / Limitations
- **Higher review scrutiny:** Extensions that strip `X-Frame-Options` and `Content-Security-Policy` headers undergo careful security review on the Chrome Web Store. Reviewers will verify narrow scoping — explain clearly in the dashboard review notes that rules are session-only, apply only to `sub_frame` requests inside genZtv tabs, require explicit per-domain opt-in via `optional_host_permissions`, and are cleaned up on tab close/navigation.
- **Unlisted distribution option:** If publishing mainly for genZtv users, **Unlisted** visibility lets you share a direct install link directly inside genZtv's UI without public store discovery friction.
- **Store icon requirement:** Before submitting, add real PNG icon files (`16×16`, `48×48`, `128×128`) and reference them in `extension/manifest.json`.
- **Custom domains:** Update `content_scripts[0].matches` in `extension/manifest.json` and `ALLOWED_HOST_PATTERNS` in `extension/service-worker.js` with your exact production domain before zipping.
- **Third-party logins:** Sites enforcing `SameSite=Lax`/`Strict` cookies, COOP, or JS frame-busting may still fail to authenticate inside an iframe; genZtv provides popup/new-tab fallbacks.
