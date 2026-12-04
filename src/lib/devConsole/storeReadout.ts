/** Full ops-list store as indented text. Collapsed branches in the tree are included. */

function leaf(value: unknown): string {
	if (value == null) return "null";
	if (typeof value === "string") return value;
	return String(value);
}

function render(value: unknown, indent: number): string {
	const pad = "  ".repeat(indent);
	if (Array.isArray(value)) {
		if (value.length === 0) return `${pad}[]`;
		return value
			.map((item, index) => {
				if (item && typeof item === "object") {
					return `${pad}${index}\n${render(item, indent + 1)}`;
				}
				return `${pad}${index}  ${leaf(item)}`;
			})
			.join("\n");
	}
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>);
		if (entries.length === 0) return `${pad}{}`;
		return entries
			.map(([key, item]) => {
				if (item && typeof item === "object") {
					return `${pad}${key}\n${render(item, indent + 1)}`;
				}
				return `${pad}${key}  ${leaf(item)}`;
			})
			.join("\n");
	}
	return `${pad}${leaf(value)}`;
}

export function formatStoreReadout(snapshot: Record<string, unknown>): string {
	if (Object.keys(snapshot).length === 0) return "";
	return `ops lists\n${render(snapshot, 1)}`;
}
