// The sidebar, and the page for each address.

import {
	BrowserRouter,
	Link,
	Navigate,
	Route,
	Routes,
	useLocation,
} from "react-router";
import { FlipsPage } from "./FlipsPage.js";
import { Sidebar } from "./Sidebar.js";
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
				<Sidebar />
				<Routes>
					<Route path="/" element={<FlipsPage />} />
					<Route path="/flips" element={<OldFlipsPage />} />
					<Route path="*" element={<MissingPage />} />
				</Routes>
			</TrackingProvider>
		</BrowserRouter>
	);
}
