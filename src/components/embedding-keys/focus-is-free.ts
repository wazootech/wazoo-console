/**
 * focusIsFree is false while the person is somewhere else on the page, for
 * example typing in the other form. `inside` is a part that may lose the focus.
 */
export function focusIsFree(inside?: HTMLElement | null): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !!inside?.contains(active);
}
