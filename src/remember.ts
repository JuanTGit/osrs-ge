/**
 * Wraps a slow download so its result is kept for `maxAge` milliseconds.
 * Requests that arrive during a download share it, and if a new download
 * fails, the old result is used instead.
 */
export function remember<T>(
	maxAge: number,
	download: () => Promise<T>,
): () => Promise<T> {
	let saved: { value: T; at: number } | null = null;
	let pending: Promise<T> | null = null;

	return async () => {
		if (saved && Date.now() - saved.at < maxAge) return saved.value;

		pending ??= download()
			.then((value) => {
				saved = { value, at: Date.now() };
				return value;
			})
			.finally(() => {
				pending = null;
			});

		try {
			return await pending;
		} catch (error) {
			if (saved) return saved.value; // old data beats no data
			throw error;
		}
	};
}
