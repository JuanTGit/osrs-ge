import { useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { PAGES } from "./pages.js";
import { Search } from "./Search.js";
import { TourButton } from "./Tour.js";

export function Sidebar() {
	const menu = useRef<HTMLDivElement>(null);
	const { pathname, key } = useLocation();

	// On a phone the menu scrolls sideways, and this page's link can be out of view
	useEffect(() => {
		menu.current
			?.querySelector("[aria-current]")
			?.scrollIntoView({ block: "nearest", inline: "center" });
	}, [pathname]);

	// The item page isn't in the menu, and belongs to the flips
	function getClass(path: string, isOutline = false): string {
		if (path === "/" && pathname === "/item") return "open";
		return isOutline ? "later" : "";
	}

	return (
		<header className="side">
			<Link className="brand" to="/">
				OSRS item tracker
			</Link>
			{/* Starts again, empty and closed, once it has opened a page */}
			<Search key={pathname === "/item" ? key : pathname} />
			<div ref={menu} className="menu">
				<nav aria-label="Pages">
					{PAGES.map(({ path, name, isOutline }) => (
						<NavLink
							key={path}
							to={path}
							className={getClass(path, isOutline)}
							end
						>
							{name}
							{isOutline && <span className="unseen"> (outline)</span>}
						</NavLink>
					))}
				</nav>
				<TourButton />
			</div>
		</header>
	);
}
