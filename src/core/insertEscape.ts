// Leaving a text field by typing "jk" (or "kj", "jj") quickly, like vim's `:imap jk <Esc>`.
//
// The first letter is typed as usual, so there's no lag. When the second one follows in time, the
// first is deleted again and the field loses focus.

const TIMEOUT = 300;

interface Last {
  key: string;
  at: number;
  field: Element;
}

export class InsertEscape {
  private seqs: string[] = [];
  private last: Last | null = null;

  /** Sequences separated by spaces, or 'off'. */
  set(value: string): void {
    this.seqs = value === 'off' ? [] : value.split(' ');
    this.last = null;
  }

  /**
   * For every key typed into a field. True: the sequence is complete and its first letter has been
   * deleted, so the caller swallows this key and leaves the field.
   *
   * Only letters typed as Latin count: on a Ukrainian layout the same physical keys type "ол",
   * which is in too many words.
   */
  feed(e: KeyboardEvent, field: Element): boolean {
    const last = this.last;
    this.last = null;
    if (!this.seqs.length || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return false;
    // A password may contain anything; a <select> uses letters to jump between options.
    if ((field instanceof HTMLInputElement && field.type === 'password') || field instanceof HTMLSelectElement) return false;
    if (last && last.field === field && e.timeStamp - last.at <= TIMEOUT && this.seqs.includes(last.key + e.key) && deleteTyped(field, last.key)) {
      return true;
    }
    this.last = { key: e.key, at: e.timeStamp, field };
    return false;
  }
}

/** Deletes the character just typed. False if it isn't there: the page did something else with it. */
function deleteTyped(field: Element, ch: string): boolean {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    const at = field.selectionStart;
    if (at === null) {
      // Email fields hide the caret; number and date fields don't take letters at all.
      if (field.type !== 'email') return true;
      if (!field.value.endsWith(ch)) return false;
    } else if (at !== field.selectionEnd || field.value[at - 1] !== ch) return false;
  } else {
    const root = field.getRootNode() as (Document | ShadowRoot) & { getSelection?: () => Selection | null };
    const sel = root.getSelection?.() ?? document.getSelection();
    const node = sel?.anchorNode;
    if (!sel?.isCollapsed || !(node instanceof Text) || node.data[sel.anchorOffset - 1] !== ch) return false;
  }
  // Goes through the browser's own editing, so the page gets its input events and undo works.
  return document.execCommand('delete');
}
