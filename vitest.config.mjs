import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The SDK reads window.location, patches history and listens on document,
    // so it needs a DOM. jsdom is enough: nothing here depends on real layout.
    environment: "jsdom",
    // history.replaceState cannot cross origins, so the document has to start
    // on the same origin the tests navigate within.
    environmentOptions: { jsdom: { url: "https://app.test/" } },
    include: ["*.test.js"],
  },
});
