/** jsdom has no layout. This stands in for `checkVisibility`, which every supported Chrome has. */
function isVisible(element: Element | null): boolean {
  if (!element) return true;
  const { display, visibility } = getComputedStyle(element);
  if (display === "none" || visibility === "hidden" || element.hasAttribute("hidden")) return false;
  return isVisible(element.parentElement);
}

export function installVisibility(): void {
  Element.prototype.checkVisibility = function (this: Element) {
    return this.isConnected && isVisible(this);
  };
}
