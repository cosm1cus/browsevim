import { el, uiRoot } from './host';

let statusEl: HTMLDivElement | null = null;
let showcmdEl: HTMLDivElement | null = null;
let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;

/** Bottom-centre pill. Pass null to hide. */
export function setStatus(content: (Node | string)[] | null): void {
  if (!content) {
    statusEl?.remove();
    statusEl = null;
    return;
  }
  if (!statusEl) {
    statusEl = el('div', 'status panel');
    uiRoot().append(statusEl);
  }
  statusEl.replaceChildren(...content);
}

export function statusParts(mode: string, ...rest: (Node | string)[]): (Node | string)[] {
  const parts: (Node | string)[] = [el('span', 'mode', mode)];
  if (rest.length) parts.push(el('span', 'sep'), ...rest);
  return parts;
}

/** Vim's 'showcmd': pending keys / count in the corner. */
export function setShowcmd(text: string): void {
  if (!text) {
    showcmdEl?.remove();
    showcmdEl = null;
    return;
  }
  if (!showcmdEl) {
    showcmdEl = el('div', 'showcmd panel');
    uiRoot().append(showcmdEl);
  }
  showcmdEl.textContent = text;
}

export function toast(message: string, ms = 1400): void {
  clearTimeout(toastTimer);
  toastEl?.remove();
  toastEl = el('div', 'status panel');
  toastEl.append(el('span', undefined, message));
  uiRoot().append(toastEl);
  const t = toastEl;
  toastTimer = window.setTimeout(() => {
    t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.then(() => t.remove());
    if (toastEl === t) toastEl = null;
  }, ms);
}

/** Brief highlight around an element that was just acted on. */
export function flashRect(r: DOMRect): void {
  const ring = el('div', 'ring flash');
  Object.assign(ring.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
  uiRoot().append(ring);
  setTimeout(() => ring.remove(), 450);
}
