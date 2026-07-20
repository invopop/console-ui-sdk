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

// currentPath returns the app's current path and query, without the accent and
// theme parameters the console injects into the iframe URL.
const currentPath = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete("accent");
  url.searchParams.delete("theme");
  return url.pathname + url.search;
};

// reportNavigation notifies the console that the app's internal location
// changed, so it can mirror the path into its own URL as a shareable deep
// link into the app's current view.
export const reportNavigation = (path) =>
  publish("navigation.changed", { path: path || currentPath() });

// trackNavigation reports the app's location once immediately and again after
// every history change (pushState, replaceState, or popstate), keeping the
// console URL in sync without further calls from the app.
export const trackNavigation = () => {
  const report = () => reportNavigation(currentPath());
  ["pushState", "replaceState"].forEach((fn) => {
    const original = history[fn].bind(history);
    history[fn] = (...args) => {
      original(...args);
      report();
    };
  });
  window.addEventListener("popstate", report);
  report();
};

export const close = () => {
  subs.stop();
};

export const start = () => {
  subs.start();
};
