// Sehr kleiner Allowlist-Sanitizer fuer die per RichTextEditor erzeugten Revision-Texte.
// Bewusst ohne externe Bibliothek (Anforderung: "ganz leicht"), aber trotzdem ueber echtes
// DOM-Parsing statt Regex - Regex-basiertes HTML-Sanitizing ist notorisch unsicher.
// Nur Formatierungs-Tags sind erlaubt, bei <span> nur ein reines "color"-Style, keine Events,
// keine Links/Skripte/Attribute mit "on..."-Handlern etc.

const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'S', 'STRIKE', 'U', 'UL', 'OL', 'LI', 'BR', 'SPAN', 'DIV']);
const COLOR_PATTERN = /^(rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)$/;

function sanitizeNode(node: Node, parent: Node, doc: Document) {
  if (node.nodeType === Node.TEXT_NODE) {
    parent.appendChild(doc.createTextNode(node.textContent || ''));
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as HTMLElement;
  const tag = el.tagName;

  // execCommand('foreColor', ...) erzeugt je nach Browser statt <span style="color:..."> ein
  // Legacy-<font color="..."> Tag (Attribut, keine CSS-Style). Ohne diesen Sonderfall wuerde die
  // Farbe beim Sanitizen stillschweigend verloren gehen, obwohl sie im Editor sichtbar war.
  if (tag === 'FONT') {
    const color = el.getAttribute('color');
    const span = doc.createElement('span');
    if (color && COLOR_PATTERN.test(color)) {
      span.style.color = color;
    }
    for (const child of Array.from(el.childNodes)) {
      sanitizeNode(child, span, doc);
    }
    parent.appendChild(span);
    return;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    // Unbekanntes/unerlaubtes Tag: Kinder trotzdem uebernehmen (z.B. <p> zu <div> degradieren),
    // damit beim Sanitizen kein Text verloren geht.
    for (const child of Array.from(el.childNodes)) {
      sanitizeNode(child, parent, doc);
    }
    return;
  }

  const clean = doc.createElement(tag);

  if (tag === 'SPAN' || tag === 'DIV') {
    const color = el.style?.color;
    if (color && COLOR_PATTERN.test(color)) {
      (clean as HTMLElement).style.color = color;
    }
  }

  for (const child of Array.from(el.childNodes)) {
    sanitizeNode(child, clean, doc);
  }

  parent.appendChild(clean);
}

export function sanitizeHtml(html: string): string {
  if (!html) return '';
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const output = document.implementation.createHTMLDocument('');
  const wrapper = output.createElement('div');

  for (const child of Array.from(parsed.body.childNodes)) {
    sanitizeNode(child, wrapper, output);
  }

  return wrapper.innerHTML;
}
