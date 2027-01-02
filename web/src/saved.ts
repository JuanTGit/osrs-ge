// Remembers what you picked for your next visit.

export function load(name: string): string | null {
	try {
		return localStorage.getItem(name);
	} catch {
		return null; // the browser doesn't let this site save anything
	}
}

export function save(name: string, value: string): void {
	try {
		localStorage.setItem(name, value);
	} catch {
		// It still works, it just won't be remembered
	}
}
