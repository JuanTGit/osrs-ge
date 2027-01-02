import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const SERVER = "http://localhost:3000"; // src/main.ts

export default defineConfig({
	plugins: [react()],
	server: {
		proxy: { "/items": SERVER, "/market": SERVER, "/tracked": SERVER },
	},
});
