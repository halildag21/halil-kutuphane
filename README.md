HALIL DAG – CODEPEN + RENDER LIVE OCCUPANCY SETUP

This package separates the CodePen frontend from the Node.js live-data API.
The CodePen editor cannot run server.js. Render runs the backend.

FAST SETUP
A. Upload this folder's contents to a new GitHub repository.
   - GitHub: create a new repository, e.g. halil-dag-library-live-api
   - Upload all files and folders from this ZIP (not the ZIP file itself), then commit.

B. Deploy backend on Render.
   - Sign in to https://render.com/
   - New + -> Blueprint (or New -> Web Service)
   - Connect the GitHub repository.
   - If using Blueprint, Render reads render.yaml automatically.
   - If using Web Service manually:
       Runtime: Node
       Build Command: npm install
       Start Command: npm start
       Plan: Free
   - Wait until deployment says Live.

C. Test the backend.
   - Open https://YOUR-SERVICE.onrender.com/healthz
     Expected: {"ok":true,"service":"istanbul-library-live-api"}
   - Open https://YOUR-SERVICE.onrender.com/api/occupancy
     Expected: JSON with 10 libraries, each with work_desks, computer_desks and last_updated.
   - If API returns 502, inspect Render Logs. Municipality HTML may have changed or block server requests; do not claim live integration until this endpoint returns 200.

D. Connect CodePen.
   - In CodePen JS panel, find LIVE_API_BASE.
   - Replace https://REPLACE-WITH-YOUR-RENDER-SERVICE.onrender.com with your actual Render URL, e.g. https://halil-dag-library-live-api.onrender.com
   - Save the Pen.
   - The existing native occupancy cards will poll every 60 seconds.
   - No municipality website iframe is used.

IMPORTANT
- A Render Free web service sleeps after 15 minutes without requests and may take about a minute to wake up. The first request can be delayed.
- CodePen must point to the actual Render URL. If the placeholder remains, the live API will not work.
- The API checks the municipality every time CodePen polls it. The published counts/timestamp change only when Fatih Municipality publishes a newer reading; polling does not create new municipal readings.
- The backend parser expects the official page to expose 10 library sections with "Son Güncelleme", "Kapasite", "Dolu", "Boş" and "Bekleyen". If the format changes, API responds with 502 and details.
- No fake/random values are generated.

FILES
index.html: standalone preview build (for importing/opening the app)
app.js: frontend polling logic; update LIVE_API_BASE after Render deploy
server.js: API proxy and static server
package.json, render.yaml: deployment config
data/: source datasets
docs/: Part 1 PDF
style.css, README.md, LICENSE.txt
