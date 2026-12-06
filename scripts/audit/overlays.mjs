#!/usr/bin/env node
/*
README — Abi Vault overlay audit

Run from any directory:
  node scripts/audit/overlays.mjs --out <capture-folder> [--report docs/ui/overlay-audit.md]

Uses Node built-ins and the existing puppeteer-core runtime used by the repository's
browser helper. It adds no package, Vitest, fixture, or database dependency. The audit
blocks every non-GET browser request, never submits a form, skips destructive actions,
and writes screenshots plus overlay-audit.json under --out.
*/

import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BASE_URL_DEFAULT = "http://localhost:3000";
const PAGE_NAMES = new Set(["page.ts", "page.tsx", "page.js", "page.jsx"]);
const VIEWPORTS = [
  { name: "1440x900", width: 1440, height: 900, mobile: false },
  { name: "1024x768", width: 1024, height: 768, mobile: false },
  { name: "390x844", width: 390, height: 844, mobile: true },
];
const THEMES = ["light", "dark"];
const COLOR_TOKEN_PATTERN = /^(bg-|hero-|text(?:-|$)|ink$|accent(?:-|$)|on-accent$|border(?:-|$)|rule$|fill(?:-|$)|hover$|focus-ring$|success(?:-|$)|warning(?:-|$)|danger(?:-|$)|scrim$|shadow(?:-|$))/;
const OPEN_CUE = /\b(neu|neue|neuer|hinzu|hinzufügen|erfass|bearbeit|edit|filter|filtern|mehr|option|menü|menu|kalender|datum|detail|öffnen|öffne|anzeigen|auswahl|auswähl|konto|kontakt|firma|paket|vorlage|beleg|buchung|transaktion|kasse|team|person|zeitraum|aufgabe|verlauf|ziel|verbindung|bank|mitglied|einlad)\b/i;
const DANGEROUS_CUE = /\b(löschen|lösch|entfern|delete|remove|archivier|archive|stornier|storn|ablehn|widerruf|abschließ|abschli|freigeben|bestätig|confirm|approve|speichern|save|absenden|senden|versend|verschick|einreichen|buchen|zahlung|zurücksetzen|abmelden|sign out|logout)\b/i;
const CLOSE_CUE = /\b(schließen|schlies|abbrechen|cancel|zurück|back|close|verwerfen)\b/i;
const CANDIDATE_SELECTOR = [
  "button:not([disabled])",
  '[role="button"]:not([aria-disabled="true"])',
  '[role="combobox"]:not([aria-disabled="true"])',
  "select:not([disabled])",
  'input[type="date"]:not([disabled])',
  '[aria-haspopup]:not([disabled])',
].join(",");
const OVERLAY_SELECTOR = [
  'dialog[open]', '[role="dialog"]', '[role="alertdialog"]',
  '[role="menu"]', '[role="listbox"]', '[role="tree"]', '[role="grid"]',
  '[data-popup-layer][data-open]', ".ui-dialog-panel", ".ui-menu",
  ".ui-dropdown-menu", ".ui-popup", ".ui-lightbox", '[data-slot="sheet-content"]',
].join(",");
const CHECK_NAMES = [
  "overlayOpened", "pageHorizontalOverflow", "overlayHorizontalOverflow",
  "overlayViewportAndScroll", "footerReachable", "footerTouchTargets44",
  "phoneInputs16px", "accessibleName", "roleAndModalSemantics",
  "initialFocusInside", "tabFocusTrap", "escapeAndFocusReturn",
  "nestedEscapeTopOnly",
  "bodyScrollLock", "wcagContrast", "tokenPaletteColors",
  "nativeWindowDialogs", "consoleErrors",
];
const PRIMITIVE_CHECKS = new Set([
  "overlayHorizontalOverflow", "overlayViewportAndScroll", "footerTouchTargets44",
  "phoneInputs16px", "accessibleName", "roleAndModalSemantics", "initialFocusInside",
  "tabFocusTrap", "escapeAndFocusReturn", "nestedEscapeTopOnly", "bodyScrollLock",
  "tokenPaletteColors",
]);

function parseArgs(argv) {
  const result = { out: "", report: "", base: BASE_URL_DEFAULT, routes: [], timeoutMs: 90000 };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--out" && argv[index + 1]) result.out = argv[++index];
    else if (value === "--report" && argv[index + 1]) result.report = argv[++index];
    else if (value === "--base" && argv[index + 1]) result.base = argv[++index];
    else if (value === "--routes" && argv[index + 1]) result.routes = argv[++index].split(",").map((item) => cleanRoute(item.trim())).filter(Boolean);
    else if (value === "--timeout" && argv[index + 1]) {
      result.timeoutMs = Number(argv[++index]);
      if (!Number.isInteger(result.timeoutMs) || result.timeoutMs < 1000) throw new Error("--timeout must be an integer of at least 1000 milliseconds");
    }
    else if (value === "--help" || value === "-h") result.help = true;
    else throw new Error("Unknown or incomplete argument: " + value);
  }
  return result;
}

function usage() {
  return [
    "Usage: node scripts/audit/overlays.mjs --out <folder> [--report <markdown>] [--base <url>] [--routes /a,/b] [--timeout <ms>]",
    "Example: node scripts/audit/overlays.mjs --out C:/temp/abi-overlay-audit --report docs/ui/overlay-audit.md",
  ].join("\n");
}

function loadPuppeteer() {
  const candidates = [
    "puppeteer-core",
    "C:/Users/jerem/AppData/Local/Temp/opencode/shot-tools/node_modules/puppeteer-core",
  ];
  const errors = [];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      errors.push(candidate + ": " + String(error?.message ?? error));
    }
  }
  throw new Error("Could not load puppeteer-core. Tried:\n" + errors.join("\n"));
}

function browserExecutable() {
  const candidates = [
    process.env.OVERLAY_AUDIT_BROWSER,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) ?? "";
}

async function walkFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walkFiles(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

function cleanRoute(route) {
  const normalized = route.split("?")[0].split("#")[0].replace(/\/+/g, "/");
  if (normalized === "/") return "/";
  return normalized.replace(/\/+$/, "");
}

function routeSegmentsFromPageFile(file) {
  const appRoot = join(ROOT, "app");
  let segments = relative(appRoot, dirname(file)).split(sep).filter(Boolean);
  segments = segments.filter((segment) => !segment.startsWith("@") && !/^\(.+\)$/.test(segment));
  return segments.filter((segment) => !/^\[\[\.\.\.[^\]]+\]\]$/.test(segment) && !/^\(\.\.\.?/.test(segment));
}

function pageFileToRoute(file) {
  const segments = routeSegmentsFromPageFile(file);
  if (segments.some((segment) => /^\[/.test(segment))) return "";
  return cleanRoute("/" + segments.join("/"));
}

function routePatternFromPageFile(file) {
  const segments = routeSegmentsFromPageFile(file);
  let source = "^";
  for (const segment of segments) {
    if (/^\[\[\.\.\.[^\]]+\]\]$/.test(segment)) source += "(?:/.*)?";
    else if (/^\[\.\.\.[^\]]+\]$/.test(segment)) source += "/.+";
    else if (/^\[[^\]]+\]$/.test(segment)) source += "/[^/]+";
    else source += "/" + segment.replace(/[.*+?^{}()|[\]\\]/g, "\\$&");
  }
  source += "/?$";
  return new RegExp(source);
}

async function discoverRoutes() {
  const appRoot = join(ROOT, "app");
  const appFiles = (await walkFiles(appRoot)).filter((file) => {
    const pathSegments = relative(appRoot, file).split(sep);
    return PAGE_NAMES.has(basename(file)) && !pathSegments.includes("api");
  });
  const routes = new Map();
  const routePatterns = [];
  for (const file of appFiles) {
    const relativeFile = "app/" + relative(appRoot, file).split(sep).join("/");
    const route = pageFileToRoute(file);
    if (route) {
      const entry = routes.get(route) ?? { route, sources: [], pageFile: "" };
      entry.sources.push(relativeFile);
      entry.pageFile = relativeFile;
      routes.set(route, entry);
    }
    routePatterns.push(routePatternFromPageFile(file));
  }
  try {
    const navText = await readFile(join(ROOT, "components", "presentation", "navigation.ts"), "utf8");
    for (const match of navText.matchAll(/href\s*:\s*["'](\/[^"']*)["']/g)) {
      const route = cleanRoute(match[1]);
      const entry = routes.get(route) ?? { route, sources: [], pageFile: "" };
      if (!entry.sources.includes("components/presentation/navigation.ts")) entry.sources.push("components/presentation/navigation.ts");
      routes.set(route, entry);
    }
  } catch {
    // The script can still audit app page files if navigation.ts is absent.
  }
  return { routes, routePatterns };
}

async function discoverColorTokens() {
  const css = await readFile(join(ROOT, "app", "styles", "tokens.css"), "utf8");
  const names = new Set();
  for (const match of css.matchAll(/--([a-zA-Z0-9_-]+)\s*:/g)) {
    if (COLOR_TOKEN_PATTERN.test(match[1])) names.add(match[1]);
  }
  return [...names].sort();
}

function routeIsKnown(pathname, routes, patterns) {
  const path = cleanRoute(pathname);
  return routes.has(path) || patterns.some((pattern) => pattern.test(path));
}

function slug(value, maxLength = 56) {
  const clean = String(value || "unnamed")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return clean || "unnamed";
}

function localTime(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(date).replace(",", "") + " Europe/Berlin";
}

function ownerFor(route, overlay, trigger, checkName = "") {
  const evidence = [overlay?.selector, overlay?.classes, trigger?.name, trigger?.selector].join(" ").toLowerCase();
  if (/clerk|\bcl-[a-z]/.test(evidence) || route === "/sign-in" || route === "/sign-up") return "Clerk screens";
  if (/shell-|workspace|arbeitsbereich|\bmehr\b/.test(evidence)) return "shell";
  if (PRIMITIVE_CHECKS.has(checkName)) return "primitives: components/ui, components/kit, app/styles/*.css";
  if (route.startsWith("/dashboard/w/sponsoring")) return "Sponsoring";
  if (route.startsWith("/dashboard")) return "finance pages";
  return "primitives: components/ui, components/kit, app/styles/*.css";
}

function statusLabel(item) {
  if (!item) return "NA";
  if (item.status === "pass") return "PASS";
  if (item.status === "fail") return "FAIL";
  return "NA";
}

function result(status, detail = "", data = undefined) {
  const item = { status, detail };
  if (data !== undefined) item.data = data;
  return item;
}

function checkSuggestion(name) {
  const suggestions = {
    overlayOpened: "Keep the trigger available in this responsive state and connect it to the expected overlay.",
    pageHorizontalOverflow: "Find the widest page descendant and reflow it or contain horizontal scrolling locally.",
    overlayHorizontalOverflow: "Constrain the surface to the viewport and wrap long labels or values.",
    overlayViewportAndScroll: "Constrain the panel to the visual viewport and make long content internally scrollable.",
    footerReachable: "Keep the action footer visible or reachable after scrolling the overlay body.",
    footerTouchTargets44: "Give each footer action a minimum 44 by 44 CSS pixel hit area.",
    phoneInputs16px: "Use at least 16 CSS pixels for input text at 390 pixels wide.",
    accessibleName: "Give the overlay a stable aria-label or aria-labelledby reference.",
    roleAndModalSemantics: "Match the role and aria-modal value to whether the surface is modal.",
    initialFocusInside: "Move focus to an appropriate control inside the overlay when it opens.",
    tabFocusTrap: "Trap Tab and Shift+Tab within modal content until it closes.",
    escapeAndFocusReturn: "Close the overlay on Escape and restore focus to its trigger.",
    nestedEscapeTopOnly: "Ensure Escape closes only the top popup and leaves its parent overlay open.",
    bodyScrollLock: "Lock document scrolling while the modal is open, then restore it on close.",
    wcagContrast: "Adjust token foreground and surface colors to meet the WCAG AA threshold.",
    tokenPaletteColors: "Replace computed non-palette colors with semantic custom properties from app/styles/tokens.css.",
    nativeWindowDialogs: "Replace window.confirm, window.alert, or window.prompt with the app overlay primitives.",
    consoleErrors: "Resolve browser console or page errors raised while opening and using the overlay.",
    routeLoad: "Restore the route/page and rerun after the active rebuild settles.",
  };
  return suggestions[name] || "Review the overlay interaction against the shared design contract.";
}

function priorityFor(name) {
  const priorities = {
    roleAndModalSemantics: 100, accessibleName: 100, initialFocusInside: 95,
    tabFocusTrap: 95, escapeAndFocusReturn: 95, wcagContrast: 95,
    nestedEscapeTopOnly: 95,
    routeLoad: 100, bodyScrollLock: 90, overlayOpened: 90,
    overlayHorizontalOverflow: 85, overlayViewportAndScroll: 85,
    pageHorizontalOverflow: 80, footerReachable: 80, footerTouchTargets44: 75,
    phoneInputs16px: 70, nativeWindowDialogs: 70, consoleErrors: 60, tokenPaletteColors: 40,
  };
  return priorities[name] ?? 50;
}

function escapeCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function scenarioKey(record) {
  return [record.route, record.trigger.key || record.trigger.name, record.name].join("|");
}

function aggregateFindings(records, routeFailures) {
  const findings = new Map();
  for (const record of records) {
    for (const checkName of CHECK_NAMES) {
      const item = record.checks[checkName];
      if (!item || item.status !== "fail") continue;
      const owner = ownerFor(record.route, record.element, record.trigger, checkName);
      const key = [owner, record.route, record.trigger.name, record.name, checkName].join("|");
      const finding = findings.get(key) ?? {
        owner, route: record.route, element: record.element.selector + " (" + record.type + ")",
        trigger: record.trigger.name, overlay: record.name, checkName, severity: priorityFor(checkName),
        failures: 0, scenarios: [], observed: item.detail, screenshot: record.screenshot || "",
      };
      finding.failures += 1;
      finding.scenarios.push(record.viewport + " " + record.theme);
      if (!finding.screenshot && record.screenshot) finding.screenshot = record.screenshot;
      findings.set(key, finding);
    }
  }
  for (const failure of routeFailures) {
    const owner = failure.route === "/sign-in" || failure.route === "/sign-up"
      ? "Clerk screens"
      : failure.route.startsWith("/dashboard/w/sponsoring")
        ? "Sponsoring"
        : failure.route.startsWith("/dashboard") ? "finance pages" : "shell";
    const key = "route|" + failure.route;
    const finding = findings.get(key) ?? {
      owner, route: failure.route, element: "route load", trigger: "route navigation", overlay: "page unavailable",
      checkName: "routeLoad", severity: priorityFor("routeLoad"), failures: 0,
      scenarios: [], observed: failure.error, screenshot: "",
    };
    finding.failures += 1;
    finding.scenarios.push(failure.viewport + " " + failure.theme);
    findings.set(key, finding);
  }
  return [...findings.values()].sort((left, right) =>
    right.severity - left.severity || right.failures - left.failures ||
    left.owner.localeCompare(right.owner) || left.route.localeCompare(right.route),
  );
}

function matrixRecords(data) {
  const records = data.scenarios.flatMap((scenario) => scenario.overlays);
  const overlays = new Map();
  for (const record of records) {
    const key = scenarioKey(record);
    if (!overlays.has(key)) overlays.set(key, record);
  }
  const rows = [];
  for (const [key, exemplar] of overlays) {
    for (const viewport of VIEWPORTS) {
      for (const theme of THEMES) {
        const exact = records.find((record) => scenarioKey(record) === key && record.viewport === viewport.name && record.theme === theme);
        if (exact) {
          rows.push(exact);
          continue;
        }
        const scenario = data.scenarios.find((item) => item.route === exemplar.route && item.viewport === viewport.name && item.theme === theme);
        const attempt = scenario?.triggerAttempts.find((item) => item.key === exemplar.trigger.key);
        const checks = {};
        for (const checkName of CHECK_NAMES) checks[checkName] = result("na", "overlay not exercised at this viewport/theme");
        checks.overlayOpened = attempt
          ? result("fail", attempt.error || "candidate trigger was present but did not open a visible overlay")
          : result("na", "trigger was not rendered in this responsive state");
        rows.push({
          ...exemplar, viewport: viewport.name, theme, screenshot: "",
          checks, measurements: {}, matrixOnly: true,
        });
      }
    }
  }
  return { rows, found: records, overlays };
}

function reportMarkdown(data) {
  const matrix = matrixRecords(data);
  const findings = aggregateFindings(matrix.rows, data.routeFailures);
  let pass = 0;
  let fail = 0;
  let na = 0;
  for (const record of matrix.rows) {
    for (const name of CHECK_NAMES) {
      const status = record.checks[name]?.status;
      if (status === "pass") pass += 1;
      else if (status === "fail") fail += 1;
      else na += 1;
    }
  }
  const uniqueRouteCount = new Set(data.routes.map((item) => item.route)).size;
  const loadedRoutes = new Set(data.scenarios.filter((item) => item.routeState === "loaded").map((item) => item.route));
  const failedRoutes = new Set(data.routeFailures.map((item) => item.route));
  const lines = [
    "# Overlay Audit", "",
    "Generated: " + data.startedLocal + " (UTC " + data.startedAt + ")",
    "",
    "## Method", "",
    "The script builds route candidates from app page files and components/presentation/navigation.ts, then adds same-app route links from rendered pages. Each route is exercised at 1440×900, 1024×768, and 390×844 in light and dark mode. Local mode exposes the app as its local administrator. Clerk-backed signed-in surfaces are not automated; no account was created and no Clerk sign-in was performed.",
    "",
    "Before browser work, the runner performs a read-only GET health check to / and retries once. If the server returns no HTTP response, it records the matrix as skipped and writes the report without attempting every route. The audit opens visible dialog, menu, popover, select, date picker, and sheet triggers without submitting forms. It blocks every non-GET browser request and skips destructive, confirmation, close, and form-submit controls. Native JavaScript dialogs are intercepted and dismissed. Checks cover horizontal overflow, tall overlays and internal scrolling, footer reachability and 44px targets, phone input text size, accessible name, role/aria-modal, focus movement and modal trapping, Escape and focus return, nested Escape behavior, body scroll lock, computed WCAG AA contrast, computed colors compared with the resolved app/styles/tokens.css custom property palette, native dialogs, and browser console errors.",
    "",
    "Contrast uses computed CSS colors and the nearest ancestor background. It does not sample anti-aliased screenshot pixels or model the rendered effect of backdrop blur. The signed-in account menu and Clerk profile/security page are covered by the manual checklist in clerk-manual-check.md.",
    "",
    "## Re-run", "",
    "From the repository root:", "",
    "    node scripts/audit/overlays.mjs --out " + data.outputDirectory + " --report docs/ui/overlay-audit.md",
    "",
    "The supplied output folder receives screenshots and overlay-audit.json. The report is rewritten at the --report path. No database fixtures are created.",
    "",
    "## Summary", "",
    "| Measure | Count |", "| --- | ---: |",
    "| Local server reachable | " + (data.serverHealth.ok ? "yes" : "no") + " |",
    "| Route candidates | " + uniqueRouteCount + " |",
    "| Routes loaded in the viewport/theme matrix | " + loadedRoutes.size + " |",
    "| Routes unavailable or skipped | " + failedRoutes.size + " |",
    "| Failed scenarios | " + data.scenarios.filter((item) => item.routeState !== "loaded").length + " |",
    "| Unique overlays found | " + matrix.overlays.size + " |",
    "| Overlay × viewport × theme rows | " + matrix.rows.length + " |",
    "| Passed checks | " + pass + " |",
    "| Failed checks | " + fail + " |",
    "| Not-applicable checks | " + na + " |",
    "| Native dialogs intercepted | " + data.nativeDialogEvents.length + " |",
    "",
    "Capture folder: " + data.outputDirectory,
    "",
    "## Overlay matrix", "",
    "Each unique overlay has a row for all six viewport/theme combinations. NA means the trigger is not rendered at that responsive state or a check does not apply to that overlay type.",
    "",
    "| Route | Trigger | Overlay name | Type | Viewport | Theme | Open | Page X | Overlay X | Height / scroll | Footer reach | Footer 44px | Phone input 16px | Name | Role / modal | Initial focus | Tab trap | Escape / return | Nested Escape | Body lock | Contrast AA | Token colors | Native JS | Console | Screenshot |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const record of matrix.rows) {
    const c = record.checks;
    const image = record.screenshot ? relative(data.outputDirectory, record.screenshot).split(sep).join("/") : "n/a";
    const cells = [
      record.route, record.trigger.name, record.name || "(unnamed)", record.type,
      record.viewport, record.theme, statusLabel(c.overlayOpened), statusLabel(c.pageHorizontalOverflow),
      statusLabel(c.overlayHorizontalOverflow), statusLabel(c.overlayViewportAndScroll),
      statusLabel(c.footerReachable), statusLabel(c.footerTouchTargets44), statusLabel(c.phoneInputs16px),
      statusLabel(c.accessibleName), statusLabel(c.roleAndModalSemantics), statusLabel(c.initialFocusInside),
      statusLabel(c.tabFocusTrap), statusLabel(c.escapeAndFocusReturn), statusLabel(c.nestedEscapeTopOnly), statusLabel(c.bodyScrollLock),
      statusLabel(c.wcagContrast), statusLabel(c.tokenPaletteColors), statusLabel(c.nativeWindowDialogs),
      statusLabel(c.consoleErrors), image,
    ].map(escapeCell);
    lines.push("| " + cells.join(" | ") + " |");
  }
  if (matrix.rows.length === 0) {
    const emptyMatrix = loadedRoutes.size ? "No overlay was observed" : "No overlay could be inspected because no route loaded";
    lines.push("| " + emptyMatrix + " | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |");
  }

  lines.push("", "## Prioritized findings", "");
  if (findings.length === 0) {
    lines.push("No automated failure was recorded. This does not cover the signed-in Clerk surfaces; follow clerk-manual-check.md.", "");
  } else {
    const owners = ["primitives: components/ui, components/kit, app/styles/*.css", "Clerk screens", "finance pages", "Sponsoring", "shell"];
    for (const owner of owners) {
      const ownerFindings = findings.filter((item) => item.owner === owner);
      if (ownerFindings.length === 0) continue;
      lines.push("### " + owner, "");
      for (const finding of ownerFindings) {
        const screenshot = finding.screenshot ? "; screenshot: " + finding.screenshot : "";
        const instances = finding.scenarios.join(", ");
        lines.push(
          "- **" + finding.checkName + "** — route " + finding.route +
          "; element " + finding.element +
          "; trigger " + (finding.trigger || "n/a") +
          "; observed: " + (finding.observed || "failed") +
          "; expected: pass " + finding.checkName +
          (instances ? " (" + instances + ")" : "") + screenshot +
          "; suggested fix: " + checkSuggestion(finding.checkName) + ".",
        );
      }
      lines.push("");
    }
  }

  lines.push("## Route retries and unavailable pages", "");
  const noteworthy = data.routeLoadHistory.filter((item) => item.attempts >= 2 || !item.ok);
  if (noteworthy.length === 0) lines.push("No route required a retry.", "");
  else {
    lines.push("| Route | Phase | Viewport | Theme | Attempts | Result | Attempt times |", "| --- | --- | --- | --- | ---: | --- | --- |");
    for (const item of noteworthy) {
      const resultText = item.ok ? (item.attempts > 1 ? "loaded after retry" : "loaded") : item.attempts > 0 ? "failed after retry" : "not attempted: server unavailable";
      lines.push("| " + [item.route, item.phase || "matrix", item.viewport, item.theme, item.attempts, resultText, item.attemptTimes.join("; ")].map(escapeCell).join(" | ") + " |");
    }
    lines.push("");
  }
  if (data.nativeDialogEvents.length) {
    lines.push("### Intercepted native JavaScript dialogs", "");
    for (const event of data.nativeDialogEvents) lines.push("- " + event.type + " on " + event.route + " (" + event.viewport + ", " + event.theme + "), intercepted and dismissed: " + event.message);
    lines.push("");
  }
  if (data.blockedWriteRequests.length) {
    lines.push("### Blocked write requests", "");
    lines.push("The audit blocked " + data.blockedWriteRequests.length + " non-GET browser request(s) initiated by candidate controls; no form was submitted.", "");
    for (const item of data.blockedWriteRequests.slice(0, 30)) lines.push("- " + item.method + " " + item.url + " from " + item.route + " via " + (item.trigger || "unknown trigger"));
    if (data.blockedWriteRequests.length > 30) lines.push("- " + (data.blockedWriteRequests.length - 30) + " more request(s) appear in overlay-audit.json.");
    lines.push("");
  }
  lines.push("## Route inventory", "", "| Route | Source | Result |", "| --- | --- | --- |");
  for (const route of data.routes) {
    const loaded = data.scenarios.some((scenario) => scenario.route === route.route && scenario.routeState === "loaded");
    const failed = data.routeFailures.some((failure) => failure.route === route.route);
    lines.push("| " + [route.route, route.sources.join(", "), loaded ? "loaded" : failed ? "failed after retry" : "not loaded"].map(escapeCell).join(" | ") + " |");
  }
  lines.push("", "## Limitations", "");
  lines.push("- Destructive controls and all form submissions were skipped. Concrete invite routes are discovered only when a rendered same-app link exposes their token.");
  lines.push("- A route that failed twice is time-stamped above. Pages were being rebuilt during this run, so rerun failures after the rebuild before treating them as persistent.");
  lines.push("- Screenshots show the opened overlay before keyboard checks. Computed contrast and token comparisons are not pixel-sampled.");
  lines.push("");
  return lines.join("\n");
}

function nativeDialogRecord(route, viewport, theme, trigger, event) {
  const checks = {};
  for (const name of CHECK_NAMES) checks[name] = result(
    name === "overlayOpened" || name === "nativeWindowDialogs" ? "fail" : "na",
    name === "nativeWindowDialogs" ? "window." + event.type + " intercepted and dismissed" : "not a DOM overlay",
  );
  return {
    route, viewport: viewport.name, theme, trigger: { ...trigger },
    key: [route, trigger.key, "window." + event.type].join("|"),
    name: "window." + event.type + "(): " + event.message,
    type: "native JavaScript dialog", owner: ownerFor(route, { classes: "native-dialog", selector: "window." + event.type }, trigger),
    element: { selector: "window." + event.type, classes: "native-dialog", role: "native", ariaModal: "" },
    screenshot: "", checks, measurements: { nativeDialog: event },
  };
}

async function closeBrowser(browser) {
  const child = browser.process();
  let timeout;
  const closed = await Promise.race([
    browser.close().then(() => true).catch(() => true),
    new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 10000); }),
  ]);
  clearTimeout(timeout);
  if (!closed && child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    try { child.kill(); } catch { /* The browser may have exited between the status check and kill. */ }
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2000))]);
  }
}

async function probeServer(baseUrl, timeoutMs) {
  const attempts = [];
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const attemptedAt = localTime();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(baseUrl + "/", { signal: controller.signal, redirect: "manual" });
      const status = response.status;
      await response.body?.cancel().catch(() => {});
      attempts.push({ attempt, attemptedAt, ok: true, status });
      clearTimeout(timer);
      return { ok: true, attempts };
    } catch (error) {
      attempts.push({ attempt, attemptedAt, ok: false, error: String(error?.message ?? error).slice(0, 350) });
      clearTimeout(timer);
      if (attempt < 2) await new Promise((resolveWait) => setTimeout(resolveWait, 250));
    }
  }
  return { ok: false, attempts };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(usage() + "\n");
    return;
  }
  if (!args.out) throw new Error("--out is required.\n" + usage());

  const outputDirectory = resolve(ROOT, args.out);
  const reportPath = args.report ? resolve(ROOT, args.report) : "";
  const baseUrl = args.base.replace(/\/+$/, "");
  const started = new Date();
  await mkdir(outputDirectory, { recursive: true });
  const { routes, routePatterns } = await discoverRoutes();
  const tokenNames = await discoverColorTokens();
  if (args.routes.length) {
    for (const requested of args.routes) {
      const route = cleanRoute(requested);
      if (!routes.has(route)) routes.set(route, { route, sources: ["--routes argument"], pageFile: "" });
    }
  }
  const seedRouteList = [...routes.values()].filter((item) => !args.routes.length || args.routes.includes(item.route)).sort((a, b) => a.route.localeCompare(b.route));
  const serverHealth = await probeServer(baseUrl, Math.min(args.timeoutMs, 15000));
  const puppeteer = loadPuppeteer();
  const executablePath = browserExecutable();
  if (!executablePath) throw new Error("Chrome or Edge was not found. Set OVERLAY_AUDIT_BROWSER to the browser executable.");
  const browser = await puppeteer.launch({
    executablePath, headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  const routeLoadHistory = [];
  const routeFailures = [];
  const scenarios = [];
  const nativeDialogEvents = [];
  const blockedWriteRequests = [];

  async function openPage(context) {
    const page = await browser.newPage();
    const errors = [];
    const blockedRequests = [];
    await page.setViewport({
      width: context.viewport.width, height: context.viewport.height,
      isMobile: context.viewport.mobile, hasTouch: context.viewport.mobile,
      deviceScaleFactor: context.viewport.mobile ? 2 : 1,
    });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: context.theme }]);
    page.on("console", (message) => {
      if (message.type() === "error" || /hydrat/i.test(message.text())) errors.push({ type: message.type(), message: message.text().slice(0, 450) });
    });
    page.on("pageerror", (error) => errors.push({ type: "pageerror", message: String(error?.message ?? error).slice(0, 450) }));
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_BLOCKED_BY_CLIENT") errors.push({ type: "requestfailed", message: request.url().slice(0, 350) + " " + (request.failure()?.errorText ?? "") });
    });
    page.on("response", (response) => {
      if (response.status() >= 500) errors.push({ type: "http", message: String(response.status()) + " " + response.url().slice(0, 350) });
    });
    page.on("dialog", (dialog) => {
      const event = {
        route: context.route, viewport: context.viewport.name, theme: context.theme,
        trigger: context.trigger || "", type: dialog.type(),
        message: String(dialog.message()).slice(0, 450), interceptedAt: localTime(),
      };
      nativeDialogEvents.push(event);
      void (async () => {
        try {
          if (dialog.type() === "alert") await dialog.accept();
          else await dialog.dismiss();
        } catch {
          // A page can navigate while a native prompt is being dismissed.
        }
      })();
    });
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const method = request.method().toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const blocked = {
          route: context.route, viewport: context.viewport.name, theme: context.theme,
          trigger: context.trigger || "", method, url: request.url().slice(0, 450), blockedAt: localTime(),
        };
        blockedRequests.push(blocked);
        blockedWriteRequests.push(blocked);
        void request.abort("blockedbyclient").catch(() => {});
      } else void request.continue().catch(() => {});
    });
    await page.evaluateOnNewDocument((theme) => {
      try { localStorage.setItem("abi-theme", theme); } catch { /* Opaque error page. */ }
    }, context.theme);
    return { page, errors, blockedRequests };
  }

  async function navigate(page, context, phase = "matrix") {
    const history = {
      route: context.route, viewport: context.viewport.name, theme: context.theme, phase,
      attempts: 0, attemptTimes: [], ok: false, retried: false, errors: [],
    };
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      history.attempts = attempt;
      history.attemptTimes.push(localTime());
      if (attempt > 1) history.retried = true;
      try {
      const response = await page.goto(baseUrl + context.route, { waitUntil: "networkidle2", timeout: args.timeoutMs });
        const status = response?.status() ?? 0;
        await page.waitForFunction(() => document.readyState === "complete" || document.readyState === "interactive", { timeout: 15000 }).catch(() => {});
        await new Promise((resolveWait) => setTimeout(resolveWait, 350));
        const rendered = await page.evaluate(() => ({
          path: location.pathname,
          text: (document.body?.innerText || "").slice(0, 1200),
          nextError: Boolean(document.querySelector("nextjs-portal [data-nextjs-dialog],#next-error-h1")),
        })).catch(() => ({ path: "", text: "", nextError: true }));
        const appError = /application error|internal server error|this page could not be found|404:\s*not found/i.test(rendered.text);
        if (status >= 400 || status === 0 || appError || rendered.nextError) {
          throw new Error("HTTP " + (status || "no response") + "; rendered path " + rendered.path + (appError ? "; application/404 error content" : "") + (rendered.nextError ? "; Next error panel" : ""));
        }
        history.ok = true;
        history.finalPath = rendered.path;
        break;
      } catch (error) {
        history.errors.push(String(error?.message ?? error).slice(0, 450));
        if (attempt < 2) {
          await page.goto("about:blank", { waitUntil: "domcontentloaded", timeout: Math.min(10000, args.timeoutMs) }).catch(() => {});
          await new Promise((resolveWait) => setTimeout(resolveWait, 500));
        }
      }
    }
    routeLoadHistory.push(history);
    if (!history.ok && phase === "matrix") {
      routeFailures.push({
        route: context.route, viewport: context.viewport.name, theme: context.theme,
        error: history.errors.join(" | ") || "route did not load",
        attemptedAt: history.attemptTimes.join("; "),
      });
    }
    return history;
  }

  async function collectLinkedRoutes(page, sourceRoute) {
    const hrefs = await page.$$eval("a[href]", (anchors) => anchors.map((anchor) => anchor.href));
    for (const href of hrefs) {
      let url;
      try { url = new URL(href); } catch { continue; }
      if (url.origin !== new URL(baseUrl).origin || !routeIsKnown(url.pathname, routes, routePatterns)) continue;
      const route = cleanRoute(url.pathname);
      const entry = routes.get(route) ?? { route, sources: [], pageFile: "" };
      const source = "rendered link from " + sourceRoute;
      if (!entry.sources.includes(source)) entry.sources.push(source);
      routes.set(route, entry);
    }
  }

  async function preflightRoutes() {
    const pending = (args.routes.length ? [...args.routes] : [...routes.keys()]).sort();
    const scanned = new Set();
    while (pending.length) {
      const route = pending.shift();
      if (scanned.has(route)) continue;
      scanned.add(route);
      process.stdout.write("  Discovering routes from " + route + "...\n");
      const context = { route, viewport: VIEWPORTS[0], theme: "light", trigger: "route discovery" };
      const { page } = await openPage(context);
      try {
        const loaded = await navigate(page, context, "route discovery");
        if (!loaded.ok) continue;
        await collectLinkedRoutes(page, route);
        if (!args.routes.length) {
          for (const candidate of routes.keys()) if (!scanned.has(candidate) && !pending.includes(candidate)) pending.push(candidate);
        }
      } finally {
        await page.close().catch(() => {});
      }
    }
  }

  async function overlayInfos(page) {
    return page.$$eval(OVERLAY_SELECTOR, (elements) => {
      function visible(element) {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || 1) > 0.01 && rect.width > 0 && rect.height > 0;
      }
      function path(element) {
        const parts = [];
        let current = element;
        while (current && current !== document.body) {
          const parent = current.parentElement;
          if (!parent) break;
          const peers = [...parent.children].filter((item) => item.tagName === current.tagName);
          parts.unshift(current.tagName.toLowerCase() + ":nth-of-type(" + (peers.indexOf(current) + 1) + ")");
          current = parent;
        }
        return "body > " + parts.join(" > ");
      }
      function name(element) {
        const aria = element.getAttribute("aria-label");
        if (aria?.trim()) return aria.trim();
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
          const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ").trim();
          if (text) return text;
        }
        const heading = element.querySelector("h1,h2,h3,[data-slot='sheet-title']");
        if (heading?.innerText?.trim()) return heading.innerText.trim();
        return (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 100);
      }
      const result = [];
      const seen = new Set();
      for (const element of elements) {
        if (!visible(element)) continue;
        const classes = typeof element.className === "string" ? element.className : "";
        const role = element.getAttribute("role") || (element.tagName.toLowerCase() === "dialog" ? "dialog" : "");
        const label = name(element);
        const key = [role, element.getAttribute("aria-label") || "", element.getAttribute("aria-labelledby") || "", classes, label].join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({
          selector: path(element), role, name: label, classes,
          ariaModal: element.getAttribute("aria-modal") || "",
          dataSlot: element.getAttribute("data-slot") || "",
          key,
        });
      }
      return result;
    });
  }

  async function candidates(page, scope = "body") {
    return page.evaluate((selector, scopeSelector) => {
      const root = document.querySelector(scopeSelector);
      if (!root) return [];
      function visible(element) {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0 && !element.closest("[aria-hidden='true']");
      }
      function name(element) {
        const aria = element.getAttribute("aria-label");
        if (aria?.trim()) return aria.trim();
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
          const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ").trim();
          if (text) return text;
        }
        const title = element.getAttribute("title");
        if (title?.trim()) return title.trim();
        const placeholder = element.getAttribute("placeholder");
        if (placeholder?.trim()) return placeholder.trim();
        return (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 100);
      }
      function path(element) {
        const parts = [];
        let current = element;
        while (current && current !== document.body) {
          const parent = current.parentElement;
          if (!parent) break;
          const peers = [...parent.children].filter((item) => item.tagName === current.tagName);
          parts.unshift(current.tagName.toLowerCase() + ":nth-of-type(" + (peers.indexOf(current) + 1) + ")");
          current = parent;
        }
        return "body > " + parts.join(" > ");
      }
      const cue = /\b(neu|neue|neuer|hinzu|hinzufügen|erfass|bearbeit|edit|filter|filtern|mehr|option|menü|menu|kalender|datum|detail|öffnen|öffne|anzeigen|auswahl|auswähl|konto|kontakt|firma|paket|vorlage|beleg|buchung|transaktion|kasse|team|person|zeitraum|aufgabe|verlauf|ziel|verbindung|bank|mitglied|einlad)\b/i;
      const dangerous = /\b(löschen|lösch|entfern|delete|remove|archivier|archive|stornier|storn|ablehn|widerruf|abschließ|abschli|freigeben|bestätig|confirm|approve|speichern|save|absenden|senden|versend|verschick|einreichen|buchen|zahlung|zurücksetzen|abmelden|sign out|logout)\b/i;
      const close = /\b(schließen|schlies|abbrechen|cancel|zurück|back|close|verwerfen)\b/i;
      const output = [];
      const occurrences = new Map();
      for (const element of root.querySelectorAll(selector)) {
        if (!visible(element) || element.matches(":disabled") || element.getAttribute("aria-disabled") === "true") continue;
        if (element.tagName === "A") continue;
        const type = (element.getAttribute("type") || "").toLowerCase();
        const submitsForm = Boolean(element.form && (
          (element.tagName === "BUTTON" && element.type === "submit") ||
          (element.tagName === "INPUT" && ["submit", "image"].includes(element.type))
        ));
        if (type === "submit" || type === "reset" || submitsForm) continue;
        const label = name(element);
        const role = element.getAttribute("role") || "";
        const classes = typeof element.className === "string" ? element.className : "";
        const slot = element.getAttribute("data-slot") || "";
        const hasPopup = Boolean(element.getAttribute("aria-haspopup"));
        const control = role === "combobox" || element.tagName === "SELECT" || element.matches('input[type="date"]') || /ui-date-trigger|ui-select|ui-dropdown-trigger|trigger/i.test(classes + " " + slot);
        if (!hasPopup && !control && !cue.test(label)) continue;
        if (close.test(label) || dangerous.test(label)) continue;
        const occurrenceKey = label.toLowerCase();
        const occurrence = occurrences.get(occurrenceKey) || 0;
        occurrences.set(occurrenceKey, occurrence + 1);
        output.push({
          selector: path(element), name: label || "(unnamed)", role,
          classes, dataSlot: slot, hasPopup, strong: hasPopup || control,
          occurrence, key: occurrenceKey + "#" + occurrence,
        });
      }
      return output;
    }, CANDIDATE_SELECTOR, scope);
  }

  async function clickTrigger(page, trigger, context) {
    context.trigger = trigger.name;
    const beforePath = await page.evaluate(() => location.pathname);
    const previous = await overlayInfos(page);
    const counts = new Map();
    for (const item of previous) counts.set(item.key, (counts.get(item.key) || 0) + 1);
    const nativeStart = nativeDialogEvents.length;
    try {
      const element = await page.$(trigger.selector);
      if (!element) return { opened: [], nativeStart, error: "trigger selector no longer exists", beforePath, afterPath: beforePath };
      await element.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
      await element.click({ delay: 25 });
      await new Promise((resolveWait) => setTimeout(resolveWait, 400));
    } catch (error) {
      return { opened: [], nativeStart, error: String(error?.message ?? error).slice(0, 350), beforePath, afterPath: beforePath };
    }
    const afterPath = await page.evaluate(() => location.pathname).catch(() => "");
    const current = await overlayInfos(page);
    const opened = [];
    for (const item of current) {
      const count = counts.get(item.key) || 0;
      if (count) counts.set(item.key, count - 1);
      else opened.push(item);
    }
    // A composite popup can expose both a dialog and its descendant listbox.
    // Measure it once because closing the dialog removes both elements.
    const roots = opened.filter((item) =>
      !opened.some((parent) => item.selector.startsWith(parent.selector + " > ")),
    );
    return { opened: roots, nativeStart, beforePath, afterPath };
  }

  function overlayType(info) {
    const classes = info.classes.toLowerCase();
    if (classes.includes("shell-sheet") || info.dataSlot === "sheet-content" || classes.includes("data-variant-sheet")) return "sheet";
    if (classes.includes("ui-dialog-panel")) return classes.includes("variant-sheet") ? "sheet" : "dialog";
    if (classes.includes("ui-lightbox")) return "lightbox";
    if (classes.includes("ui-calendar")) return "calendar";
    if (info.role === "menu" || classes.includes("ui-menu") || classes.includes("ui-dropdown-menu")) return "menu";
    if (info.role === "listbox" || classes.includes("ui-options")) return "select";
    if (info.role === "alertdialog") return "alertdialog";
    if (info.role === "dialog" || info.ariaModal === "true") return info.ariaModal === "true" ? "dialog" : "popover-dialog";
    return "popover";
  }

  async function measure(page, selector, palette) {
    return page.$eval(selector, (root, colors) => {
      function visible(element) {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || 1) > 0.01 && rect.width > 0 && rect.height > 0;
      }
      function path(element) {
        const parts = [];
        let current = element;
        while (current && current !== document.body) {
          const parent = current.parentElement;
          if (!parent) break;
          const peers = [...parent.children].filter((item) => item.tagName === current.tagName);
          parts.unshift(current.tagName.toLowerCase() + ":nth-of-type(" + (peers.indexOf(current) + 1) + ")");
          current = parent;
        }
        return "body > " + parts.join(" > ");
      }
      function rgba(value) {
        const match = String(value).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)%?)?\s*\)/i);
        if (match) {
          const alpha = match[4] === undefined ? 1 : Number(match[4]) / (String(value).includes("%") ? 100 : 1);
          return [Number(match[1]), Number(match[2]), Number(match[3]), alpha];
        }
        const srgb = String(value).match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/i);
        if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, srgb[4] === undefined ? 1 : Number(srgb[4])];
        return null;
      }
      function norm(value) {
        const parsed = rgba(value);
        return parsed ? parsed.map((item, index) => Math.round(item * (index === 3 ? 1000 : 1)) / (index === 3 ? 1000 : 1)).join(",") : String(value).trim().toLowerCase();
      }
      function inPalette(value) {
        return colors.some((color) => norm(color) === norm(value));
      }
      function composite(front, back) {
        const alpha = Math.max(0, Math.min(1, front[3]));
        return [front[0] * alpha + back[0] * (1 - alpha), front[1] * alpha + back[1] * (1 - alpha), front[2] * alpha + back[2] * (1 - alpha), 1];
      }
      function bgFor(element) {
        const chain = [];
        let current = element;
        while (current) {
          const color = rgba(getComputedStyle(current).backgroundColor);
          if (color && color[3] > 0) chain.push(color);
          if (current === document.documentElement) break;
          current = current.parentElement;
        }
        let background = document.documentElement.classList.contains("dark") ? [10, 10, 10, 1] : [255, 255, 255, 1];
        for (let index = chain.length - 1; index >= 0; index -= 1) background = composite(chain[index], background);
        return background;
      }
      function channel(value) {
        const c = Math.max(0, Math.min(255, value)) / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      }
      function lum(rgb) {
        return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
      }
      function contrast(a, b) {
        const first = lum(a);
        const second = lum(b);
        return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
      }
      function name(element) {
        const aria = element.getAttribute("aria-label");
        if (aria?.trim()) return aria.trim();
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
          const value = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ").trim();
          if (value) return value;
        }
        const title = element.getAttribute("title");
        if (title?.trim()) return title.trim();
        const heading = element.querySelector("h1,h2,h3,[data-slot='sheet-title']");
        if (heading?.innerText?.trim()) return heading.innerText.trim();
        return (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120);
      }
      function accessibleName(element) {
        const aria = element.getAttribute("aria-label");
        if (aria?.trim()) return aria.trim();
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
          const value = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ").trim();
          if (value) return value;
        }
        return element.getAttribute("title")?.trim() || "";
      }
      const rect = root.getBoundingClientRect();
      const role = root.getAttribute("role") || (root.tagName.toLowerCase() === "dialog" ? "dialog" : "");
      const ariaModal = root.getAttribute("aria-modal") || "";
      const pageOverflow = document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1;
      const elementOverflow = root.scrollWidth > root.clientWidth + 1;
      const visualOverflow = [...root.querySelectorAll("*")].some((child) => {
        if (!visible(child)) return false;
        const childRect = child.getBoundingClientRect();
        return childRect.left < rect.left - 2 || childRect.right > rect.right + 2;
      });
      const tooTall = rect.height > innerHeight + 1;
      const scrollable = [root, ...root.querySelectorAll("*")].some((element) => {
        const style = getComputedStyle(element);
        return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1;
      });
      const footer = root.querySelector(".ui-modal-foot,footer,[data-slot='sheet-footer'],.shell-foot");
      const footerControls = footer ? [...footer.querySelectorAll("button:not([disabled]),a[href],[role='button']")].filter(visible) : [];
      const oldScroll = [];
      let footerReachable = null;
      if (footerControls.length) {
        for (const control of footerControls) {
          let ancestor = control.parentElement;
          while (ancestor && ancestor !== root.parentElement) {
            const style = getComputedStyle(ancestor);
            if (/(auto|scroll)/.test(style.overflowY) && ancestor.scrollHeight > ancestor.clientHeight + 1) oldScroll.push([ancestor, ancestor.scrollTop]);
            if (ancestor === root) break;
            ancestor = ancestor.parentElement;
          }
          control.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
        footerReachable = footerControls.every((control) => {
          const itemRect = control.getBoundingClientRect();
          const footRect = footer.getBoundingClientRect();
          return itemRect.width > 0 && itemRect.height > 0 && itemRect.top >= footRect.top - 2 && itemRect.bottom <= footRect.bottom + 2 && itemRect.bottom <= innerHeight + 2;
        });
        for (const [element, top] of oldScroll) element.scrollTop = top;
      }
      const footerSizes = footerControls.map((control) => {
        const controlRect = control.getBoundingClientRect();
        return { name: name(control), width: Math.round(controlRect.width), height: Math.round(controlRect.height) };
      });
      const inputs = [...root.querySelectorAll('input:not([type="hidden"]),textarea,select,[role="combobox"]')].filter(visible).map((element) => ({
        name: element.getAttribute("aria-label") || element.getAttribute("placeholder") || element.labels?.[0]?.innerText?.trim() || element.tagName.toLowerCase(),
        size: parseFloat(getComputedStyle(element).fontSize),
      }));
      const tokenIssues = [];
      for (const element of [root, ...root.querySelectorAll("*")]) {
        if (!visible(element) || element.getAttribute("aria-hidden") === "true") continue;
        const style = getComputedStyle(element);
        const values = [
          ["color", style.color], ["background-color", style.backgroundColor],
          ["text-decoration-color", style.textDecorationColor], ["caret-color", style.caretColor],
        ];
        if (element.namespaceURI === "http://www.w3.org/2000/svg") values.push(["fill", style.fill], ["stroke", style.stroke]);
        if (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) values.push(["outline-color", style.outlineColor]);
        for (const side of ["top", "right", "bottom", "left"]) {
          if (parseFloat(style["border" + side[0].toUpperCase() + side.slice(1) + "Width"]) > 0 && style["border" + side[0].toUpperCase() + side.slice(1) + "Style"] !== "none") {
            values.push(["border-" + side + "-color", style["border" + side[0].toUpperCase() + side.slice(1) + "Color"]]);
          }
        }
        for (const [property, value] of values) {
          const parsed = rgba(value);
          if (!parsed || parsed[3] <= 0 || inPalette(value)) continue;
          tokenIssues.push({ selector: path(element), property, value, text: (element.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80) });
        }
        const shadowColors = style.boxShadow.match(/rgba?\([^)]*\)/gi) || [];
        for (const value of shadowColors) {
          const parsed = rgba(value);
          if (parsed && parsed[3] > 0 && !inPalette(value)) tokenIssues.push({ selector: path(element), property: "box-shadow", value, text: (element.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80) });
        }
      }
      const contrastIssues = [];
      const leafText = [...root.querySelectorAll("*")].filter((element) => visible(element) && element.childElementCount === 0 && element.getAttribute("aria-hidden") !== "true" && (element.innerText || element.textContent || "").trim());
      const textControls = [...root.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]),textarea,select')].filter(visible);
      for (const element of [...new Set([...leafText, ...textControls])]) {
        const style = getComputedStyle(element);
        const foreground = rgba(style.color);
        if (!foreground) continue;
        const background = bgFor(element);
        const shown = composite(foreground, background);
        const ratio = contrast(shown, background);
        const size = parseFloat(style.fontSize);
        const weight = parseInt(style.fontWeight, 10) || 400;
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        const required = large ? 3 : 4.5;
        if (ratio + 0.02 < required) contrastIssues.push({
          selector: path(element),
          text: (element.innerText || element.textContent || element.getAttribute("aria-label") || element.getAttribute("placeholder") || element.labels?.[0]?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 90),
          foreground: style.color,
          background: "rgb(" + background.slice(0, 3).map((value) => Math.round(value)).join(", ") + ")",
          ratio: Math.round(ratio * 100) / 100, required,
        });
      }
      const bodyLocked = [document.documentElement, document.body].some((element) => {
        const style = getComputedStyle(element);
        return ["hidden", "clip"].includes(style.overflowY) || ["hidden", "clip"].includes(style.overflow);
      });
      return {
        role, ariaModal, accessibleName: accessibleName(root), pageOverflow, elementOverflow, visualOverflow,
        rect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
        tooTall, scrollable, internalScroll: scrollable, footerCount: footerControls.length, footerReachable,
        footerSizes, footerTooSmall: footerSizes.filter((item) => item.width < 44 || item.height < 44),
        inputs, inputsTooSmall: inputs.filter((item) => item.size < 16),
        tokenIssues: tokenIssues.slice(0, 50), tokenIssueCount: tokenIssues.length,
        contrastIssues: contrastIssues.slice(0, 30), contrastIssueCount: contrastIssues.length,
        bodyLocked,
      };
    }, palette).catch((error) => ({ error: String(error?.message ?? error) }));
  }

  async function resolvePalette(page) {
    return page.evaluate((names) => {
      const probe = document.createElement("span");
      probe.setAttribute("aria-hidden", "true");
      probe.style.cssText = "position:fixed;left:-10000px;top:-10000px";
      document.body.append(probe);
      const colors = [];
      for (const name of names) {
        const token = "var(--" + name + ")";
        if (name.startsWith("shadow-")) {
          probe.style.boxShadow = "";
          probe.style.setProperty("box-shadow", token);
          const shadow = getComputedStyle(probe).boxShadow;
          colors.push(...(shadow.match(/rgba?\([^)]*\)/gi) || []));
          continue;
        }
        probe.style.color = "";
        probe.style.setProperty("color", token);
        colors.push(getComputedStyle(probe).color);
        probe.style.backgroundColor = "";
        probe.style.setProperty("background-color", token);
        colors.push(getComputedStyle(probe).backgroundColor);
        probe.style.boxShadow = "";
        probe.style.setProperty("box-shadow", token);
        const shadow = getComputedStyle(probe).boxShadow;
        colors.push(...(shadow.match(/rgba?\([^)]*\)/gi) || []));
      }
      probe.remove();
      return [...new Set(colors.filter((value) => value && value !== "rgba(0, 0, 0, 0)"))];
    }, tokenNames);
  }

  async function focusInside(page, selector) {
    return page.evaluate((rootSelector) => {
      const root = document.querySelector(rootSelector);
      return Boolean(root && document.activeElement && (root === document.activeElement || root.contains(document.activeElement)));
    }, selector).catch(() => false);
  }

  async function trapTab(page, selector) {
    const count = await page.$eval(selector, (root) => [...root.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]')].filter((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    }).length).catch(() => 0);
    if (!count) return { ok: false, reason: "no tabbable control inside modal", count: 0 };
    let left = false;
    for (let index = 0; index < count + 2; index += 1) {
      await page.keyboard.press("Tab").catch(() => {});
      const inside = await focusInside(page, selector);
      if (!inside) left = true;
    }
    await page.keyboard.press("Shift+Tab").catch(() => {});
    if (!(await focusInside(page, selector))) left = true;
    return { ok: !left, reason: left ? "focus left the modal during Tab or Shift+Tab" : "", count };
  }

  async function escapeCheck(page, overlaySelector, triggerSelector, parentSelector = "") {
    await page.keyboard.press("Escape").catch(() => {});
    await new Promise((resolveWait) => setTimeout(resolveWait, 360));
    return page.evaluate((overlay, trigger, parent) => {
      const root = document.querySelector(overlay);
      const opener = document.querySelector(trigger);
      const active = document.activeElement;
      return {
        closed: !root,
        focusReturned: Boolean(opener && active && (active === opener || opener.contains(active))),
        parentStillOpen: !parent || Boolean(document.querySelector(parent)),
        triggerExists: Boolean(opener),
      };
    }, overlaySelector, triggerSelector, parentSelector).catch(() => ({ closed: false, focusReturned: false, parentStillOpen: false, triggerExists: false }));
  }

  async function auditOverlay(page, context, trigger, info, parentSelector = "", inspectNested = true) {
    const type = overlayType(info);
    const screenshot = join(
      outputDirectory, slug(context.route, 48),
      context.viewport.name + "-" + context.theme,
      slug(trigger.name, 32) + "-" + slug(info.name || type, 32) + "-" + String(context.ordinal).padStart(2, "0") + ".png",
    );
    await mkdir(dirname(screenshot), { recursive: true });
    const palette = await resolvePalette(page);
    const measurements = await measure(page, info.selector, palette);
    await page.screenshot({ path: screenshot, fullPage: false, captureBeyondViewport: false }).catch(() => {});
    const modal = ["dialog", "alertdialog", "lightbox", "sheet"].includes(type) || measurements.ariaModal === "true";
    const roleCorrect = type === "menu"
      ? measurements.role === "menu" && measurements.ariaModal !== "true"
      : type === "select"
        ? measurements.role === "listbox" && measurements.ariaModal !== "true"
        : ["dialog", "alertdialog", "lightbox", "sheet"].includes(type)
          ? ["dialog", "alertdialog"].includes(measurements.role) && measurements.ariaModal === "true"
          : measurements.role === "dialog" ? measurements.ariaModal !== "true" : measurements.ariaModal !== "true";
    const focus = await focusInside(page, info.selector);
    const nativeStart = nativeDialogEvents.length;
    const checks = {
      overlayOpened: result("pass", "trigger opened a visible " + type),
      pageHorizontalOverflow: result(measurements.pageOverflow ? "fail" : "pass", measurements.pageOverflow ? "document scroll width exceeds viewport width" : "no document-level horizontal overflow"),
      overlayHorizontalOverflow: result(measurements.elementOverflow || measurements.visualOverflow ? "fail" : "pass", measurements.elementOverflow ? "overlay scrollWidth exceeds clientWidth" : measurements.visualOverflow ? "visible descendant extends outside overlay bounds" : "no horizontal overflow"),
      overlayViewportAndScroll: result(measurements.tooTall && !measurements.internalScroll ? "fail" : "pass", measurements.tooTall ? (measurements.internalScroll ? "taller than viewport with internal scrolling" : "height " + measurements.rect.height + "px exceeds viewport without internal scroll") : "overlay fits viewport"),
      footerReachable: measurements.footerCount === 0 ? result("na", "no footer action controls") : result(measurements.footerReachable ? "pass" : "fail", measurements.footerReachable ? "footer actions can be scrolled into view" : "one or more footer actions are outside the reachable footer bounds"),
      footerTouchTargets44: measurements.footerCount === 0 ? result("na", "no footer action controls") : result(measurements.footerTooSmall.length ? "fail" : "pass", measurements.footerTooSmall.length ? measurements.footerTooSmall.map((item) => item.name + " " + item.width + "×" + item.height + "px").join("; ") : "all footer actions are at least 44×44px", measurements.footerTooSmall),
      phoneInputs16px: context.viewport.width !== 390 || measurements.inputs.length === 0
        ? result("na", context.viewport.width !== 390 ? "evaluated only at 390px" : "no visible inputs")
        : result(measurements.inputsTooSmall.length ? "fail" : "pass", measurements.inputsTooSmall.length ? measurements.inputsTooSmall.map((item) => item.name + " " + item.size + "px").join("; ") : "all visible inputs use at least 16px", measurements.inputsTooSmall),
      accessibleName: result(measurements.accessibleName?.trim() ? "pass" : "fail", measurements.accessibleName?.trim() || "no accessible name resolved"),
      roleAndModalSemantics: result(roleCorrect ? "pass" : "fail", "role=" + (measurements.role || "(missing)") + ", aria-modal=" + (measurements.ariaModal || "(missing)") + "; expected " + type + " semantics"),
      initialFocusInside: ["dialog", "alertdialog", "lightbox", "sheet", "menu", "select", "calendar"].includes(type)
        ? result(focus ? "pass" : "fail", focus ? "active focus is inside overlay" : "active focus remains outside overlay")
        : result("na", "passive popover"),
      tabFocusTrap: modal ? result("pending", "checked after nested popups close") : result("na", "non-modal overlay"),
      escapeAndFocusReturn: result("pending", "checked after nested popups close"),
      nestedEscapeTopOnly: result(parentSelector ? "pending" : "na", parentSelector ? "nested popup Escape not checked" : "no parent overlay"),
      bodyScrollLock: modal ? result(measurements.bodyLocked ? "pass" : "fail", measurements.bodyLocked ? "document scrolling is locked" : "html/body overflow is not locked") : result("na", "non-modal overlay"),
      wcagContrast: result(measurements.contrastIssueCount ? "fail" : "pass", measurements.contrastIssueCount ? measurements.contrastIssueCount + " text item(s) below threshold; worst " + measurements.contrastIssues[0]?.ratio + ":1" : "all measured text meets WCAG AA", measurements.contrastIssues),
      tokenPaletteColors: result(measurements.tokenIssueCount ? "fail" : "pass", measurements.tokenIssueCount ? measurements.tokenIssueCount + " computed declarations do not match resolved tokens.css colors" : "measured colors match resolved token palette", measurements.tokenIssues),
      nativeWindowDialogs: result(nativeDialogEvents.length === nativeStart ? "pass" : "fail", nativeDialogEvents.length === nativeStart ? "none raised" : "native JavaScript dialog intercepted"),
      consoleErrors: result(context.errors.length ? "fail" : "pass", context.errors.length ? context.errors.length + " console/page error(s): " + context.errors[0].message : "no console or page errors observed", context.errors),
    };
    const record = {
      route: context.route, viewport: context.viewport.name, theme: context.theme,
      trigger: { ...trigger }, key: [context.route, trigger.key || trigger.name, info.name].join("|"),
      name: info.name || "", type, owner: ownerFor(context.route, info, trigger),
      element: { selector: info.selector, classes: info.classes, role: measurements.role, ariaModal: measurements.ariaModal },
      screenshot, checks, measurements,
    };
    context.scenario.overlays.push(record);

    const nestedEscapeResults = [];
    if (inspectNested) {
      const nested = await candidates(page, info.selector);
      const eligible = nested.filter((item) => item.hasPopup || item.strong || item.role === "combobox");
      for (const childTrigger of eligible) {
        context.trigger = childTrigger.name;
        const nativeBefore = nativeDialogEvents.length;
        const nestedOpen = await clickTrigger(page, childTrigger, context);
        context.scenario.triggerAttempts.push({
          name: childTrigger.name, key: childTrigger.key, selector: childTrigger.selector,
          strong: childTrigger.strong, opened: nestedOpen.opened.length > 0,
          error: nestedOpen.error || "", pathChanged: nestedOpen.afterPath && nestedOpen.afterPath !== nestedOpen.beforePath,
          nested: true,
        });
        if (!nestedOpen.opened.length) {
          if (nativeDialogEvents.length > nativeBefore) context.scenario.overlays.push(nativeDialogRecord(
            context.route, context.viewport, context.theme, childTrigger, nativeDialogEvents[nativeDialogEvents.length - 1],
          ));
          continue;
        }
        for (const childInfo of nestedOpen.opened) {
          context.ordinal += 1;
          const childRecord = await auditOverlay(page, context, childTrigger, childInfo, info.selector, false);
          childRecord.checks.tabFocusTrap = result("na", "non-modal popup nested in parent overlay");
          const nestedEscape = childRecord.checks.escapeAndFocusReturn;
          childRecord.checks.nestedEscapeTopOnly = result(nestedEscape.status, nestedEscape.detail, nestedEscape.data);
          nestedEscapeResults.push(childRecord.checks.nestedEscapeTopOnly);
        }
      }
    }
    if (nestedEscapeResults.length) {
      const passed = nestedEscapeResults.every((item) => item.status === "pass");
      checks.nestedEscapeTopOnly = result(passed ? "pass" : "fail", passed
        ? nestedEscapeResults.length + " nested popup(s) closed on Escape while the parent stayed open"
        : nestedEscapeResults.filter((item) => item.status === "fail").length + " nested popup(s) did not preserve the parent overlay");
    }

    if (modal) {
      const trap = await trapTab(page, info.selector);
      checks.tabFocusTrap = result(trap.ok ? "pass" : "fail", trap.ok ? "Tab and Shift+Tab stayed inside across " + trap.count + " focusable controls" : trap.reason, trap);
    } else checks.tabFocusTrap = result("na", "non-modal overlay");
    const escaped = await escapeCheck(page, info.selector, trigger.selector, parentSelector);
    checks.escapeAndFocusReturn = result(escaped.closed && escaped.focusReturned && escaped.parentStillOpen ? "pass" : "fail",
      "closed=" + escaped.closed + ", focusReturned=" + escaped.focusReturned + ", parentStillOpen=" + escaped.parentStillOpen, escaped);
    return record;
  }

  async function auditScenario(route, viewport, theme) {
    const scenario = {
      route, viewport: viewport.name, width: viewport.width, height: viewport.height, theme,
      routeState: "not-loaded", finalPath: "", overlays: [], triggerAttempts: [],
      pageErrors: [], blockedWriteCount: 0, startedAt: localTime(),
    };
    const context = { route, viewport, theme, trigger: "", errors: scenario.pageErrors };
    const { page, errors, blockedRequests } = await openPage(context);
    try {
      const loaded = await navigate(page, context);
      if (!loaded.ok) {
        scenario.routeState = "failed";
        scenario.pageErrors = errors;
        scenario.blockedWriteCount = blockedRequests.length;
        return scenario;
      }
      scenario.routeState = "loaded";
      scenario.finalPath = loaded.finalPath || route;
      await collectLinkedRoutes(page, route);
      const triggerList = await candidates(page);
      const scanContext = {
        route, viewport, theme, errors,
        scenario, ordinal: 0, trigger: "",
      };
      for (const trigger of triggerList) {
        const element = await page.$(trigger.selector);
        if (!element) continue;
        const nativeBefore = nativeDialogEvents.length;
        const attempt = await clickTrigger(page, trigger, scanContext);
        scenario.triggerAttempts.push({
          name: trigger.name, key: trigger.key, selector: trigger.selector,
          strong: trigger.strong, opened: attempt.opened.length > 0,
          error: attempt.error || "", pathChanged: attempt.afterPath && attempt.afterPath !== attempt.beforePath,
        });
        if (attempt.opened.length) {
          for (const info of attempt.opened) {
            scanContext.ordinal += 1;
            await auditOverlay(page, scanContext, trigger, info);
          }
        } else if (nativeDialogEvents.length > nativeBefore) {
          const event = nativeDialogEvents[nativeDialogEvents.length - 1];
          scenario.overlays.push(nativeDialogRecord(route, viewport, theme, trigger, event));
        } else if (attempt.afterPath && attempt.afterPath !== attempt.beforePath) {
          await page.goto(baseUrl + route, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
        }
      }
      scenario.pageErrors = errors;
      scenario.blockedWriteCount = blockedRequests.length;
      scenario.finishedAt = localTime();
      return scenario;
    } catch (error) {
      scenario.routeState = "scenario-error";
      scenario.error = String(error?.stack ?? error).slice(0, 1200);
      scenario.pageErrors = errors;
      scenario.blockedWriteCount = blockedRequests.length;
      return scenario;
    } finally {
      await page.close().catch(() => {});
    }
  }

  if (serverHealth.ok) {
    try {
    process.stdout.write("Preflighting " + (args.routes.length ? args.routes.length + " selected route(s)" : routes.size + " discovered route(s)") + "...\n");
    await preflightRoutes();
    const routeList = [...routes.values()].filter((item) => !args.routes.length || args.routes.includes(item.route)).sort((a, b) => a.route.localeCompare(b.route));
    for (const entry of routeList) {
      for (const viewport of VIEWPORTS) {
        for (const theme of THEMES) {
          process.stdout.write("Auditing " + entry.route + " at " + viewport.name + " " + theme + "...\n");
          const scenario = await auditScenario(entry.route, viewport, theme);
          scenarios.push(scenario);
          const failed = scenario.overlays.reduce((sum, overlay) => sum + Object.values(overlay.checks).filter((item) => item?.status === "fail").length, 0);
          process.stdout.write("  " + scenario.routeState + "; " + scenario.overlays.length + " overlay case(s); " + failed + " failed check(s)\n");
        }
      }
    }
    } finally {
      await closeBrowser(browser);
    }
  } else {
    const error = "Local server did not return an HTTP response from / after one retry; route matrix skipped.";
    const healthAttemptTimes = serverHealth.attempts.map((item) => item.attemptedAt);
    routeLoadHistory.push({
      route: "/", phase: "server health", viewport: "all", theme: "all",
      attempts: serverHealth.attempts.length, attemptTimes: healthAttemptTimes,
      ok: false, retried: serverHealth.attempts.length > 1,
      errors: serverHealth.attempts.map((item) => item.error || "HTTP " + item.status),
    });
    process.stdout.write("Local server unavailable after one retry; recording route matrix as skipped.\n");
    for (const entry of seedRouteList) {
      for (const viewport of VIEWPORTS) {
        for (const theme of THEMES) {
          const scenario = {
            route: entry.route, viewport: viewport.name, width: viewport.width, height: viewport.height, theme,
            routeState: "failed", finalPath: "", overlays: [], triggerAttempts: [],
            pageErrors: [{ type: "server-health", message: error }], blockedWriteCount: 0,
            error, startedAt: localTime(), finishedAt: localTime(),
          };
          scenarios.push(scenario);
          routeFailures.push({
            route: entry.route, viewport: viewport.name, theme, error,
            attemptedAt: healthAttemptTimes.join("; "),
          });
          routeLoadHistory.push({
            route: entry.route, phase: "matrix skipped", viewport: viewport.name, theme,
            attempts: 0, attemptTimes: [], ok: false, retried: false, errors: [error],
          });
        }
      }
    }
    await closeBrowser(browser);
  }

  const found = scenarios.flatMap((scenario) => scenario.overlays);
  const allStatuses = found.flatMap((overlay) => Object.values(overlay.checks).map((item) => item?.status));
  const output = {
    startedAt: started.toISOString(), startedLocal: localTime(started), finishedAt: new Date().toISOString(),
    outputDirectory, baseUrl, browser: executablePath, tokenNames, serverHealth,
    routes: [...routes.values()].sort((a, b) => a.route.localeCompare(b.route)),
    routeLoadHistory, routeFailures, scenarios, nativeDialogEvents, blockedWriteRequests,
    summary: {
      serverReachable: serverHealth.ok,
      scenarios: scenarios.length,
      loadedScenarios: scenarios.filter((item) => item.routeState === "loaded").length,
      failedScenarios: scenarios.filter((item) => item.routeState !== "loaded").length,
      overlayCases: found.length,
      uniqueOverlays: new Set(found.map(scenarioKey)).size,
      passedChecks: allStatuses.filter((status) => status === "pass").length,
      failedChecks: allStatuses.filter((status) => status === "fail").length,
      notApplicableChecks: allStatuses.filter((status) => status === "na").length,
      nativeDialogsIntercepted: nativeDialogEvents.length,
    },
  };
  const jsonPath = join(outputDirectory, "overlay-audit.json");
  await writeFile(jsonPath, JSON.stringify(output, null, 2) + "\n", "utf8");
  if (reportPath) {
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, reportMarkdown(output), "utf8");
  }
  process.stdout.write("\nAudit finished at " + localTime() + "\n");
  process.stdout.write(JSON.stringify(output.summary, null, 2) + "\n");
  process.stdout.write("JSON: " + jsonPath + "\n");
  if (reportPath) process.stdout.write("Report: " + reportPath + "\n");
}

main().catch((error) => {
  process.stderr.write(String(error?.stack ?? error) + "\n");
  process.exitCode = 1;
});
