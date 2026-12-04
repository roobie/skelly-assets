// @ts-check
// A multi-select combobox: a text input that suggests values while it is typed in, and the values picked so far as
// chips that each remove themselves. It follows the ARIA 1.2 editable combobox with a listbox popup, and keeps focus on
// the input while the suggestions are walked with the arrow keys.

let nextId = 0;

/**
 * @template {keyof HTMLElementTagNameMap} Tag
 * @param {Tag} tag
 * @param {Partial<HTMLElementTagNameMap[Tag]>} [props]
 * @param {...(Node | string)} children
 * @returns {HTMLElementTagNameMap[Tag]}
 */
const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** @typedef {{ value: string; text: string; detail?: string | number; title?: string }} Suggestion A value on offer, its text, and the detail and the tooltip beside it. */

// `suggest(text)` returns the values on offer for what is typed so far;
// `textOf(value)` names a picked value; `onChange(values)` runs when the picked values change.
/**
 * @param {object} config
 * @param {string} config.label
 * @param {string} [config.title]
 * @param {(text: string) => readonly Suggestion[]} config.suggest
 * @param {(value: string) => string} config.textOf
 * @param {(values: string[]) => void} config.onChange
 */
export function makeCombobox({ label, title = '', suggest, textOf, onChange }) {
  const id = `combo-${nextId++}`;
  /** @type {string[]} */
  let values = [];
  /** @type {readonly Suggestion[]} */
  let options = [];
  let active = -1;

  const input = element('input', {
    type: 'text',
    id: `${id}-input`,
    className: 'combo-input',
    placeholder: 'Any',
    autocomplete: 'off',
    spellcheck: false,
  });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${id}-list`);
  const list = element('ul', { id: `${id}-list`, className: 'combo-list', hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  const status = element('span', { className: 'combo-status' });
  status.setAttribute('role', 'status');
  const chips = element('span', { className: 'combo-chips' });
  const caption = element('label', { className: 'combo-label', htmlFor: input.id, textContent: label, title });
  const root = element(
    'div',
    { className: 'combo' },
    caption,
    element('div', { className: 'combo-field' }, chips, input),
    list,
    status,
  );

  const open = () => !list.hidden;
  /** @param {number} i */
  const setActive = (i) => {
    active = i;
    const items = [...list.children];
    for (const [n, li] of items.entries()) li.setAttribute('aria-selected', String(n === i));
    if (i < 0) input.removeAttribute('aria-activedescendant');
    else {
      const item = items[i];
      if (!item) throw new Error(`${label} has no suggestion ${i} to make active`);
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView({ block: 'nearest' });
    }
  };
  const close = () => {
    list.hidden = true;
    status.textContent = '';
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  };

  function renderChips() {
    chips.replaceChildren(
      ...values.map((value) => {
        const b = element(
          'button',
          { type: 'button', className: 'combo-chip', title: `Remove ${textOf(value)}` },
          textOf(value),
          element('span', { textContent: '×' }),
        );
        b.setAttribute('aria-label', `Remove ${label}: ${textOf(value)}`);
        b.onclick = () => {
          remove(value);
          input.focus();
        };
        return b;
      }),
    );
  }

  /** @param {string[]} next */
  function change(next) {
    values = next;
    renderChips();
    onChange(values);
  }
  /** @param {string} value */
  const remove = (value) => change(values.filter((v) => v !== value));

  /** @param {number} i */
  function pick(i) {
    const option = options[i];
    if (!option) return;
    input.value = '';
    change([...values, option.value]);
    show(true);
  }

  // The first option is highlighted once the reader types or presses an arrow, not on focus alone.
  /** @param {boolean} highlight */
  function show(highlight) {
    options = suggest(input.value.trim().toLowerCase());
    status.textContent = options.length ? '' : 'No matches';
    list.replaceChildren(
      ...options.map((o, i) => {
        const li = element(
          'li',
          { id: `${id}-opt-${i}`, className: 'combo-option', title: o.title ?? '' },
          o.text,
          ...(o.detail === undefined
            ? []
            : [element('span', { className: 'combo-detail', textContent: String(o.detail) })]),
        );
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.dataset.index = String(i);
        return li;
      }),
    );
    list.hidden = options.length === 0;
    input.setAttribute('aria-expanded', String(options.length > 0));
    setActive(highlight && options.length ? 0 : -1);
  }

  // The mousedown that picks an option is cancelled so the input keeps focus and its list stays open.
  list.addEventListener('mousedown', (e) => {
    e.preventDefault();
    if (!(e.target instanceof Element)) throw new Error(`a press on the ${label} suggestions landed on no element`);
    const option = e.target.closest('[role="option"]');
    if (option instanceof HTMLElement) pick(Number(option.dataset.index));
  });
  input.addEventListener('input', () => show(true));
  input.addEventListener('focus', () => show(false));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open()) {
        show(true);
        return;
      }
      if (options.length)
        setActive(e.key === 'ArrowDown' ? (active + 1) % options.length : (active < 0 ? options.length : active) - 1);
    } else if (e.key === 'Enter') {
      if (open() && active >= 0) {
        e.preventDefault();
        pick(active);
      }
    } else if (e.key === 'Escape') {
      if (open()) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    } else if (e.key === 'Backspace' && !input.value) {
      const last = values.at(-1);
      if (last !== undefined) remove(last);
    }
  });

  return {
    element: root,
    // Replaces the picked values without announcing a change, as when the page restores them from its URL.
    /** @param {readonly string[]} next */
    set(next) {
      values = [...next];
      renderChips();
    },
  };
}
