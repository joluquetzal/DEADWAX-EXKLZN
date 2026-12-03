// Tiny DOM helpers. Inline styles are kept as CSS strings so they stay close
// to the prototype and are easy to compare with it.

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/**
 * Create an element. `class` sets className, `style` sets cssText,
 * `on<event>` functions become listeners, everything else is an attribute.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key === 'style') el.style.cssText = String(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child != null && child !== false) el.append(child);
  return el;
}

/** Parse a static SVG snippet (our own icons only, never user data). */
export function svg(markup: string): Element {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  const el = t.content.firstElementChild;
  if (!el) throw new Error('empty svg');
  return el;
}
