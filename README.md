# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Optional Chrome Extension: genZtv Frame Helper (`/extension`)

Some websites (such as GitHub, Google, ChatGPT, and Notion) send `X-Frame-Options` or `Content-Security-Policy: frame-ancestors` headers that stop browsers from rendering them inside an `<iframe>`.

genZtv works **without** any extension by opening blocked sites in an **Open over Tile** popup window (or a new tab). If you want approved blocked sites to render directly inside genZtv tile tabs, you can load the optional Manifest V3 helper in `/extension`.

### How to Load the Extension (Chrome / Edge / Brave)

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `extension` folder inside this repository (`genZtv/extension`).
5. Reload your genZtv tab. When you open a blocked site inside a **Website Embed** tile, genZtv will automatically detect **genZtv Frame Helper** and show **Approve & Embed**.
6. Approve a domain either from the **Approve & Embed** button inside the tile or by clicking the **genZtv Frame Helper** icon in your browser toolbar.
7. To use genZtv on a custom domain outside `localhost`, `127.0.0.1`, `*.vercel.app`, `*.netlify.app`, or `*.github.io`, add your origin to `content_scripts[0].matches` in `extension/manifest.json` and `ALLOWED_HOST_PATTERNS` in `extension/service-worker.js`, then reload the extension.

### How It Works

- Uses `chrome.declarativeNetRequest.updateSessionRules` (never persistent dynamic rules).
- Scopes header removal **only** to `sub_frame` requests, **only** inside genZtv tabs (`tabIds`), and **only** for domains you explicitly approve (`requestDomains` + `optional_host_permissions`).
- Automatically removes a tab's session rules when the tab closes or navigates away from genZtv.
- Validates `event.source === window` and `event.origin === window.location.origin` on every page ↔ extension message.
- Keeps the iframe `sandbox` attribute **without** `allow-top-navigation`, so embedded sites cannot hijack the genZtv tab.
- You can revoke any approved domain at any time from the extension toolbar popup or the green shield icon in the tile's address bar.

### Security Limits & Known Caveats

- **Header stripping reduces defenses inside approved frames:** Removing `X-Frame-Options` and `Content-Security-Policy` for an approved domain disables clickjacking protection and that site's CSP rules for `sub_frame` responses inside your genZtv tab. Only approve domains you trust.
- **No blanket `<all_urls>` permission at install:** The extension uses `optional_host_permissions` and requests access only for domains you explicitly approve. However, approving a root domain (e.g., `github.com`) also matches its subdomains.
- **Some logins and sites may still fail:** Sites that enforce `SameSite=Lax`/`Strict` cookies, `Cross-Origin-Opener-Policy`, OAuth popup restrictions, or JavaScript frame-busting may fail to load or refuse to stay signed in inside an iframe even with headers removed. In those cases, use **Open over Tile** or **Open in New Tab**.
- **Not a proxy:** genZtv never routes third-party sites through a public proxy server.
- **Popup alignment during OS fullscreen:** On macOS, browsers force `window.open` popups into a new tab when the main browser window is in OS fullscreen. Exit fullscreen to float the popup directly over the tile.
