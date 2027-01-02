import { Link, NavLink } from "react-router";
import { Search } from "./Search.js";

export function Sidebar() {
	return (
		<header className="side">
			<Link className="brand" to="/">
				OSRS item tracker
			</Link>
			<Search />
			{/* A page is added here once it works */}
			<nav aria-label="Pages">
				<NavLink to="/" end>
					Flips
				</NavLink>
			</nav>
		</header>
	);
}
