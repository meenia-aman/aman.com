declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string;
  }
}

/** Loads the Excalidraw editor in the browser, serving its fonts from this site. */
export async function loadDrawingCanvas() {
  window.EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
  return (await import("./drawing-canvas")).DrawingCanvas;
}
