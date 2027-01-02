// Starts the new front end.

import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans-condensed/latin-400.css";
import "@fontsource/ibm-plex-sans-condensed/latin-500.css";
import "@fontsource/ibm-plex-sans-condensed/latin-600.css";
import "./style.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getElement } from "../../client/page.js";
import { App } from "./App.js";

createRoot(getElement("#root", HTMLDivElement)).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
