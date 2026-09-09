import { writeFile } from "node:fs/promises";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  args.set(process.argv[i], process.argv[i + 1]);
}

const port = Number(args.get("--port") ?? 9230);
const url = args.get("--url") ?? "http://127.0.0.1:4173/";
const seconds = Number(args.get("--seconds") ?? 15);
const cpuRate = Number(args.get("--cpu") ?? 1);
const viewportWidth = Number(args.get("--width") ?? 390);
const viewportHeight = Number(args.get("--height") ?? 844);
const collectCpuProfile = args.get("--profiler") === "true";
const screenshot = args.get("--screenshot") ?? null;
const click = (args.get("--click") ?? "").split(",").map(Number);
const autoplay = args.get("--autoplay") === "true";
const mode = args.get("--mode") === "offline" ? "offline" : "online";
const requestedSkin = args.get("--skin") ?? "classic";
const skin = ["classic", "orange", "green", "colorful", "arms"].includes(requestedSkin)
  ? requestedSkin
  : "classic";
const deterministicSeed = Number(args.get("--seed"));

const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((res) => res.json());
const page = pages.find((entry) => entry.type === "page");
if (!page) throw new Error(`No page target found on CDP port ${port}`);

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let nextId = 1;
const pending = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const handler = pending.get(message.id);
  if (!handler) return;
  pending.delete(message.id);
  if (message.error) handler.reject(new Error(message.error.message));
  else handler.resolve(message.result);
});

function command(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const evaluate = async (expression) => {
  const result = await command("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};

await command("Page.enable");
await command("Runtime.enable");
await command("Performance.enable");
if (collectCpuProfile) {
  await command("Profiler.enable");
  await command("Profiler.setSamplingInterval", { interval: 100 });
}
await command("Emulation.setCPUThrottlingRate", { rate: cpuRate });
await command("Emulation.setDeviceMetricsOverride", {
  width: viewportWidth,
  height: viewportHeight,
  deviceScaleFactor: 1,
  mobile: true,
});
if (Number.isFinite(deterministicSeed)) {
  await command("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      let state = ${deterministicSeed >>> 0};
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      };
      Date.now = () => 1700000000000;
    })();`,
  });
}
await command("Page.navigate", { url });
await delay(2500);

const performanceBefore = await command("Performance.getMetrics");
const beforeByName = Object.fromEntries(performanceBefore.metrics.map((metric) => [metric.name, metric.value]));
if (collectCpuProfile) await command("Profiler.start");

await evaluate(`(() => {
  localStorage.setItem("cobrinha-onboarding-complete", "1");
  localStorage.setItem("cobrinha-last-play-mode", "${mode}");
  localStorage.setItem("cobrinha-player-age", "7");
  localStorage.setItem("cobrinha-player-mode", "math");
  localStorage.setItem("cobrinha-player-skin", "${skin}");
  location.reload();
})()`);
await delay(2500);

if (click.length === 2 && click.every(Number.isFinite)) {
  const [x, y] = click;
  await command("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await command("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await delay(700);
}

let steerTimer = null;
let steerIndex = 0;
const steerPoints = [
  [320, 422],
  [195, 700],
  [70, 422],
  [195, 170],
];
if (autoplay) {
  const [x, y] = steerPoints[0];
  await command("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  steerTimer = setInterval(() => {
    steerIndex = (steerIndex + 1) % steerPoints.length;
    const [nextX, nextY] = steerPoints[steerIndex];
    void command("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: nextX,
      y: nextY,
      button: "left",
      buttons: 1,
    });
  }, 1300);
}

await evaluate(`(() => {
  const sample = {
    startedAt: performance.now(),
    frames: [],
    longTasks: [],
    raf: 0,
    lastFrameAt: 0,
  };
  window.__snakedProfile = sample;
  try {
    sample.observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        sample.longTasks.push({ start: entry.startTime, duration: entry.duration });
      }
    });
    sample.observer.observe({ type: "longtask" });
  } catch {}
  const frame = (now) => {
    if (sample.lastFrameAt) sample.frames.push(now - sample.lastFrameAt);
    sample.lastFrameAt = now;
    sample.raf = requestAnimationFrame(frame);
  };
  sample.raf = requestAnimationFrame(frame);
})()`);

await delay(seconds * 1000);

if (steerTimer) {
  clearInterval(steerTimer);
  const [x, y] = steerPoints[steerIndex];
  await command("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

const metrics = await evaluate(`(() => {
  const sample = window.__snakedProfile;
  cancelAnimationFrame(sample.raf);
  sample.observer?.disconnect();
  const sorted = sample.frames.slice().sort((a, b) => a - b);
  const percentile = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  const canvas = document.querySelector("canvas");
  const renderer = canvas?.getContext("2d") ? "canvas" : "webgl";
  return {
    url: location.href,
    title: document.title,
    canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
    renderer,
    durationMs: performance.now() - sample.startedAt,
    frames: sorted.length,
    meanFrameMs: sorted.reduce((sum, value) => sum + value, 0) / Math.max(1, sorted.length),
    p50FrameMs: percentile(0.5),
    p95FrameMs: percentile(0.95),
    p99FrameMs: percentile(0.99),
    maxFrameMs: sorted.at(-1) ?? 0,
    over20ms: sorted.filter((value) => value > 20).length,
    over34ms: sorted.filter((value) => value > 34).length,
    over50ms: sorted.filter((value) => value > 50).length,
    longTasks: sample.longTasks,
  };
})()`);

if (collectCpuProfile) {
  const cpuProfile = await command("Profiler.stop");
  const nodeById = new Map(cpuProfile.profile.nodes.map((node) => [node.id, node]));
  const samplesByNode = new Map();
  for (const sample of cpuProfile.profile.samples ?? []) {
    samplesByNode.set(sample, (samplesByNode.get(sample) ?? 0) + 1);
  }
  metrics.cpuSamples = [...samplesByNode]
    .map(([id, samples]) => {
      const frame = nodeById.get(id)?.callFrame;
      return {
        samples,
        function: frame?.functionName || "(anonymous)",
        url: frame?.url || "",
        line: (frame?.lineNumber ?? -1) + 1,
      };
    })
    .sort((a, b) => b.samples - a.samples)
    .slice(0, 20);
}

const performanceMetrics = await command("Performance.getMetrics");
for (const metric of performanceMetrics.metrics) {
  if (["JSHeapUsedSize", "JSHeapTotalSize", "ScriptDuration", "TaskDuration"].includes(metric.name)) {
    metrics[metric.name] = metric.name.endsWith("Duration")
      ? metric.value - (beforeByName[metric.name] ?? 0)
      : metric.value;
  }
}

if (screenshot) {
  const shot = await command("Page.captureScreenshot", { format: "png" });
  await writeFile(screenshot, Buffer.from(shot.data, "base64"));
}

console.log(JSON.stringify(metrics, null, 2));
socket.close();
