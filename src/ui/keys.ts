// omp's rows-object views receive each key's raw bytes in `handleInput(data)`.
// Its pi-tui no longer exports Key/matchesKey, but the host's own key decoder
// is reachable at the same internal subpath the views already import for
// `truncate` (`@oh-my-pi/pi-tui/text/width`), so decoding is not reimplemented
// here: a hand-rolled table only ever covers the encodings its author thought
// of, and silently drops the rest — which is exactly how Escape died once the
// host switched the terminal to kitty's keyboard protocol.
import { decodeKey } from "@oh-my-pi/pi-tui/driver/input/keys";

// The decoder takes the terminal's backspace policy; omp drives views with the
// plain DEL/BS reading, so `\b` stays a backspace instead of becoming
// ctrl+backspace.
const DECODE_OPTIONS = { backspaceIsCtrl: false };

export type KeyName =
	| "up"
	| "down"
	| "left"
	| "right"
	| "pageUp"
	| "pageDown"
	| "home"
	| "end"
	| "enter"
	| "escape"
	| "backspace"
	| "tab"
	| "shift+tab"
	| "space"
	| `ctrl+${string}`;

// The wizard drives its lists with these chords; anything else the decoder
// knows (alt layers, delete, ctrl+space) is deliberately not a KeyName, so a
// view falls through to its text branch instead of swallowing the chord.
const CHORDS: Record<string, true> = {
	up: true,
	down: true,
	left: true,
	right: true,
	pageUp: true,
	pageDown: true,
	home: true,
	end: true,
	enter: true,
	escape: true,
	backspace: true,
	tab: true,
	"shift+tab": true,
	space: true,
};

const CTRL_CHORD = /^ctrl\+[a-z]$/;

function isKeyName(id: string): id is KeyName {
	return CHORDS[id] === true || CTRL_CHORD.test(id);
}

/**
 * The chord `data` encodes, or undefined for plain text (which callers append
 * to their own filter). Decoding — legacy bytes, xterm CSI modifiers and
 * kitty's CSI-u form alike — is the host's, so a new encoding needs no change
 * here.
 */
export function keyName(data: string): KeyName | undefined {
	const key = decodeKey(data, DECODE_OPTIONS);
	if (!key) return undefined;
	// With kitty's event reporting on, every keypress arrives twice: press
	// then release. Acting on both would fire the chord a second time.
	if (key.kind === "release") return undefined;
	return isKeyName(key.id) ? key.id : undefined;
}

/**
 * The text `data` contributes to a filter: what the decoder reports as text
 * (which already excludes control bytes, escape sequences and modifier
 * chords), or the raw bytes when they are a printable run such as a bracketed
 * paste that the decoder declines to classify.
 */
export function printableText(data: string): string | undefined {
	const key = decodeKey(data, DECODE_OPTIONS);
	if (key) return key.text;
	const text = data.replace(/\x1b\[20[01]~/g, "");
	if (!text) return undefined;
	// Control bytes, DEL and C1 controls are keys, not text.
	if (/[\x00-\x1f\x7f-\x9f]/.test(text)) return undefined;
	return text;
}
