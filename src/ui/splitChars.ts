export function splitChars(el: HTMLElement): HTMLElement[] {
  const spans: HTMLElement[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (!text.trim()) return;
      const frag = document.createDocumentFragment();
      for (const ch of Array.from(text)) {
        if (/\s/.test(ch)) {
          frag.appendChild(document.createTextNode(ch));
        } else {
          const span = document.createElement('span');
          span.className = 'ch';
          span.textContent = ch;
          spans.push(span);
          frag.appendChild(span);
        }
      }
      node.parentNode?.replaceChild(frag, node);
      return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const children = Array.from(node.childNodes);
      for (const child of children) {
        walk(child);
      }
    }
  };

  walk(el);
  return spans;
}
