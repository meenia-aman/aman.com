import { cp, mkdir } from "node:fs/promises";

const fonts = new URL("../node_modules/@excalidraw/excalidraw/dist/prod/fonts/", import.meta.url);
const destination = new URL("../public/excalidraw-assets/fonts/", import.meta.url);

await mkdir(destination, { recursive: true });
await cp(fonts, destination, { recursive: true });
