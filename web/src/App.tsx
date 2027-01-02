// The sidebar, the page for each address, and your offer slots.

import { type UIEvent, useLayoutEffect, useRef } from "react";
import {
	BrowserRouter,
	Link,
	Navigate,
	Route,
	Routes,
	useLocation,
	useNavigationType,
} from "react-router";
import { FinderProvider, useFinder } from "./Finder.js";
import { ItemPage } from "./ItemPage.js";
import { PAGES } from "./pages.js";
import { Sidebar } from "./Sidebar.js";
import { SlotStrip } from "./SlotStrip.js";
import { SlotsProvider } from "./Slots.js";
import { TrackingProvider } from "./Tracking.js";

// Keeps old bookmarks working, e.g. /flips?budget=10000000&length=quick
function OldFlipsPage() {
	const { search } = useLocation();
	return <Navigate to={{ pathname: "/", search }} replace />;
}

function MissingPage() {
	return (
		<main>
			<title>Page not found – OSRS item tracker</title>
			<div className="top">
				<h1>This page doesn't exist</h1>
				<Link className="more" to="/">
					See what to flip
				</Link>
			</div>
		</main>
	);
}

function CurrentPage() {
	const page = useRef<HTMLDivElement>(null);
	const { key } = useLocation(); // another one for every visit
	const type = useNavigationType();
	const { tourStep } = useFinder();
	const places = useRef(new Map<string, number>()); // how far each was scrolled

	// The browser's Back button goes to where you were. On a phone, where all of the
	// page scrolls, the browser does that by itself.
	useLayoutEffect(() => {
		const scrolls = page.current?.querySelector(".rows, main.sheet");
		if (type === "POP") scrolls?.scrollTo(0, places.current.get(key) ?? 0);
		if (type !== "PUSH") return;

		// A link opens its page at the top. If the link is gone by then, Tab goes on
		// from the start of the page, in place of the start of the menu.
		window.scrollTo(0, 0);
		scrolls?.scrollTo(0, 0);
		if (document.activeElement === document.body) page.current?.focus();
	}, [key, type]);

	function rememberPlace({ target }: UIEvent): void {
		if (target instanceof HTMLElement && target.matches(".rows, main.sheet")) {
			places.current.set(key, target.scrollTop);
		}
	}

	return (
		<div
			ref={page}
			className="page"
			tabIndex={-1}
			data-tour={tourStep || undefined}
			onScrollCapture={rememberPlace}
		>
			<Routes>
				{PAGES.map(({ path, Page }) => (
					<Route key={path} path={path} element={<Page />} />
				))}
				<Route path="/item" element={<ItemPage />} />
				<Route path="/flips" element={<OldFlipsPage />} />
				<Route path="*" element={<MissingPage />} />
			</Routes>
			<SlotStrip />
		</div>
	);
}

export function App() {
	return (
		<BrowserRouter>
			<TrackingProvider>
				<SlotsProvider>
					<FinderProvider>
						<Sidebar />
						<CurrentPage />
					</FinderProvider>
				</SlotsProvider>
			</TrackingProvider>
		</BrowserRouter>
	);
}
