// Finds any item by its name. The results open next to the sidebar.

import {
	type KeyboardEvent,
	type SubmitEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { Link, useNavigate } from "react-router";
import { api, errorText, getItemUrl } from "../../shared/page.js";
import { ItemIcon } from "./ItemIcon.js";
import { Heart } from "./Tracking.js";

interface Item {
	id: number;
	name: string;
	icon: string;
}

interface Results {
	items: Item[];
	note: string; // why there aren't any
}

async function findItems(text: string): Promise<Results> {
	try {
		const query = encodeURIComponent(text);
		const items = await api<Item[]>(`/items/search?q=${query}`);
		return { items, note: "No items match that name." };
	} catch (error) {
		return { items: [], note: `Couldn't search. ${errorText(error)}` };
	}
}

export function Search() {
	const navigate = useNavigate();
	const form = useRef<HTMLFormElement>(null);
	const [text, setText] = useState("");
	const [results, setResults] = useState<Results | null>(null);
	const [isOpen, setIsOpen] = useState(false);
	const query = text.trim();

	// Waits for a short pause in typing before searching
	useEffect(() => {
		if (!query) return;
		let isLatest = true;

		const timer = setTimeout(async () => {
			const found = await findItems(query);
			if (!isLatest) return; // a newer search has started
			setResults(found);
			setIsOpen(true);
		}, 200);

		return () => {
			isLatest = false;
			clearTimeout(timer);
		};
	}, [query]);

	// Clicking or tabbing anywhere else closes the results
	useEffect(() => {
		function closeOutside(event: Event): void {
			if (!form.current?.contains(event.target as Node)) setIsOpen(false);
		}
		document.addEventListener("pointerdown", closeOutside);
		document.addEventListener("focusin", closeOutside);
		return () => {
			document.removeEventListener("pointerdown", closeOutside);
			document.removeEventListener("focusin", closeOutside);
		};
	}, []);

	// Enter opens the first result. The ones on the page can be for older text.
	async function openFirst(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!query) return;
		const found = await findItems(query);
		const [first] = found.items;
		if (first) navigate(getItemUrl(first.name));
		else setResults(found);
	}

	// The up and down arrows move through the results, and Escape closes them
	function handleKey(event: KeyboardEvent<HTMLFormElement>): void {
		const stops = [
			...event.currentTarget.querySelectorAll<HTMLElement>("input, a"),
		];
		if (event.key === "Escape") {
			stops[0]?.focus();
			setIsOpen(false); // last, because focusing the box opens them
			return;
		}

		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step || stops.length < 2) return;
		event.preventDefault();
		// A heart counts as the link next to it
		const { parentElement } = event.target as HTMLElement;
		const current = stops.findIndex(
			(stop) => stop.parentElement === parentElement,
		);
		stops.at((current + step) % stops.length)?.focus();
	}

	return (
		<form
			ref={form}
			className="search"
			role="search"
			onSubmit={openFirst}
			onKeyDown={handleKey}
		>
			<input
				type="search"
				placeholder="Search for an item"
				aria-label="Search for an item"
				autoComplete="off"
				spellCheck={false}
				value={text}
				onChange={(event) => {
					setText(event.target.value);
					if (!event.target.value.trim()) setResults(null);
				}}
				onFocus={() => setIsOpen(true)}
			/>
			{isOpen && results && (
				<ul aria-label="Search results">
					{results.items.map(({ id, name, icon }) => (
						<li key={id}>
							<Link to={getItemUrl(name)}>
								<ItemIcon file={icon} />
								{name}
							</Link>
							<Heart id={id} name={name} />
						</li>
					))}
					{results.items.length === 0 && (
						<li>
							<p>{results.note}</p>
						</li>
					)}
				</ul>
			)}
		</form>
	);
}
