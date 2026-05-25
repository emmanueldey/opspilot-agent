# docs/ — README assets

This directory holds the static assets the top-level [`README.md`](../README.md)
references — primarily the hero screenshot of the paused-approval state.

## Files

| File                              | Purpose                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `hero-paused-approval.svg`        | Placeholder shown in the README until the real screenshot is captured.  |
| `hero-paused-approval.png`        | The recorded hero screenshot. **Not yet committed.** See "Capturing" below. |

## Capturing the hero screenshot

The README hero should show OpsPilot **paused on the approval gate** — that's
the screenshot moment, not the completed state.

1. `npm run dev` and open `http://localhost:3000`
2. Click **Start demo incident run**
3. Wait ~2 seconds for the approval card to appear (Step 5)
4. Take a full-window screenshot (Cmd-Shift-4, Space, click window) at
   roughly **1800–2000px wide**
5. Save as `docs/hero-paused-approval.png`
6. Update the top-level README's hero `<img src="…">` from `.svg` → `.png` and
   commit

For a GIF, use Kap or LICEcap and capture from "Start run" through the moment
the approval card lands. Save as `hero-paused-approval.gif` and link to it
separately further down in the README — static PNG is better for Open Graph
previews on LinkedIn/Twitter.
