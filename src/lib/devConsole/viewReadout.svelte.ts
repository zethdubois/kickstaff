/** Text of the writes page currently in the console, for the header copy button. */
let writesReadout = $state("");

export function setWritesReadout(text: string): void {
	writesReadout = text;
}

export function getWritesReadout(): string {
	return writesReadout;
}
