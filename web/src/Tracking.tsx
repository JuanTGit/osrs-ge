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
	tracked: TrackedItem[] | null; // null until it's known
	problem: string | null; // why the last time didn't work
	load: () => Promise<void>;
	isTracked: (id: number) => boolean | null; // null until it's known
	toggle: (id: number, name: string) => Promise<void>;
}

const TrackingContext = createContext<Tracking | null>(null);

export function useTracking(): Tracking {
	const value = useContext(TrackingContext);
	if (!value) throw new Error("TrackingProvider is missing around this page");
	return value;
}

export const useIsTracked = (id: number) => useTracking().isTracked(id);

// Goes around the whole site, so the same item has the same heart everywhere
export function TrackingProvider({ children }: { children: ReactNode }) {
	const [tracked, setTracked] = useState<TrackedItem[] | null>(null);
	const [message, setMessage] = useState("");

	const [problem, setProblem] = useState<string | null>(null);
	const lastLoad = useRef(0);

	async function load(): Promise<void> {
		const number = ++lastLoad.current;
		try {
			const tracked = await api<TrackedItem[]>("/tracked");
			if (number !== lastLoad.current) return; // a newer one is on its way
			setTracked(tracked);
			setProblem(null);
		} catch (error) {
			if (number === lastLoad.current) setProblem(errorText(error));
		}
	}

	// Without an answer, all hearts are empty
	const isTracked = (id: number) =>
		tracked
			? tracked.some(({ itemId }) => itemId === id)
			: problem === null
				? null
				: false;

	useEffect(() => {
		load();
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
		<TrackingContext value={{ tracked, problem, load, isTracked, toggle }}>
			{children}
			<p className="message" role="status">
				{message}
			</p>
		</TrackingContext>
	);
}

// A button that's filled in while the item is tracked
export function Heart({ id, name }: { id: number; name: string }) {
	const { toggle } = useTracking();
	const isPressed = useIsTracked(id) ?? false;
	const isBusy = useRef(false);

	// Ignores double clicks. Disabling the button would lose the keyboard's place.
	async function press(): Promise<void> {
		if (isBusy.current) return;
		isBusy.current = true;
		await toggle(id, name);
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
