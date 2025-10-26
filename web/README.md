# Urban Monitoring Dashboard

A lightweight, client-side dashboard for tracking weather, transit usage, and any other JSON-powered data feeds you care about. The default configuration demonstrates three trackers:

- New York City weather snapshot
- NYC Subway ridership estimates
- Houston METRO light rail usage

## Getting started

Open `index.html` in any modern browser. No build tooling is required; all logic runs entirely in the browser.

## Features

- Responsive card layout that adapts to small and large screens
- Auto-refresh with configurable intervals that pauses when the tab is hidden
- Category filtering to focus on specific types of trackers
- Custom tracker form for adding additional JSON endpoints
- Local storage persistence for user-defined trackers

## Adding live data

The sample trackers in `app.js` use mocked payloads for demonstration. To connect real services, replace the `fetchData` implementations with calls to the desired API and normalize the response to a simple object. The `customRender` function can be updated to visualize unique payloads.

Custom trackers added through the form expect the endpoint to return JSON with a `value` and `updatedAt` field, but any payload is supported—the dashboard will fall back to rendering the raw JSON when a dedicated renderer is not provided.
