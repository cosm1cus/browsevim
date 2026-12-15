/** What the global key handler should do with a key an overlay looked at. */
export type KeyResult =
  | 'consume' // preventDefault + stop: the overlay handled it
  | 'type'; // stop propagation only: let the default action happen (typing in our own input)

/** A modal UI layer (hints, palette, help) that owns the keyboard while open. */
export interface Overlay {
  handleKey(e: KeyboardEvent, key: string): KeyResult;
  close(): void;
}
