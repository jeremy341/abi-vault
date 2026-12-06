/*
 * "Beträge verbergen": marks every element that shows money so CSS can blur it.
 * It works on what is on screen instead of on the components, so no page has to opt in and
 * a new page cannot forget. It errs on the side of hiding: any German decimal with two
 * places counts as money. Styles: app/styles/shell.css, "Hidden amounts".
 */

const SPACE = "[\\s\\u00a0\\u202f]";
const CURRENCY = "(?:€|\\$|£|EUR(?![a-zäöü])|Euro(?![a-zäöü])|CHF(?![a-z])|US\\$)";
const MONEY = new RegExp(
  [
    /* 12 €, 1.234,56 €, 1,5k €, 3 Tsd. € */
    `\\d(?:${SPACE}?(?:k|Tsd\\.|Mio\\.))?${SPACE}?${CURRENCY}`,
    /* € 12, EUR -4 */
    `${CURRENCY}${SPACE}?[−+\\-]?\\d`,
    /* 1.234,56 without a symbol (tables, form values); not 12,50 % */
    `\\d,\\d{2}(?![\\d,])(?!${SPACE}?%)`,
  ].join("|"),
);

/* Cheap test for text that may be (part of) an amount, also when React split it into pieces. */
const HINT = /[€$£]|EUR|Euro|CHF|\d,\d\d/;

export function containsMoney(text: string) {
  return MONEY.test(text);
}

const MARK = "data-money";
const TITLE = "data-money-title";
const READY = "data-private-ready";
/* An amount split over several elements is short; never mark a whole block because of one. */
const SPLIT_LIMIT = 48;
const SKIP = "script, style, noscript, title";

function ownText(element: Element) {
  let text = "";
  for (const node of element.childNodes) if (node.nodeType === 3) text += node.nodeValue ?? "";
  return text;
}

/** The element to blur for one text node: its parent, or the closest ancestor that holds the whole amount. */
function targetOf(node: Node) {
  const parent = node.parentElement;
  if (!parent || !HINT.test(node.nodeValue ?? "") || parent.closest(SKIP)) return null;
  if (containsMoney(ownText(parent))) return parent;
  let candidate: Element | null = parent;
  for (let depth = 0; candidate && depth < 3; depth += 1, candidate = candidate.parentElement) {
    const text = candidate.textContent ?? "";
    if (text.length > SPLIT_LIMIT) return null;
    if (containsMoney(text)) return candidate;
  }
  return null;
}

function markText(node: Node) {
  targetOf(node)?.setAttribute(MARK, "");
}

/* Hover titles would show the amount in clear text, so they step aside until amounts show again. */
function markAttributes(element: Element) {
  const title = element.getAttribute("title");
  if (title && containsMoney(title)) {
    element.setAttribute(TITLE, title);
    element.removeAttribute("title");
  }
  if (element.tagName === "INPUT" || element.tagName === "TEXTAREA") {
    element.toggleAttribute(MARK, containsMoney((element as HTMLInputElement).value ?? ""));
  }
}

function scan(root: Node) {
  if (root.nodeType === 3) {
    markText(root);
    return;
  }
  if (root.nodeType !== 1) return;
  const element = root as Element;
  markAttributes(element);
  element.querySelectorAll("[title], input, textarea").forEach(markAttributes);
  const walker = element.ownerDocument.createTreeWalker(element, 4 /* text nodes */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) markText(node);
}

/** An element whose text changed: forget the old verdict and look again. */
function refresh(element: Element) {
  if (element.tagName !== "INPUT" && element.tagName !== "TEXTAREA") element.removeAttribute(MARK);
  for (const node of element.childNodes) if (node.nodeType === 3) markText(node);
  /* A split amount may now be complete one level up. */
  if (!element.hasAttribute(MARK) && containsMoney(element.textContent ?? "") && (element.textContent ?? "").length <= SPLIT_LIMIT) {
    element.setAttribute(MARK, "");
  }
}

/** Marks the document and keeps marking it. Runs before paint, so new content never shows first. */
export function startMoneyMask(doc: Document) {
  const root = doc.documentElement;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") {
        const parent = record.target.parentElement;
        if (parent) refresh(parent);
      } else if (record.type === "attributes") {
        markAttributes(record.target as Element);
      } else {
        record.addedNodes.forEach(scan);
        if (record.target.nodeType === 1 && record.target !== doc.body) refresh(record.target as Element);
      }
    }
  });
  observer.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["title"] });
  const field = (event: Event) => {
    const target = event.target as Element | null;
    if (target?.nodeType === 1) markAttributes(target);
  };
  doc.addEventListener("input", field, true);
  doc.addEventListener("focusout", field, true);
  scan(doc.body);
  root.setAttribute(READY, "");

  return () => {
    observer.disconnect();
    doc.removeEventListener("input", field, true);
    doc.removeEventListener("focusout", field, true);
    root.removeAttribute(READY);
    doc.querySelectorAll(`[${MARK}]`).forEach((element) => element.removeAttribute(MARK));
    doc.querySelectorAll(`[${TITLE}]`).forEach((element) => {
      element.setAttribute("title", element.getAttribute(TITLE) ?? "");
      element.removeAttribute(TITLE);
    });
  };
}
