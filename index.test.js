import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncHistory, pushHistory } from "./index.js";

const ORIGIN = "https://app.test";

let posted;
let stop;

// The SDK posts to window.parent. Under jsdom parent === window, so spying on
// it is enough to capture what a real console would receive.
function pushedPaths() {
  return posted
    .filter((msg) => msg.topic === "history.push")
    .map((msg) => msg.body.path);
}

function at(path) {
  window.history.replaceState({}, "", `${ORIGIN}${path}`);
}

// Dispatched on document so it reaches the SDK's listeners the way htmx's own
// events do.
function htmxRequest({ requestPath, pushUrl = "true", element } = {}) {
  const elt = element || document.body;
  if (pushUrl !== null) elt.setAttribute("hx-push-url", pushUrl);

  document.dispatchEvent(
    new CustomEvent("htmx:beforeRequest", {
      detail: { elt, pathInfo: { requestPath } },
    }),
  );
}

function link(attrs = {}, html) {
  const anchor = document.createElement("a");
  Object.entries(attrs).forEach(([k, v]) => anchor.setAttribute(k, v));
  if (html) anchor.innerHTML = html;
  document.body.appendChild(anchor);
  return anchor;
}

function click(el, init = {}) {
  el.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }),
  );
}

// The SDK decides about a click a tick later, once anything that might call
// preventDefault has run.
//
// These clicks are deliberately left uncancelled, because that is what makes
// them navigations — so jsdom logs "Not implemented: navigation to another
// Document" for each one. That notice is expected, and cancelling the clicks to
// silence it would remove the behaviour under test.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function clickLink(attrs = {}, init = {}) {
  const anchor = link(attrs);
  click(anchor, init);
  await flush();
  return anchor;
}

beforeEach(() => {
  posted = [];
  vi.spyOn(window.parent, "postMessage").mockImplementation((msg) => posted.push(msg));
  document.body.innerHTML = "";
  document.body.removeAttribute("hx-push-url");
  at("/launch");
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.restoreAllMocks();
});

describe("pushHistory", () => {
  it("pushes the path it is given", () => {
    pushHistory("/invoices/123");

    expect(pushedPaths()).toEqual(["/invoices/123"]);
  });

  it("falls back to the current location", () => {
    at("/invoices/123");
    pushHistory();

    expect(pushedPaths()).toEqual(["/invoices/123"]);
  });

  it("drops the accent and theme the console injects", () => {
    at("/invoices?accent=%23018551&theme=light&tab=files");
    pushHistory();

    expect(pushedPaths()).toEqual(["/invoices?tab=files"]);
  });

  it("keeps the fragment", () => {
    at("/invoices#totals");
    pushHistory();

    expect(pushedPaths()).toEqual(["/invoices#totals"]);
  });
});

describe("syncHistory", () => {
  it("pushes the current path immediately", () => {
    at("/invoices/123");
    stop = syncHistory();

    expect(pushedPaths()).toEqual(["/invoices/123"]);
  });

  it("pushes after pushState", () => {
    stop = syncHistory();
    history.pushState({}, "", "/invoices/123");

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("pushes after replaceState", () => {
    stop = syncHistory();
    history.replaceState({}, "", "/invoices/123");

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("pushes on popstate", () => {
    stop = syncHistory();
    at("/invoices/123");
    window.dispatchEvent(new PopStateEvent("popstate"));

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("does not push an unchanged path", () => {
    stop = syncHistory();
    history.pushState({}, "", "/invoices/123");
    history.replaceState({}, "", "/invoices/123");
    window.dispatchEvent(new PopStateEvent("popstate"));

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("restores the original history methods when stopped", () => {
    const before = { push: history.pushState, replace: history.replaceState };
    syncHistory()();

    expect(history.pushState).toBe(before.push);
    expect(history.replaceState).toBe(before.replace);
  });

  it("stops pushing once stopped", async () => {
    syncHistory()();
    posted = [];

    history.pushState({}, "", "/invoices/123");
    await clickLink({ href: "/invoices/456" });

    expect(pushedPaths()).toEqual([]);
  });
});

describe("syncHistory, htmx navigation", () => {
  it("pushes the requested path before the request completes", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/invoices/123" });

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("does not push again when the navigation then commits", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/invoices/123" });
    history.pushState({}, "", "/invoices/123");

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("reads hx-push-url from an ancestor", () => {
    stop = syncHistory();
    document.body.innerHTML = '<div hx-push-url="true"><button id="b"></button></div>';
    htmxRequest({ requestPath: "/invoices/123", element: document.getElementById("b"), pushUrl: null });

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("uses an explicit hx-push-url path over the request path", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/api/fragment", pushUrl: "/invoices/123" });

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("ignores a request that will not change the URL", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/invoices/123", pushUrl: "false" });
    htmxRequest({ requestPath: "/invoices/456", pushUrl: null });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("snaps back to the real location when the request fails", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/invoices/123" });
    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);

    // The navigation never commits, so without this the console would keep
    // showing a path the app never reached.
    document.dispatchEvent(new CustomEvent("htmx:responseError"));

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123", "/launch"]);
  });

  it("snaps back when the request never reaches the server", () => {
    stop = syncHistory();
    htmxRequest({ requestPath: "/invoices/123" });
    document.dispatchEvent(new CustomEvent("htmx:sendError"));

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123", "/launch"]);
  });
});

describe("syncHistory, link clicks", () => {
  it("pushes the path of a link being followed", async () => {
    stop = syncHistory();
    await clickLink({ href: "/invoices/123" });

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("resolves a relative href", async () => {
    at("/dashboard/invoices");
    stop = syncHistory();
    await clickLink({ href: "123" });

    expect(pushedPaths()).toEqual(["/dashboard/invoices", "/dashboard/123"]);
  });

  it("pushes for a click on an element inside the link", async () => {
    stop = syncHistory();
    link({ href: "/invoices/123" }, "<span id='inner'>go</span>");

    click(document.getElementById("inner"));
    await flush();

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("ignores a click another handler has already claimed", async () => {
    stop = syncHistory();
    // Registered after the SDK on purpose: the SDK must not decide before this
    // handler has had its turn.
    document.addEventListener("click", (e) => e.preventDefault(), { once: true });
    await clickLink({ href: "/invoices/123" });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it.each([
    ["a middle click", { button: 1 }],
    ["a command click", { metaKey: true }],
    ["a control click", { ctrlKey: true }],
    ["a shift click", { shiftKey: true }],
    ["an alt click", { altKey: true }],
  ])("ignores %s", async (_name, init) => {
    stop = syncHistory();
    await clickLink({ href: "/invoices/123" }, init);

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("ignores a link that opens elsewhere or downloads", async () => {
    stop = syncHistory();
    await clickLink({ href: "/invoices/1", target: "_blank" });
    await clickLink({ href: "/invoices/2", download: "" });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("still pushes for an explicit target of _self", async () => {
    stop = syncHistory();
    await clickLink({ href: "/invoices/123", target: "_self" });

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });

  it("ignores a link pointing at another origin", async () => {
    stop = syncHistory();
    await clickLink({ href: "https://elsewhere.test/invoices" });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("ignores a javascript: link", async () => {
    stop = syncHistory();
    await clickLink({ href: "javascript:void(0)" });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("ignores a click that is not on a link at all", async () => {
    stop = syncHistory();
    click(document.body);
    await flush();

    expect(pushedPaths()).toEqual(["/launch"]);
  });
});

describe("syncHistory({ optimistic: false })", () => {
  it("does not push before a navigation commits", async () => {
    stop = syncHistory({ optimistic: false });
    htmxRequest({ requestPath: "/invoices/123" });
    await clickLink({ href: "/invoices/456" });

    expect(pushedPaths()).toEqual(["/launch"]);
  });

  it("still pushes once the navigation commits", () => {
    stop = syncHistory({ optimistic: false });
    history.pushState({}, "", "/invoices/123");

    expect(pushedPaths()).toEqual(["/launch", "/invoices/123"]);
  });
});
