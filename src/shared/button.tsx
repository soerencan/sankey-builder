import type { JSX } from "preact";

// Plain Tab in macOS WebKit can skip native buttons without an explicit tab stop.
// Composite controls such as the swatch grid override it for their inactive options.
export function Button(props: JSX.IntrinsicElements["button"]) {
	return <button type="button" tabIndex={0} {...props} />;
}
