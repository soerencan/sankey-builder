const SVG_NS = "http://www.w3.org/2000/svg";
// 2x for hidpi-crisp output.
const PNG_EXPORT_SCALE = 2;

/** Converts the visible SVG synchronously so download stays in the click handler. */
export function createSvgBlob(svg: SVGSVGElement): Blob {
	const { xml } = snapshotDiagramSvg(svg);
	return new Blob([xml], { type: "image/svg+xml" });
}

export function createPngBlob(svg: SVGSVGElement, signal: AbortSignal): Promise<Blob> {
	const { xml, width, height } = snapshotDiagramSvg(svg);
	return rasterizeSvg(xml, width, height, signal);
}

function svgViewBoxSize(svg: SVGSVGElement): { width: number; height: number } {
	const values = (svg.getAttribute("viewBox") ?? "")
		.trim()
		.split(/[\s,]+/)
		.map(Number);
	if (values.length !== 4 || !values.every(Number.isFinite) || values[2] <= 0 || values[3] <= 0) {
		throw new Error("The diagram SVG has no valid viewBox.");
	}
	return { width: values[2], height: values[3] };
}

/**
 * Makes the on-screen svg standalone: explicit dimensions (a viewBox alone
 * opens at an arbitrary size in a bare viewer) and label colors resolved
 * without the page's theme styles. The background stays transparent.
 */
function snapshotDiagramSvg(svg: SVGSVGElement): { xml: string; width: number; height: number } {
	const style = getComputedStyle(svg);
	const labelColor = style.color;
	const { width, height } = svgViewBoxSize(svg);
	const clone = svg.cloneNode(true) as SVGSVGElement;
	clone.setAttribute("xmlns", SVG_NS);
	clone.setAttribute("width", String(width));
	clone.setAttribute("height", String(height));

	for (const el of Array.from(clone.querySelectorAll('[fill="currentColor"]'))) {
		el.setAttribute("fill", labelColor);
	}
	clone
		.querySelector('[stroke="var(--surface)"]')
		?.setAttribute("stroke", style.getPropertyValue("--surface").trim());

	const xml = new XMLSerializer().serializeToString(clone);
	return { xml: `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`, width, height };
}

function rasterizeAbortError(): DOMException {
	return new DOMException("PNG rasterization was aborted.", "AbortError");
}

/**
 * An abort while the image is loading detaches the img's handlers, stops
 * the pending load, and revokes the object URL, so a browser completion that
 * arrives after destroy can neither settle this promise nor double-revoke.
 */
function rasterizeSvg(
	xml: string,
	width: number,
	height: number,
	signal: AbortSignal,
): Promise<Blob> {
	if (signal.aborted) return Promise.reject(rasterizeAbortError());
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
		// An abort can land in the async gap between onload and toBlob, so
		// both paths may reach revoke.
		let revoked = false;
		const revoke = () => {
			if (revoked) return;
			revoked = true;
			URL.revokeObjectURL(url);
		};

		const img = new Image();

		// Also detaches the abort listener so it never outlives this call on
		// the long-lived app signal.
		const settle = () => {
			signal.removeEventListener("abort", onAbort);
			img.onload = null;
			img.onerror = null;
		};

		function onAbort(): void {
			settle();
			img.src = ""; // standard technique to stop a pending image load
			revoke();
			reject(rasterizeAbortError());
		}
		signal.addEventListener("abort", onAbort);

		img.onload = () => {
			// drawImage and toBlob can throw synchronously (e.g. SecurityError on
			// a tainted canvas); uncaught, the URL leaks and the promise never
			// settles.
			try {
				const canvas = document.createElement("canvas");
				canvas.width = width * PNG_EXPORT_SCALE;
				canvas.height = height * PNG_EXPORT_SCALE;
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					settle();
					revoke();
					reject(new Error("Could not get a 2d canvas context to rasterize the diagram."));
					return;
				}
				ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
				canvas.toBlob((blob) => {
					settle();
					revoke();
					if (blob) resolve(blob);
					else reject(new Error("Rasterizing the diagram to PNG failed."));
				}, "image/png");
			} catch (err) {
				settle();
				revoke();
				reject(err);
			}
		};
		img.onerror = () => {
			settle();
			revoke();
			reject(new Error("Could not load the diagram svg for rasterization."));
		};
		img.src = url;
	});
}
