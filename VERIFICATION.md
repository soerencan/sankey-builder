# Browser verification

Use this checklist for behavior outside the automated coverage described in the README's [checks](README.md#checks) and [browser tests](README.md#browser-tests): other viewport sizes and UI states, operating-system themes, touch gestures, native editing events, and assistive technology. Playwright covers Chromium and WebKit; it does not replace installed Safari or physical iPhone checks.

Run the sections relevant to the change. Record the revision, browser and version, operating system, viewport sizes, input method, and checks actually performed. Identify anything left untested.

## Setup and served load

Follow the README's [production preview instructions](README.md#preview-the-production-build). Use the built site for downloads, license notices, or deployment checks.

GitHub Pages serves the app under `/sankey-builder/`. To check the built site under that subpath:

```sh
preview_root=$(mktemp -d)
mkdir -p "$preview_root/sankey-builder"
cp -R dist/. "$preview_root/sankey-builder/"
python3 -m http.server 8000 --directory "$preview_root"
```

Open [localhost:8000/sankey-builder/](http://localhost:8000/sankey-builder/). The build tests check relative asset URLs; a browser run checks that those assets load and render together.

- [ ] In the built site, confirm Third-party licenses notices are readable and follow the OS color scheme.

## Layout and theme

The page switches to its medium layout at 48rem and its wide layout at 64rem (768px and 1024px at the default font size). Budget Mode also changes its cash-flow rows at 32.875rem (526px). Screenshot tests cover default layouts at 390px, 768px, and 1280px, plus long names, invalid amount drafts, and import notices at 390px and 1280px, in both themes. Check 525px, 526px, 527px, 767px, 768px, 769px, 1023px, 1024px, and 1025px around the transitions, plus 1440px, 600px, 360px, 320px, and 280px. Use both light and dark themes.

- [ ] Keyboard and screen-reader navigation follow the document order: header and notices, diagram, Nodes, Links, footer.
- [ ] The diagram panel spans the available content width above the Data card. In wide layouts, Nodes takes one third and Links takes two thirds of the Data card width. In Budget Mode, Budget Items and Cash Flows take 28% and 72% respectively. They stack in that order in medium and compact layouts. Check both transitions for overlap or unusably narrow controls.
- [ ] At the remaining widths, headings and actions stay legible without collisions or horizontal page overflow.
- [ ] Compact link rows put source and target on separate rows, followed by value and Delete together, with the drag handle beside the source. In Budget Mode below 526px, Source, Target, Amount, and Frequency each have their own line, followed by Category and Delete together. From 526px through 767px, Source and Target share the first line and the remaining controls share the second. Medium and wide link rows stay horizontal.
- [ ] In medium and wide link rows, `888888888.88` fits fully in the value input, and Source and Target share the remaining width equally after the handle, value, Delete, gaps, and both Budget Mode dropdowns when shown. Compact value inputs retain their alignment with Source and Target; at 280px, horizontal scrolling within the input for this value is an accepted limitation.
- [ ] Add node and Add link sit below their lists as foreground-colored plus icons and text, with no persistent background or visible border. Their rounded hover backgrounds and keyboard focus outlines remain visible.
- [ ] Scrolling follows normal document flow. Keyboard focus brings controls into view without unexpected jumps.
- [ ] With all links deleted, the empty preview retains its placeholder space, and the menu and Data card remain usable.
- [ ] The footer stays below the Data card, wraps at narrow widths, and has legible links with comfortable touch targets.
- [ ] System theme follows OS light/dark changes without a reload. Explicit Light and Dark choices override the OS preference.
- [ ] Error text, delete buttons, focus rings, and native selects are legible in both themes. Diagram and Data surfaces have no unintended light seams.
- [ ] Icon action buttons use 20px icons in 36px square targets for a fine pointer and 44px square targets for a coarse pointer, with matching rounded hover and focus styling. The preview resize handle matches a row handle with width and height swapped. Delete buttons and handles are muted at rest. On hover or keyboard focus, Delete turns red and handles use the full foreground color. On a coarse pointer, buttons, handles, selects, and inputs have comfortable touch targets of at least 44px height.
- [ ] With a mouse or trackpad, enabled buttons show their hover background as the pointer enters and clear it when the pointer leaves. Hold and release a click: there is no additional native press flash or background fade. Check Add node, Add link, the JSON actions, preview sizing controls, and panel triggers in both themes.
- [ ] With Chrome DevTools touch emulation enabled, tap Add node, Add link, and Export JSON. Each action works without leaving a gray hover background after release, including when adding a row moves the button. Repeat at narrow and wide widths to distinguish input mode from layout. Keyboard navigation still shows a focus outline independently of hover; removing touch hover feedback must not remove keyboard focus styling.

## Panels and diagram controls

The settings menu and color picker use native dialogs. The menu uses native selects.

- [ ] In medium and wide layouts, the hamburger opens a full-height sidebar from the left without shifting the editor. Resize across 48rem with the menu open and check that its controls stay usable.
- [ ] In wide and medium layouts, color pickers anchor near their trigger and stay within the viewport. Open one, then scroll or resize to check repositioning.
- [ ] In compact layouts, the settings menu and color picker become full-width bottom sheets with rounded top corners, a transparent backdrop, and scrollable content. Close remains reachable, and the page behind the panel cannot be used until dismissal.
- [ ] In the color picker, the selected swatch outline stays distinct from the keyboard focus ring as focus moves.
- [ ] Outside clicks dismiss panels without activating controls behind them.
- [ ] Changing mode, theme, or diagram settings keeps the menu open. Currency appears in Budget mode. Close, Escape, and outside clicks restore focus to Menu. File actions dismiss the menu.
- [ ] Open a node color picker and a category color picker below Currency in the Budget Mode menu in both themes. Closing the category picker returns to the menu. At 280px all six swatch columns fit across, and the bottom row stays reachable by scrolling. Arrow keys move focus, Escape cancels, and choosing a swatch closes the picker and restores focus.
- [ ] Selected colors agree across node circles, Budget Split, cash-flow category dots, diagram fills and links, and image exports.
- [ ] Data shows two JSON buttons with distinct icons, accessible names and tooltips for Import JSON and Export JSON. Diagram image (Cash flow image in Budget Mode) offers PNG and SVG. Both sections sit at the bottom of the menu and scroll into reach at 280px and in landscape while Close stays visible.
- [ ] Click or tap the horizontal handle for Make smaller and Make larger. Dragging resizes directly without opening the menu. The preview stays within the panel when resizing the window or adding nodes and columns, including when the width leaves no adjustment range. With a screen reader, check the displayed height and current limits. In compact layouts, the controls hide and the preview fits the available width; returning to a larger window restores the saved height within its current limits.

### Physical iPhone checks

- [ ] In Safari, open and close each sheet in portrait and landscape, with the browser controls expanded and collapsed. Page, sheet, and bottom edge share a continuous background, without a dimming flash or border seam.
- [ ] Sheet content clears the home indicator; long content scrolls and Close remains reachable. Tapping outside dismisses the sheet without activating controls behind it.
- [ ] Native selects remain usable and focusing them does not trigger unwanted page zoom.
- [ ] Tapping buttons produces no native press flash or lingering hover background. Check both themes.

## Row reordering

SortableJS uses a floating clone on all platforms (`forceFallback`). Playwright covers mouse-dragging node and link rows, the clone's field values, saved order, and cleanup after a successful drop. Check the remaining visual feedback and touch behavior here.

- [ ] Focus a reorder handle. No hint appears and the row stays in place. With a screen reader, check the keyboard instructions and move and boundary announcements, including repeated attempts at a boundary.
- [ ] Hover a node or link handle and check that its background matches the preview handle. Click or tap for Move up and Move down. A drag should leave the menu closed.
- [ ] Drag a node and a link by their vertical grip handles. The floating row follows the pointer, its original slot becomes a dimmed placeholder, and neighboring rows animate into position.
- [ ] Drag between the Nodes and Links lists. No row crosses into the other list, and no placeholder or clone remains afterward.
- [ ] Starting from a name field, value field, or select allows normal editing without initiating a drag.
- [ ] On touch, a brief hold of about 150ms lifts the row; a quick tap does not. Movement during the hold cancels the pending lift so a scroll gesture starting on a row can scroll.
- [ ] During dragging, neither the row nor surrounding page text becomes selected. On iOS, no text-selection callout appears.
- [ ] Return the row to its original position and release to leave its order unchanged. Pointer/touch dragging has no Escape-to-cancel behavior.

## Link-value input across browsers

The editor accepts either a period or comma as the decimal separator. In Budget Mode it uses the selected currency’s decimal places. In Flow mode it allows four. It ignores characters other than digits and decimal separators, blocks extra typed decimal places, and truncates over-precise pasted or dropped decimals. When an event does not expose its text through `data`, or composition input bypasses that interception, validation must still keep the invalid draft out of saved state and diagram geometry. Test native editing events, not only scripted input dispatches.

- [ ] In both modes, enter `0` in an amount field. The flow disappears, the row remains editable, and reloading preserves zero. Set all amounts to zero and check the empty preview. Restore a positive amount and check that its flow returns.
- [ ] In both modes, enter `1..2` in an amount field. The normal focus ring stays visible, no error appears below the field, and the next row stays in place. Leaving the field restores the last valid amount.
- [ ] In Chrome, Safari, and Firefox, paste `1.23456789` into an empty value field. Check whether it truncates to `1.2345` or stays as a draft until the field loses focus. Repeat with JPY, EUR, and KWD and confirm the caps are zero, two, and three digits for either separator. Truncated input updates the diagram; an invalid draft leaves the last committed value unchanged.
- [ ] Drop the same text into a value field. Check the same truncation and restoration behavior.
- [ ] With a mobile input method editor (IME), enter an over-precise value. Confirm validation catches any input that bypasses the keystroke limit.

## Import, export, and notices

Playwright covers the JSON download/upload round trip and default-size SVG/PNG exports with gradients, transparency, and themed labels in both themes. Use the built site for the remaining export checks on wide and narrow layouts, in light and dark themes.

- [ ] Try long names, amounts, many small nodes in a column and several columns. Check that labels fit without overlap, SVG dimensions match the preview's viewBox, and PNG dimensions are twice the SVG's logical dimensions. Resizing only the preview does not change them.
- [ ] Check PNG output with single-color links. In installed Safari, also repeat gradient exports, where image loading and rasterization can differ from Playwright's WebKit build.
- [ ] At 360px, notices and their Dismiss button remain readable without overlap or horizontal overflow. At 390px, check other notice messages and stacked notices.
- [ ] With a screen reader, check polite notice announcements. Invalid drafts keep their accessible field descriptions without triggering page-level announcements. An unrelated action does not reannounce unchanged notices.
