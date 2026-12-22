# Kitroom

A small shared equipment inventory built with MongoDB, Express, React and Node.js. Each item has a name, type and status. Open two tabs to see saved changes appear in both. Create an account with an email and password or sign in to an existing account. All signed-in users share the inventory. Sessions last seven days unless you sign out earlier. Set COOKIE_SECURE=true when serving over HTTPS.

## Run with Docker

Run `docker compose up --build` in this directory and open http://localhost:3001. Compose keeps MongoDB data in a named volume.

## Run locally

Start MongoDB on port 27017. With Node.js 22 installed, run `npm ci && npm start` in backend and `npm ci && npm run dev` in frontend in separate terminals. Open the URL printed by Vite. Set MONGO_URI to choose another database.

## API

GET /api/items lists items. POST /api/items creates one. PUT /api/items/:id replaces its editable fields. DELETE /api/items/:id removes it. POST and PUT accept JSON such as `{"name":"Projector","type":"AV","status":"Available"}`. Supported statuses are Available, In use and Maintenance.

# Equipment-Tracker
