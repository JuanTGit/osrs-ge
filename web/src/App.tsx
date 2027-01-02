// The sidebar, the page for each address, and your offer slots.

import {
	BrowserRouter,
	Link,
	Navigate,
	Route,
	Routes,
	useLocation,
} from "react-router";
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

export function App() {
	return (
		<BrowserRouter>
			<TrackingProvider>
				<SlotsProvider>
					<Sidebar />
					<div className="page">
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
				</SlotsProvider>
			</TrackingProvider>
		</BrowserRouter>
	);
}
