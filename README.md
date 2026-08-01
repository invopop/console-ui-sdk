# Invopop Console Applications SDK

Toolkit for web apps to be able to communicate with the Invopop Console UI.

## Usage

Define the SDK URL in your HTML code with a constant as follows, adjusting the version of the SDK as needed:

```html
<script>
  const CONSOLE_SDK_URL =
    "https://cdn.jsdelivr.net/npm/@invopop/console-ui-sdk@0.0.12/index.js";
</script>
```

Then import in the JS code with the functions you'd like to use:

```js
const { start, fetchEnrollment } = await import(CONSOLE_SDK_URL);
await start();

let enrollment = await fetchEnrollment();

// .... use data
```

## History

Apps run inside an iframe, and the browser gives the console no way to see
where that iframe has navigated — reading a cross-origin frame's location
throws, and an in-app `pushState` fires no event the console can hook. So an
app has to volunteer its path. Pushing it lets the console mirror the path into
its own URL, making the address bar a shareable deep link that reopens the app
on the same view.

Sync it automatically — this is all most apps need:

```js
const { syncHistory } = await import(CONSOLE_SDK_URL);
syncHistory();
```

That covers HTMX (`hx-push-url`), SPA routers, plain links, and back/forward.
It returns a function that undoes everything it set up, if you ever need to
stop syncing.

### When the path is pushed

`syncHistory` pushes the path immediately, then after every history change
(`pushState`, `replaceState`, `popstate`).

It also pushes the moment a navigation *starts* — an HTMX request or a link
click — so the console's address bar updates on the click instead of waiting
for the server to respond. This is what makes an embedded app feel as
responsive as a client-side router, and for a server-rendered app it is the
only lever available: the app cannot report a path sooner than it knows one.

The trade-off is that the address bar briefly shows where the app is *going*
rather than where it is. If the navigation fails, the real path is pushed again
to snap back. To only ever push a committed path:

```js
syncHistory({ optimistic: false });
```

Clicks that the browser will not follow are ignored: modified clicks, new-tab
and download links, links to another origin, and any click another handler has
already cancelled.

### Pushing explicitly

```js
const { pushHistory } = await import(CONSOLE_SDK_URL);
pushHistory("/dashboard?state=205");
```

Note the console mirrors the path with `replaceState`, so pushing never adds
entries to the browser's history stack. Unchanged paths are dropped rather than
sent, so calling this more often than necessary is harmless.

## Development

```bash
npm install
npm test
```
