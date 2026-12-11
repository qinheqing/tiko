// Gantt bench: open the Gantt expanded, then a row drag, a bar drag and a scroll at 1x and 4x CPU.
// Prints one JSON line per board: open time, DOM size, heap, frame stats, bytes sent on the socket.
// Playwright comes from the folder it runs in, not from the repository:
//   cd "$(mktemp -d)" && npm i playwright && npx playwright install chromium
//   BASE=http://localhost:3000 PASSWORD=<admin> node <repo>/scripts/load/gantt/bench.mjs '<seed.py output>'
import { createRequire } from "node:module";
import { join } from "node:path";

const playwright = await import(
  createRequire(join(process.cwd(), "x")).resolve("playwright")
);
const { chromium } = playwright.chromium ? playwright : playwright.default;
const BASE = process.env.BASE ?? "http://localhost:3000";
const boards = JSON.parse(process.argv[2]);

const stats = (gaps) => {
  const sorted = [...gaps].sort((a, b) => a - b);
  const total = gaps.reduce((a, b) => a + b, 0);
  return {
    fps: Math.round((gaps.length / total) * 1000),
    p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
    max: Math.round(sorted.at(-1) ?? 0),
  };
};

async function frames(page, run) {
  await page.evaluate(() => {
    window.__gaps = [];
    window.__on = true;
    let last = performance.now();
    const tick = (t) => {
      window.__gaps.push(t - last);
      last = t;
      if (window.__on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await run();
  return page.evaluate(() => {
    window.__on = false;
    return window.__gaps.slice(1);
  });
}

async function drag(page, from, to, steps = 90) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await page.mouse.move(
      from.x + (to.x - from.x) * t,
      from.y + (to.y - from.y) * t,
    );
  }
  await page.mouse.up();
}

const sentBytes = (page) => page.evaluate(() => window.__sent);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
});
for (const [name, id] of Object.entries(boards)) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  // Bytes this tab sends on the live socket.
  await page.addInitScript(() => {
    window.__sent = 0;
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      window.__sent += data.byteLength ?? data.length ?? data.size ?? 0;
      return send.call(this, data);
    };
  });
  await page.request.post(`${BASE}/api/auth/login`, {
    data: {
      username: process.env.TIKO_USER ?? "admin",
      password: process.env.PASSWORD,
    },
  });
  const t0 = Date.now();
  await page.goto(`${BASE}/?board=${id}`);
  const node = page.locator(".react-flow__node-module").first();
  await node.waitFor({ timeout: 60000 });
  const load = Date.now() - t0;
  await page.keyboard.press("Escape");
  // Far out the Gantt is a placeholder without its Expand button: zoom in on it until it shows.
  const expand = page.getByRole("button", { name: "Expand" }).first();
  for (let i = 0; i < 40 && !(await expand.count()); i++) {
    const box = await node.boundingBox();
    await page.mouse.move(box.x + box.width / 2, Math.max(box.y + 10, 150));
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -60);
    await page.keyboard.up("Control");
    await page.waitForTimeout(150);
  }
  const t1 = Date.now();
  await expand.dispatchEvent("click");
  const dialog = page.getByRole("dialog");
  await dialog
    .getByText("Task 1 of the plan", { exact: true })
    .first()
    .waitFor();
  const open = Date.now() - t1;
  await page.waitForTimeout(1500);
  const dom = await page.evaluate(() => document.querySelectorAll("*").length);
  const { metrics } = await cdp.send("Performance.getMetrics");
  const heapMB = Math.round(
    metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576,
  );
  const row = { name, load, open, dom, heapMB };

  for (const rate of [1, 4]) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    // A row by its grip, 400px down.
    // The first task row well inside the view; a run before may have moved others around.
    const labels = dialog.getByText(/^Task \d+ of the plan$/);
    let box = null;
    for (let i = 0; i < 40 && !box; i++) {
      const at = await labels.nth(i).boundingBox();
      if (at && at.y > 250 + rate * 40 && at.y < 600) box = at;
    }
    const grip = { x: box.x - 44, y: box.y + box.height / 2 };
    await page.evaluate(() => (window.__sent = 0));
    let gaps = await frames(page, async () => {
      await drag(page, grip, { x: grip.x, y: grip.y + 400 });
      await page.waitForTimeout(1500);
    });
    row[`rowDrag${rate}x`] = {
      ...stats(gaps),
      sentBytes: await sentBytes(page),
    };
    // A stage in view, 200px right.
    const rects = await dialog
      .getByRole("button", { name: / stage of / })
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    const bar = rects.find(
      (r) =>
        r.x > 400 && r.y > 250 + rate * 40 && r.x + r.width < 1200 && r.y < 900,
    );
    if (bar) {
      const at = {
        x: bar.x + Math.min(10, bar.width / 2),
        y: bar.y + bar.height / 2,
      };
      await page.evaluate(() => (window.__sent = 0));
      gaps = await frames(page, async () => {
        await drag(page, at, { x: at.x + 200, y: at.y });
        await page.waitForTimeout(800);
      });
      row[`barDrag${rate}x`] = {
        ...stats(gaps),
        sentBytes: await sentBytes(page),
      };
    }
    gaps = await frames(page, async () => {
      await page.mouse.move(400, 600);
      for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 120);
      for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -120);
      await page.waitForTimeout(300);
    });
    row[`scroll${rate}x`] = stats(gaps);
  }
  console.log(JSON.stringify(row));
  await context.close();
}
await browser.close();
