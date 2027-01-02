import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const SERVER = "http://localhost:3000"; // src/main.ts

// The item page isn't in web/ yet, so links to it open the current one
const currentItemPage: Plugin = {
	name: "current-item-page",
	configureServer({ middlewares }) {
		middlewares.use("/item", (request, response) => {
			response.writeHead(302, { Location: SERVER + request.originalUrl });
			response.end();
		});
	},
};

export default defineConfig({
	plugins: [react(), currentItemPage],
	server: {
		proxy: { "/items": SERVER, "/market": SERVER, "/tracked": SERVER },
	},
});
