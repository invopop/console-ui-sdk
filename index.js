/*
 * Console SDK v0.0.1
 *
 * Standalone simple JS script designed to be incorporated into providers for communication with the console.
 *
 * This is an extension of the Provider SDK and is designed for
 * more general usage.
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

export const fetchEnrollment = () => request("enrollment.fetch");

export const fetchConfig = () => request("config.fetch");

export const updateConfig = (conf) => request("config.update", conf);

export const chooseAssetFile = (accept) => request("asset.choose", accept);

export const fetchSequences = () => request("sequences.fetch");

export const fetchCompany = () => request("company.fetch");

export const closeParentModal = () => request("modal.close");

export const close = () => {
  subs.stop();
};

export const start = () => {
  subs.start();
};
