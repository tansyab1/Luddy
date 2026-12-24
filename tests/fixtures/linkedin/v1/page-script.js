/**
 * What the made-up pages do. ASSUMPTION: LinkedIn's own editor and page changes have not been seen
 * (open risk C1). Everything here happens only after a click, a key or changed text.
 */
(() => {
  /** @param {string} selector @param {Event} event */
  const target = (selector, event) =>
    event.target instanceof Element ? event.target.closest(selector) : null;

  /** @param {Element} editor @param {string} text */
  const setText = (editor, text) => editor.replaceChildren(text);

  /** @type {Record<string, (editor: Element) => void>} */
  const afterInput = {
    // An editor that keeps its own model and puts it back. Chrome sends no `beforeinput` for text
    // that a script inserts, so this is the first moment when a page can refuse it.
    reject: (editor) => setText(editor, ""),
    change: (editor) => setText(editor, (editor.textContent ?? "").replaceAll("e", "3")),
    "change-later": (editor) => {
      requestAnimationFrame(() => setText(editor, (editor.textContent ?? "").slice(0, 5)));
    },
  };
  /** @param {Event} event */
  const kindOf = (event) => target("[data-editor]", event)?.getAttribute("data-editor") ?? "";

  addEventListener("input", (event) => {
    const editor = target("[data-editor]", event);
    if (editor) afterInput[kindOf(event)]?.(editor);
  });
  // This one wraps each line in a paragraph, as rich editors do.
  addEventListener("focusin", (event) => {
    const editor = target('[data-editor="paragraphs"]', event);
    if (!editor || editor.firstElementChild) return;
    const line = document.createElement("p");
    line.append(...editor.childNodes, ...(editor.firstChild ? [] : [document.createElement("br")]));
    editor.append(line);
  });

  /** Changes the address and the content without loading a page. @param {string} address */
  async function route(address) {
    const text = await (await fetch(address)).text();
    history.pushState(null, "", address);
    const next = new DOMParser().parseFromString(text, "text/html").querySelector("main");
    if (next) document.querySelector("main")?.replaceWith(document.adoptNode(next));
  }

  addEventListener("click", (event) => {
    const link = target("a[data-route]", event);
    if (link) {
      event.preventDefault();
      void route(link.getAttribute("href") ?? "/feed/");
    }
    // As LinkedIn's own link does it: the rest of the text is there, and the button goes.
    const more = target('[aria-expanded="false"]', event);
    if (more?.textContent === "...see more") {
      // Without the class that cuts the text off. The one of the block around it stays.
      const text = more.previousElementSibling;
      if (text) text.className = more.parentElement?.className ?? "";
      more.remove();
    }
    if (target("[data-close]", event)) target('[role="dialog"]', event)?.remove();
  });

  // Keeps the focus inside, as many dialogs do.
  addEventListener("focusin", (event) => {
    const dialog = document.querySelector("[data-traps-focus]");
    if (!dialog || (event.target instanceof Node && dialog.contains(event.target))) return;
    /** @type {HTMLElement | null} */ (dialog.querySelector("button"))?.focus();
  });
})();
