// The items you track. Every page shows them with the same heart button.

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { api, errorText } from "../../client/page.js";
import { SHAPES } from "../../client/symbols.js";
import type { TrackedItem } from "../../client/tracking.js";

interface Tracking {
	isTracked: (id: number) => boolean | null; // null until it's known
	toggle: (id: number, name: string) => Promise<void>;
}

const TrackingContext = createContext<Tracking | null>(null);

export const useIsTracked = (id: number) =>
	useContext(TrackingContext)?.isTracked(id) ?? null;

// Goes around the whole site, so the same item has the same heart everywhere
export function TrackingProvider({ children }: { children: ReactNode }) {
	const [tracked, setTracked] = useState<TrackedItem[] | null>(null);
	const [message, setMessage] = useState("");

	const load = async () => setTracked(await api<TrackedItem[]>("/tracked"));
	const isTracked = (id: number) =>
		tracked && tracked.some(({ itemId }) => itemId === id);

	useEffect(() => {
		load().catch(() => setTracked([])); // all hearts are empty until you press one
	}, []);

	async function toggle(id: number, name: string): Promise<void> {
		const stop = isTracked(id);
		try {
			if (stop) {
				await api<void>(`/tracked/${id}`, { method: "DELETE" });
			} else {
				await api("/tracked", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ itemId: id }),
				});
			}
			await load();
			setMessage(stop ? `Stopped tracking ${name}.` : `Now tracking ${name}.`);
		} catch (error) {
			const action = stop ? "stop tracking" : "track";
			setMessage(`Couldn't ${action} ${name}. ${errorText(error)}`);
		}
	}

	// It's at the bottom of the page for a few seconds
	useEffect(() => {
		const timer = setTimeout(() => setMessage(""), 5000);
		return () => clearTimeout(timer);
	}, [message]);

	return (
		<TrackingContext value={{ isTracked, toggle }}>
			{children}
			<p className="message" role="status">
				{message}
			</p>
		</TrackingContext>
	);
}

// A button that's filled in while the item is tracked
export function Heart({ id, name }: { id: number; name: string }) {
	const tracking = useContext(TrackingContext);
	const isPressed = useIsTracked(id) ?? false;
	const isBusy = useRef(false);

	// Ignores double clicks. Disabling the button would lose the keyboard's place.
	async function press(): Promise<void> {
		if (isBusy.current) return;
		isBusy.current = true;
		await tracking?.toggle(id, name);
		isBusy.current = false;
	}

	return (
		<button
			type="button"
			className="heart"
			aria-label={`Track ${name}`}
			aria-pressed={isPressed}
			title={isPressed ? "Stop tracking" : "Track this item"}
			onClick={press}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d={SHAPES.heart} />
			</svg>
		</button>
	);
}
