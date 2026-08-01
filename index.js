/*
 * Console SDK
 *
 * Standalone simple JS script designed to be incorporated into applications for communication with the Invopop Console.
 *
 * Not all functions are available in all contexts, so please refer to the documentation for more information.
 *
 */

// hasParent checks to ensure we are actually inside a popup
export const hasParent = () => {
  return "parent" in window && window.parent != window;
};

export const makeid = (length) => {
  let result = "";
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const charactersLength = characters.length;
  for (var i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }
  return result;
};

// subs is our subscription manager that will route messages correctly
const subs = (function () {
  // map of topics to callbacks
  const topics = {};

  const add = (topic, cb) => {
    topics[topic] = cb;
  };

  const del = (topic) => {
    delete topics[topic];
  };

  const receiver = (event) => {
    const msg = event.data;
    if (!msg.topic) return;
    const cb = topics[msg.topic];
    if (cb) {
      cb(msg);
    }
  };

  const start = () => {
    window.addEventListener("message", receiver, false);
  };

  const stop = () => {
    window.removeEventListener("message", receiver, false);
  };

  return {
    add,
    del,
    start,
    stop,
  };
})();

export const postMessage = (msg) => {
  // We probably need to clean the input of methods and other stuff,
  // so we stringify and parse to clean.
  const m = JSON.parse(JSON.stringify(msg));
  window.parent.postMessage(m, "*");
};

// publish fires and forgets
export const publish = (topic, body = {}) => {
  postMessage({ topic, body });
};

// request will wait for a response. Note that if the other window doesn't
// respond, the subscription will just be left dangling. (We need to add a timeout.)
const request = (topic, body = {}) =>
  new Promise((resolve, reject) => {
    const inbox = makeid(10); // where messages will be sent back to
    subs.add(inbox, (msg) => {
      try {
        if (msg["error"]) {
          reject(msg.error);
        } else {
          resolve(msg.body);
        }
      } catch (e) {
        reject({ message: e });
      } finally {
        // cleanup, as this is a simple request response
        subs.del(inbox);
      }
    });
    postMessage({ topic, body, inbox });
  });

// fetchEnrollment is used to get the enrollment data, including a token, that can be used
// with subsequent requests to the Invopop API.
export const fetchEnrollment = () => request("enrollment.fetch");

// fetchStep is used to get the workflow step's data, including the step's configuration and summary.
// Only available in the context of editing a workflow and step.
export const fetchStep = () => request("step.fetch");

// updateStep can be used to update the current step in a workflow.
// Only available in the context of editing a workflow and step.
export const updateStep = (step) => request("step.update", step);

// chooseAssetFile presents a file picker that can be used to upload a file.
export const chooseAssetFile = (accept) => request("asset.choose", accept);

// fetchSequences is pending deprecation.
export const fetchSequences = () => request("sequences.fetch");

// fetchWorkflows fetches all the workflows that belong to the current workspace.
export const fetchWorkflows = () => request("workflows.fetch");

// fetchWorkflow fetches a specific workflow.
export const fetchWorkflow = (workflowId) =>
  request("workflow.fetch", workflowId);

// fetchCurrentWorkflow fetches the current workflow.
export const fetchCurrentWorkflow = () => request("workflow.current.fetch");

// fetchCurrentWorkflowSchema is a helper that fetches the current workflow schema.
export const fetchCurrentWorkflowSchema = () =>
  request("workflow.current.schema");

// fetchWorkspace loads the current workspace information, including the
// sandbox status.
export const fetchWorkspace = () => request("workspace.fetch");

// fetchCompany is deprecated. Use fetchWorkspace instead.
export const fetchCompany = () => request("company.fetch");

// closeParentModal will close the popup the current frame is displayed in.
export const closeParentModal = () => request("modal.close");

// notify will show a notification toast on the UI.
export const notify = ({ message = "", type = "success" }) =>
  request("ui.notify", { message, type });

// ready signals that the app has finished loading and is ready to be displayed on the parent iframe.
export const ready = () => publish("ready");

// appPath reduces a URL to the app-internal path the console can mirror, or
// null when it points somewhere the console will not accept: another origin, or
// a non-navigable value such as "javascript:". The accent and theme parameters
// the console injects into the iframe URL are dropped, as they belong to the
// console rather than to the app's own view.
const appPath = (value) => {
  let url;
  try {
    url = new URL(value, window.location.href);
  } catch {
    return null;
  }

  if (url.origin !== window.location.origin) return null;

  url.searchParams.delete("accent");
  url.searchParams.delete("theme");
  return url.pathname + url.search + url.hash;
};

// currentPath returns the app's current path, query and fragment.
const currentPath = () => appPath(window.location.href);

// htmxIntent reads the path an htmx request is about to navigate to, before the
// request is sent. Returns null when the request will not change the URL.
//
// hx-push-url may sit on an ancestor of the element that triggered the request,
// and may name an explicit path rather than "true".
const htmxIntent = (event) => {
  const el = event.detail && event.detail.elt;
  if (!el || typeof el.closest !== "function") return null;

  const owner = el.closest("[hx-push-url]");
  if (!owner) return null;

  const value = owner.getAttribute("hx-push-url");
  if (!value || value === "false") return null;
  if (value !== "true") return appPath(value);

  const requested = event.detail.pathInfo && event.detail.pathInfo.requestPath;
  return requested ? appPath(requested) : null;
};

// linkIntent reads the path a plain link click is about to navigate to. Only
// clicks the browser will actually follow count, so a modified click, a click
// on a download or new-tab link, or one another handler has already claimed is
// not a navigation.
const linkIntent = (event) => {
  if (event.defaultPrevented) return null;
  if (event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;

  const el = event.target;
  if (!el || typeof el.closest !== "function") return null;

  const anchor = el.closest("a[href]");
  if (!anchor) return null;
  if (anchor.hasAttribute("download")) return null;

  const target = anchor.getAttribute("target");
  if (target && target !== "_self") return null;

  return appPath(anchor.href);
};

// pushHistory pushes the app's current path up to the console, which mirrors
// it into its own URL (via replaceState, so no extra console history entry) as
// a shareable deep link into the app's current view.
export const pushHistory = (path) =>
  publish("history.push", { path: path || currentPath() });

// syncHistory keeps the console URL in sync with the app's own path without
// further calls from the app. Returns a function that undoes everything it set
// up and stops syncing.
//
// The path is pushed once immediately, then after every history change
// (pushState, replaceState or popstate).
//
// By default it is also pushed at the moment a navigation *starts* — an htmx
// request or a link click — so the console's address bar updates on the click
// rather than waiting for the server to respond. This is what makes an embedded
// app feel as responsive as a client-side router, but it means the address bar
// briefly shows where the app is going rather than where it is. If the
// navigation then fails, the path is re-pushed from the real location to snap
// back. Pass `{ optimistic: false }` to only ever push a committed path.
export const syncHistory = ({ optimistic = true } = {}) => {
  let last = null;

  // The same path routinely arrives twice — a click reports the intent, then
  // the resulting pushState reports it again — so unchanged paths are dropped
  // here instead of being sent for the console to discard.
  const report = (path) => {
    if (!path || path === last) return;
    last = path;
    pushHistory(path);
  };

  const onCommitted = () => report(currentPath());
  const onHtmxRequest = (event) => report(htmxIntent(event));

  // Deferred by a tick: whether a click is really a navigation is only settled
  // once everything that might call preventDefault has had its turn, and those
  // handlers can be registered after this one. The event object keeps its
  // defaultPrevented state after dispatch, so it is still the thing to read.
  const onClick = (event) => {
    setTimeout(() => report(linkIntent(event)), 0);
  };

  const originals = {};
  ["pushState", "replaceState"].forEach((fn) => {
    originals[fn] = history[fn];
    const original = history[fn].bind(history);
    history[fn] = (...args) => {
      original(...args);
      onCommitted();
    };
  });
  window.addEventListener("popstate", onCommitted);

  if (optimistic) {
    document.addEventListener("htmx:beforeRequest", onHtmxRequest);
    document.addEventListener("click", onClick);
    // A failed request never reaches pushState, so without these the console
    // would keep showing a path the app never arrived at.
    document.addEventListener("htmx:responseError", onCommitted);
    document.addEventListener("htmx:sendError", onCommitted);
  }

  onCommitted();

  return () => {
    Object.entries(originals).forEach(([fn, original]) => {
      history[fn] = original;
    });
    window.removeEventListener("popstate", onCommitted);
    document.removeEventListener("htmx:beforeRequest", onHtmxRequest);
    document.removeEventListener("click", onClick);
    document.removeEventListener("htmx:responseError", onCommitted);
    document.removeEventListener("htmx:sendError", onCommitted);
  };
};

export const close = () => {
  subs.stop();
};

export const start = () => {
  subs.start();
};
