const http = require("http");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".png": "image/png",
};

const chromeCandidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findBrowser() {
  const browser = chromeCandidates.find((candidate) => fs.existsSync(candidate));
  if (!browser) {
    throw new Error("Chrome or Edge was not found for the headless smoke test.");
  }

  return browser;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function createStaticServer(root) {
  return http.createServer((request, response) => {
    const urlPath = request.url === "/" ? "/index.html" : request.url.split("?")[0];
    const filePath = path.normalize(path.join(root, decodeURIComponent(urlPath)));

    if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    response.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "text/plain" });
    fs.createReadStream(filePath).pipe(response);
  });
}

function listen(server, port) {
  return new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function waitForTarget(debugPort) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const pages = await fetchJson(`http://127.0.0.1:${debugPort}/json/list`);
      const page = pages.find((target) => target.type === "page" && target.url.includes("/index.html"));
      if (page?.webSocketDebuggerUrl) {
        return page.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome may still be booting.
    }

    await wait(250);
  }

  throw new Error("Timed out waiting for the browser target.");
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    const pending = new Map();
    const events = [];
    let id = 0;

    socket.addEventListener("open", () => {
      resolve({
        events,
        send(method, params = {}) {
          id += 1;
          socket.send(JSON.stringify({ id, method, params }));

          return new Promise((commandResolve, commandReject) => {
            pending.set(id, { commandResolve, commandReject });
          });
        },
        close() {
          socket.close();
        },
      });
    });

    socket.addEventListener("message", (message) => {
      const payload = JSON.parse(message.data);
      if (payload.id && pending.has(payload.id)) {
        const { commandResolve, commandReject } = pending.get(payload.id);
        pending.delete(payload.id);

        if (payload.error) {
          commandReject(new Error(payload.error.message));
        } else {
          commandResolve(payload.result);
        }

        return;
      }

      events.push(payload);
    });

    socket.addEventListener("error", reject);
  });
}

function getInteractionScript() {
  return `
    (async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const waitForSelector = async (selector) => {
        for (let attempt = 0; attempt < 80; attempt += 1) {
          const element = document.querySelector(selector);
          if (element) {
            return element;
          }

          await sleep(50);
        }

        throw new Error("Timed out waiting for " + selector);
      };
      const center = (element) => {
        const rect = element.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      };
      const trackedClick = (selector) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error("Missing element: " + selector);
        const point = center(element);
        element.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: point.x, clientY: point.y }));
        element.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: point.x, clientY: point.y }));
      };

      (await waitForSelector("#recordBtn")).click();
      await sleep(160);

      trackedClick("[data-track-id='navFunnels']");
      await sleep(80);

      const input = document.querySelector("[data-track-id='visitorName']");
      const inputPoint = center(input);
      input.value = "Trial QA";
      input.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: inputPoint.x, clientY: inputPoint.y }));
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Trial QA" }));
      await sleep(140);

      const scroller = document.querySelector(".surface-content");
      scroller.scrollTop = 120;
      scroller.dispatchEvent(new Event("scroll"));
      await sleep(140);

      document.querySelector("#stopBtn").click();
      const stored = JSON.parse(localStorage.getItem("memoryReplay.session.v1"));
      document.querySelector("#playBtn").click();
      await sleep(1400);

      return {
        totalEvents: stored.events.length,
        types: [...new Set(stored.events.map((event) => event.type))].sort(),
        visibleLogRows: document.querySelectorAll("#eventLog li").length,
        status: document.querySelector("#recordStatus span:last-child").textContent,
        timelineWidth: document.querySelector("#timelineFill").style.width,
        visitorValue: document.querySelector("[data-track-id='visitorName']").value,
        activeNav: document.querySelector(".rail-item.is-active")?.dataset.trackId,
      };
    })();
  `;
}

async function main() {
  const root = process.cwd();
  const browserPath = findBrowser();
  const appPort = await getFreePort();
  const debugPort = await getFreePort();
  const server = createStaticServer(root);
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-memory-replay-"));

  await listen(server, appPort);

  const browser = spawn(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profileDir}`,
      `http://127.0.0.1:${appPort}/index.html`,
    ],
    { stdio: "ignore" },
  );

  try {
    const wsUrl = await waitForTarget(debugPort);
    const cdp = await connectCdp(wsUrl);

    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");

    const evaluation = await cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      returnByValue: true,
      expression: getInteractionScript(),
    });

    if (evaluation.exceptionDetails) {
      throw new Error(evaluation.exceptionDetails.text || "Browser evaluation failed.");
    }

    const exceptions = cdp.events.filter((event) => event.method === "Runtime.exceptionThrown");
    const result = evaluation.result.value;
    const missingTypes = ["click", "input", "pointer", "scroll"].filter(
      (type) => !result.types.includes(type),
    );

    if (exceptions.length || missingTypes.length || result.visitorValue !== "Trial QA") {
      throw new Error(
        JSON.stringify(
          {
            result,
            exceptions: exceptions.length,
            missingTypes,
          },
          null,
          2,
        ),
      );
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          ...result,
          exceptions: exceptions.length,
        },
        null,
        2,
      ),
    );

    cdp.close();
  } finally {
    browser.kill();
    server.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
