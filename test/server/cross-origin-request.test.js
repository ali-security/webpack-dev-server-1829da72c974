"use strict";

const path = require("path");
const url = require("url");
const request = require("supertest");
const webpack = require("webpack");
const WebSocket = require("ws");
const Server = require("../../lib/Server");
const config = require("../fixtures/client-config/webpack.config");
const port = require("../ports-map")["cross-origin-request-server"];

jest.mock("launch-editor", () => jest.fn());

const launchEditor = require("launch-editor");

const staticDirectory = path.resolve(
  __dirname,
  "../fixtures/client-config/static"
);

describe("cross-origin request check", () => {
  let server;

  async function startServer(options) {
    const compiler = webpack(config);

    server = new Server(
      {
        static: {
          directory: staticDirectory,
          watch: false,
        },
        port,
        ...options,
      },
      compiler
    );

    await server.start();
  }

  afterEach(async () => {
    await server.stop();
  });

  describe("with the default 'allowedHosts' value", () => {
    it("should return 403 for cross-site no-cors requests to the bundle", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 403 for cross-site no-cors requests to static files", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/foo.txt")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 403 for cross-site no-cors requests to built-in routes", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/webpack-dev-server")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 403 for cross-site no-cors requests with an IP address in the 'host' header", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `127.0.0.1:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 200 for requests with an IP address in the 'host' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `127.0.0.1:${port}`);

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    it("should return 200 for requests without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    const allowedCombinations = [
      ["no-cors", "same-origin"],
      ["no-cors", "same-site"],
      ["no-cors", "none"],
      ["cors", "cross-site"],
      ["navigate", "cross-site"],
    ];

    for (const [mode, site] of allowedCombinations) {
      it(`should return 200 for "${mode}" mode and "${site}" site requests`, async () => {
        await startServer({});

        const response = await request(server.app)
          .get("/main.js")
          .set("Host", `localhost:${port}`)
          .set("Sec-Fetch-Mode", mode)
          .set("Sec-Fetch-Site", site);

        expect(response.status).toEqual(200);
        expect(response.text).toContain("Hey.");
      });
    }
  });

  describe("with the 'allowedHosts' option", () => {
    it("should return 200 for cross-site no-cors requests with the 'all' value", async () => {
      await startServer({ allowedHosts: "all" });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    it("should return 200 for cross-site no-cors requests with the 'localhost' value", async () => {
      await startServer({ allowedHosts: ["localhost"] });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    it("should return 200 for cross-site no-cors requests with the '.localhost' value", async () => {
      await startServer({ allowedHosts: [".localhost"] });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    it("should return 403 for cross-site no-cors requests when the 'host' header is not allowed", async () => {
      await startServer({ allowedHosts: ["my-test-host"] });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });
  });

  describe("with the 'client.webSocketURL' option", () => {
    it("should return 403 for cross-site no-cors requests when 'client.webSocketURL.hostname' is the 'host' header", async () => {
      await startServer({
        client: { webSocketURL: `ws://localhost:${port}/ws` },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 403 for cross-site no-cors requests when 'client.webSocketURL.hostname' is a custom 'host' header", async () => {
      await startServer({
        client: { webSocketURL: { hostname: "my-test-host" } },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `my-test-host:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "cross-site");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
    });

    it("should return 200 for same-origin requests when 'client.webSocketURL.hostname' is the 'host' header", async () => {
      await startServer({
        client: { webSocketURL: { hostname: "my-test-host" } },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `my-test-host:${port}`)
        .set("Sec-Fetch-Mode", "no-cors")
        .set("Sec-Fetch-Site", "same-origin");

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });
  });

  // @see https://github.com/webpack/webpack-dev-server/security/advisories/GHSA-79cf-xcqc-c78w
  describe("the 'Cross-Origin-Resource-Policy' header", () => {
    it("should be 'same-origin' for requests to the bundle without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should be 'same-origin' for requests to static files without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/foo.txt")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should be 'same-origin' for requests with an IP address in the 'host' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `127.0.0.1:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should be 'same-origin' when the 'host' header is not allowed", async () => {
      await startServer({ allowedHosts: ["my-test-host"] });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should not be set with the 'all' value of the 'allowedHosts' option", async () => {
      await startServer({ allowedHosts: "all" });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toBeUndefined();
    });

    it("should not be set when the 'host' header is in the 'allowedHosts' option", async () => {
      await startServer({ allowedHosts: ["localhost"] });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toBeUndefined();
    });

    it("should not be set with a wildcard 'Access-Control-Allow-Origin' header in the 'headers' object", async () => {
      await startServer({
        headers: { "Access-Control-Allow-Origin": "*" },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["access-control-allow-origin"]).toEqual("*");
      expect(response.headers["cross-origin-resource-policy"]).toBeUndefined();
    });

    it("should not be set with a lowercase wildcard 'access-control-allow-origin' header in the 'headers' object", async () => {
      await startServer({
        headers: { "access-control-allow-origin": " * " },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toBeUndefined();
    });

    it("should not be set with a wildcard 'Access-Control-Allow-Origin' header in the 'headers' array", async () => {
      await startServer({
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["access-control-allow-origin"]).toEqual("*");
      expect(response.headers["cross-origin-resource-policy"]).toBeUndefined();
    });

    it("should be 'same-origin' with a specific origin 'Access-Control-Allow-Origin' header in the 'headers' object", async () => {
      await startServer({
        headers: { "Access-Control-Allow-Origin": "http://foo.example.com" },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should be 'same-origin' with a specific origin 'Access-Control-Allow-Origin' header in the 'headers' array", async () => {
      await startServer({
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            value: "http://foo.example.com",
          },
        ],
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });

    it("should be 'same-origin' when the 'headers' option is a function", async () => {
      await startServer({
        headers: () => {
          return { "Access-Control-Allow-Origin": "*" };
        },
      });

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.headers["cross-origin-resource-policy"]).toEqual(
        "same-origin"
      );
    });
  });

  describe("the '/webpack-dev-server/invalidate' route", () => {
    const blockedCombinations = [
      ["cors", "cross-site"],
      ["no-cors", "cross-site"],
      ["navigate", "cross-site"],
      ["cors", "same-site"],
      ["no-cors", "same-site"],
      ["navigate", "same-site"],
      // `none` is also sent on requests another site chooses the url of.
      ["cors", "none"],
      ["no-cors", "none"],
    ];

    for (const [mode, site] of blockedCombinations) {
      it(`should return 403 for "${mode}" mode and "${site}" site requests`, async () => {
        await startServer({});

        const invalidateSpy = jest.spyOn(server, "invalidate");

        const response = await request(server.app)
          .get("/webpack-dev-server/invalidate")
          .set("Host", `localhost:${port}`)
          .set("Sec-Fetch-Mode", mode)
          .set("Sec-Fetch-Site", site);

        expect(response.status).toEqual(403);
        expect(response.text).toEqual("Cross-Origin request blocked");
        expect(invalidateSpy).not.toHaveBeenCalled();
      });
    }

    it("should return 403 for requests with a cross-origin 'origin' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Origin", "http://evil.example");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
      expect(invalidateSpy).not.toHaveBeenCalled();
    });

    it("should answer an address-bar visit with a button, not a rebuild", async () => {
      await startServer({});

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "navigate")
        .set("Sec-Fetch-Site", "none");

      expect(response.status).toEqual(200);
      expect(response.headers["content-type"]).toEqual(
        "text/html; charset=utf-8"
      );
      expect(response.headers["cache-control"]).toEqual("no-store");
      expect(response.headers["content-security-policy"]).toEqual(
        "default-src 'none'; form-action 'self'; frame-ancestors 'none'"
      );
      expect(response.text).toContain(
        '<form method="get"><button>Recompile</button></form>'
      );
      expect(invalidateSpy).not.toHaveBeenCalled();

      const headResponse = await request(server.app)
        .head("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Sec-Fetch-Mode", "navigate")
        .set("Sec-Fetch-Site", "none");

      expect(headResponse.status).toEqual(200);
      expect(headResponse.headers["content-type"]).toEqual(
        "text/html; charset=utf-8"
      );
      expect(invalidateSpy).not.toHaveBeenCalled();
    });

    it("should not answer a navigation with 'none' site and an 'origin' header with a button", async () => {
      await startServer({});

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Origin", `http://localhost:${port}`)
        .set("Sec-Fetch-Mode", "navigate")
        .set("Sec-Fetch-Site", "none");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
      expect(invalidateSpy).not.toHaveBeenCalled();
    });

    const allowedCombinations = [
      ["cors", "same-origin"],
      ["no-cors", "same-origin"],
      // The confirmation page's button, submitted from this server's page.
      ["navigate", "same-origin"],
    ];

    for (const [mode, site] of allowedCombinations) {
      it(`should return 200 for "${mode}" mode and "${site}" site requests`, async () => {
        await startServer({});

        const invalidateSpy = jest.spyOn(server, "invalidate");

        const response = await request(server.app)
          .get("/webpack-dev-server/invalidate")
          .set("Host", `localhost:${port}`)
          .set("Sec-Fetch-Mode", mode)
          .set("Sec-Fetch-Site", site);

        expect(response.status).toEqual(200);
        expect(invalidateSpy).toHaveBeenCalledTimes(1);
      });
    }

    it("should return 200 for requests with a same-origin 'origin' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Origin", `http://localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(invalidateSpy).toHaveBeenCalledTimes(1);
    });

    it("should return 200 for requests without 'sec-fetch-*' and 'origin' headers", async () => {
      await startServer({});

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(invalidateSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("the '/webpack-dev-server/open-editor' route", () => {
    beforeEach(() => {
      launchEditor.mockClear();
    });

    /**
     * @param {string} [host] the `Host` the server is reached by
     * @returns {import("supertest").Test} the request
     */
    const openEditor = (host = `localhost:${port}`) =>
      request(server.app)
        .get("/webpack-dev-server/open-editor")
        .query({ fileName: "./src/index.js" })
        .set("Host", host);

    const blockedCombinations = [
      ["cors", "cross-site"],
      ["no-cors", "cross-site"],
      ["navigate", "cross-site"],
      ["cors", "same-site"],
      ["no-cors", "same-site"],
      // `none` is also sent on requests another site chooses the url of.
      ["navigate", "none"],
      ["no-cors", "none"],
    ];

    for (const [mode, site] of blockedCombinations) {
      it(`should return 403 for "${mode}" mode and "${site}" site requests`, async () => {
        await startServer({});

        const response = await openEditor()
          .set("Sec-Fetch-Mode", mode)
          .set("Sec-Fetch-Site", site);

        expect(response.status).toEqual(403);
        expect(response.text).toEqual("Cross-Origin request blocked");
        expect(launchEditor).not.toHaveBeenCalled();
      });
    }

    it("should return 403 for requests with a cross-origin 'origin' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await openEditor().set("Origin", "http://evil.example");

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
      expect(launchEditor).not.toHaveBeenCalled();
    });

    it("should open the editor for same-origin requests", async () => {
      await startServer({});

      const response = await openEditor()
        .set("Sec-Fetch-Mode", "cors")
        .set("Sec-Fetch-Site", "same-origin");

      expect(response.status).toEqual(200);
      expect(launchEditor).toHaveBeenCalledTimes(1);
      expect(launchEditor).toHaveBeenCalledWith("./src/index.js");
    });

    it("should open the editor for requests with a same-origin 'origin' header without 'sec-fetch-*' headers", async () => {
      await startServer({});

      const response = await openEditor().set(
        "Origin",
        `http://localhost:${port}`
      );

      expect(response.status).toEqual(200);
      expect(launchEditor).toHaveBeenCalledTimes(1);
    });

    it("should open the editor for requests through a loopback name without 'sec-fetch-*' and 'origin' headers (e.g. curl)", async () => {
      await startServer({});

      for (const host of [
        `localhost:${port}`,
        `127.0.0.1:${port}`,
        `[::1]:${port}`,
      ]) {
        // eslint-disable-next-line no-await-in-loop
        const response = await openEditor(host);

        expect(response.status).toEqual(200);
      }

      expect(launchEditor).toHaveBeenCalledTimes(3);
    });

    for (const allowedHosts of ["auto", "all"]) {
      describe(`reached through a network address with '${allowedHosts}' 'allowedHosts'`, () => {
        const host = `192.0.2.2:${port}`;

        // An `http:` page that is not on `localhost` is not a secure context,
        // so a browser sends it neither `Sec-Fetch-Site` nor, for an image,
        // `Origin`.
        it("should refuse a request that shows no page, or another one", async () => {
          await startServer({ allowedHosts });

          for (const referer of [
            undefined,
            "http://evil.example/",
            `http://${host}.evil.example/`,
            `http://evil.example/http://${host}/`,
            `http://${host}@evil.example/`,
            "http://192.0.2.2:1/",
            "null",
          ]) {
            const req = openEditor(host);

            if (typeof referer === "string") {
              req.set("Referer", referer);
            }

            // eslint-disable-next-line no-await-in-loop
            const response = await req;

            expect(response.status).toEqual(403);
            expect(response.text).toEqual("Cross-Origin request blocked");
          }

          expect(launchEditor).not.toHaveBeenCalled();
        });

        it("should open the editor for the server's own page, by its Referer", async () => {
          await startServer({ allowedHosts });

          const response = await openEditor(host).set(
            "Referer",
            `http://${host}/app/`
          );

          expect(response.status).toEqual(200);
          expect(launchEditor).toHaveBeenCalledTimes(1);
        });

        it("should open the editor for a browser that sends Sec-Fetch-Site", async () => {
          await startServer({ allowedHosts });

          const allowed = await openEditor(host).set(
            "Sec-Fetch-Site",
            "same-origin"
          );

          expect(allowed.status).toEqual(200);

          const blocked = await openEditor(host).set(
            "Sec-Fetch-Site",
            "cross-site"
          );

          expect(blocked.status).toEqual(403);
          expect(launchEditor).toHaveBeenCalledTimes(1);
        });
      });
    }
  });

  describe("malformed 'host' and 'origin' headers", () => {
    const malformedHost = "[::1";
    const malformedOrigin = "http://[::1/";

    let parseSpy;

    function throwOnMalformedHeaders() {
      const originalParse = url.parse;

      parseSpy = jest
        .spyOn(url, "parse")
        .mockImplementation((input, ...args) => {
          if (input === `//${malformedHost}` || input === malformedOrigin) {
            throw new TypeError("Invalid URL");
          }

          return originalParse(input, ...args);
        });
    }

    function connectWebSocket(headers) {
      return new Promise((resolve) => {
        const messages = [];
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });

        ws.on("message", (data) => {
          messages.push(JSON.parse(data));
        });
        ws.on("close", () => resolve(messages));
        ws.on("error", () => resolve(messages));
      });
    }

    afterEach(() => {
      if (parseSpy) {
        parseSpy.mockRestore();
        parseSpy = null;
      }
    });

    it("should return false from 'checkHeader' when the 'host' header cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      expect(server.checkHeader({ host: malformedHost }, "host", true)).toBe(
        false
      );
      expect(parseSpy).toHaveBeenCalledWith(`//${malformedHost}`, false, true);
    });

    it("should return false from 'checkHeader' when the 'origin' header cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      expect(
        server.checkHeader({ origin: malformedOrigin }, "origin", false)
      ).toBe(false);
      expect(parseSpy).toHaveBeenCalledWith(malformedOrigin, false, true);
    });

    it("should return false from 'isSameOrigin' when the 'origin' header cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      expect(
        server.isSameOrigin({
          origin: malformedOrigin,
          host: `localhost:${port}`,
        })
      ).toBe(false);
      expect(parseSpy).toHaveBeenCalledWith(malformedOrigin, false, true);
    });

    it("should return false from 'isSameOrigin' when the 'host' header cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      expect(
        server.isSameOrigin({
          origin: `http://localhost:${port}`,
          host: malformedHost,
        })
      ).toBe(false);
      expect(parseSpy).toHaveBeenCalledWith(`//${malformedHost}`, false, true);
    });

    it("should return false from 'checkHeader' for a 'host' header with a soft hyphen", async () => {
      await startServer({});

      expect(server.checkHeader({ host: "­" }, "host", true)).toBe(false);
      expect(
        server.checkHeader({ origin: "http://­" }, "origin", false)
      ).toBe(false);
      expect(
        server.isSameOrigin({
          origin: "http://­",
          host: `localhost:${port}`,
        })
      ).toBe(false);
    });

    it("should return 'Invalid Host header' for requests with a 'host' header that cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", malformedHost);

      expect(response.status).toEqual(200);
      expect(response.text).toEqual("Invalid Host header");
      expect(parseSpy).toHaveBeenCalledWith(`//${malformedHost}`, false, true);
    });

    it("should return 403 from '/webpack-dev-server/invalidate' for an 'origin' header that cannot be parsed", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      const invalidateSpy = jest.spyOn(server, "invalidate");

      const response = await request(server.app)
        .get("/webpack-dev-server/invalidate")
        .set("Host", `localhost:${port}`)
        .set("Origin", malformedOrigin);

      expect(response.status).toEqual(403);
      expect(response.text).toEqual("Cross-Origin request blocked");
      expect(invalidateSpy).not.toHaveBeenCalled();
    });

    it("should reject a web socket connection with an 'origin' header that cannot be parsed without crashing", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      const messages = await connectWebSocket({
        host: `localhost:${port}`,
        origin: malformedOrigin,
      });

      expect(messages).toContainEqual({
        type: "error",
        data: "Invalid Host/Origin header",
      });
      expect(parseSpy).toHaveBeenCalledWith(malformedOrigin, false, true);

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });

    it("should reject a web socket connection with a 'host' header that cannot be parsed without crashing", async () => {
      await startServer({});

      throwOnMalformedHeaders();

      const messages = await connectWebSocket({
        host: malformedHost,
        origin: `http://localhost:${port}`,
      });

      expect(messages).toContainEqual({
        type: "error",
        data: "Invalid Host/Origin header",
      });
      expect(parseSpy).toHaveBeenCalledWith(`//${malformedHost}`, false, true);

      const response = await request(server.app)
        .get("/main.js")
        .set("Host", `localhost:${port}`);

      expect(response.status).toEqual(200);
      expect(response.text).toContain("Hey.");
    });
  });
});
