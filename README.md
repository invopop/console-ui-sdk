# Invopop Console Applications SDK

Toolkit for web apps to be able to communicate with the Invopop Console UI.

## Usage

Define the SDK URL in your HTML code with a constant as follows, adjusting the version of the SDK as needed:

```html
<script>
  const CONSOLE_SDK_URL =
    "https://cdn.jsdelivr.net/npm/@invopop/console-ui-sdk@0.0.11/index.js";
</script>
```

Then import in the JS code with the functions you'd like to use:

```js
const { start, fetchEnrollment } = await import(CONSOLE_SDK_URL);
await start();

let enrollment = await fetchEnrollment();

// .... use data
```

## Navigation

Apps run inside an iframe, so their internal navigation never reaches the
browser's address bar. Reporting it to the console lets the console mirror the
app's path into its own URL (`?path=`), making the address bar a shareable
deep link that reopens the app on the exact same view.

Report every history change automatically (recommended — covers HTMX
`hx-push-url`, SPA routers, and back/forward):

```js
const { trackNavigation } = await import(CONSOLE_SDK_URL);
trackNavigation();
```

Or report a path explicitly:

```js
const { reportNavigation } = await import(CONSOLE_SDK_URL);
reportNavigation("/dashboard?state=205");
```
