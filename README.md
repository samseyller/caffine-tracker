# Caffeine Tracker

Caffeine Tracker is a small static web app for logging caffeine intake, estimating how much caffeine is still active in your body, and visualizing that level across the day.

## Features

- Add caffeine entries with amount, time, and an optional label.
- Store entries, half-life, and bedtime locally in the browser with `localStorage`.
- Estimate remaining caffeine using exponential decay.
- View a responsive Chart.js line chart for the full day.
- Review, sort, delete, or clear saved entries.

## Run Locally

This is a fully static site. No backend, database, or build step is required.

1. Download or clone the project.
2. Open `index.html` in a web browser.

You can also serve the folder with any simple static file server if you prefer, but it is not required.

## Deploy To GitHub Pages

1. Push these files to a GitHub repository.
2. Open the repository on GitHub.
3. Go to `Settings` -> `Pages`.
4. Under `Build and deployment`, choose `Deploy from a branch`.
5. Select your branch, usually `main`, and the root folder (`/`).
6. Save the settings and wait for GitHub Pages to publish the site.

Because the app is fully static, GitHub Pages can host it directly without any server-side setup.

## Storage Note

All data is stored only in the browser using `localStorage`. Entries do not sync between devices or browsers, and clearing browser storage will remove saved data.
