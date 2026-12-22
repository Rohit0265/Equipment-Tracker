# Equipment Tracker

Equipment Tracker is a small MERN app for teams that share equipment. Sign in to see what is available, what is in use, and what needs maintenance. Each row shows the equipment name, type, status, and uploader’s email. Changes appear in other signed-in tabs automatically.

## Quick start with Docker

Install Docker with Docker Compose, start Docker, and run this command from the project root:

```sh
docker compose up --build
```

Open [the inventory app](http://localhost:3001) and choose **Sign up**. Enter an email and a password of 8–128 characters. Creating an account signs you in immediately. Select **Add equipment** to create your first item.

Compose starts MongoDB 7, waits for it to become healthy, then starts the Node.js server. Express serves both the built React app and the API on port 3001. To stop the services, run `docker compose down`. The named `inventory` volume retains accounts and equipment between runs.

## Run locally for development

Use Node.js 22, npm, and a running MongoDB instance. The backend connects to the local MongoDB server on port 27017 by default.

In one terminal, start the API from the project root:

```sh
cd backend
npm ci
npm start
```

In a second terminal, start the React development server from the project root:

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Its development proxy forwards API requests and WebSocket connections to the backend on port 3001. To test the production frontend locally, run `npm run build` from `frontend/` and open [the Express server](http://localhost:3001) with the backend running.

### Backend configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/equipment` | Database connection. Compose sets this to `mongodb://mongo:27017/equipment` inside the app container. |
| `PORT` | `3001` | Backend listening port. If you change it in development, update both proxy targets in `frontend/vite.config.js`. |
| `COOKIE_SECURE` | Unset | Set to `true` when serving over HTTPS. Leave unset for the local HTTP setup. |

## Inventory and permissions

| Action | Who can do it |
| --- | --- |
| View the inventory and uploader emails | Any signed-in user |
| Add equipment | Any signed-in user. The server records the email from the current session. |
| Edit an item's name, type, or status | Any signed-in user |
| Delete an item | Only its uploader. The API checks ownership on every deletion. |

Items created before uploader tracking appear as **Unknown uploader**. They remain visible and editable. Deletion requires a recorded owner.

### Verify live updates and ownership

1. Sign in, add a projector with status **Available**, and open the app in a second tab.
2. Change the projector to **In use** in the first tab. The second tab should show the new status and updated totals without a refresh.
3. Open a private browser window and sign up with a different email. The projector should appear with the first account’s email. The second account can edit it and has no **Delete** button for it.
4. Delete the projector from the first account. It should disappear from both accounts’ inventories.

## API reference

Authentication uses an HTTP-only session cookie. Sign-up and sign-in return the account email and set the cookie. Sessions last seven days, and signing out invalidates the current session. Send the cookie with subsequent inventory requests.

| Method | Endpoint | Request or result |
| --- | --- | --- |
| POST | `/api/auth/signup` | Send `email` and `password` as JSON. Creates an account and session (201). |
| POST | `/api/auth/signin` | Send the same fields to start a session (200). |
| GET | `/api/auth/me` | Returns the current session’s email (200). |
| POST | `/api/auth/signout` | Ends the current session (204). |
| GET | `/api/items` | Returns the shared inventory, newest items first (200). |
| POST | `/api/items` | Creates an item and returns it with its `_id` and `ownerEmail` (201). |
| PUT | `/api/items/:id` | Send all three editable fields. Returns the updated item (200). |
| DELETE | `/api/items/:id` | Deletes the uploader’s item (204). |

For both create and edit, send JSON with a nonempty `name` (up to 100 characters), a nonempty `type` (up to 80 characters), and one of the exact status values `Available`, `In use`, or `Maintenance`.

### Example API session

With the backend running locally and an account already created, replace the example credentials below. The first request saves the session cookie so the next two requests run as the same user.

```sh
api=http://localhost:3001/api
jar=$(mktemp)

curl -c "$jar" -H 'Content-Type: application/json' \
  -d '{"email":"alex@example.com","password":"your-account-password"}' \
  "$api/auth/signin"

curl -b "$jar" -H 'Content-Type: application/json' \
  -d '{"name":"Projector","type":"AV","status":"Available"}' \
  "$api/items"

curl -b "$jar" "$api/items"
curl -b "$jar" -X POST "$api/auth/signout"
rm -f "$jar"
```

API errors include an `error` message. Common responses include 400 for invalid item fields or IDs, 401 for incorrect credentials or an expired session, 403 when another account attempts deletion, 404 for a missing item, and 409 when an email is already registered.

## Project layout

| Path | Responsibility |
| --- | --- |
| `backend/server.js` | Express inventory routes, Mongoose item model, and Socket.IO change notifications |
| `backend/auth.js` | Account creation, password verification, sessions, and authentication for HTTP and WebSocket connections |
| `frontend/src/main.jsx` | Inventory list, totals, item forms, and live updates |
| `frontend/src/Auth.jsx` | Sign-up, sign-in, session checks, and sign-out |
| `frontend/src/style.css` | Page layout and responsive styles |
| `Dockerfile`, `compose.yaml` | Frontend build, app container, and persistent MongoDB service |

After a successful inventory change, the backend broadcasts `items:changed` to authenticated Socket.IO clients over WebSockets. Each client fetches the current list again. Clients also refresh on reconnect to pick up changes made while a tab was disconnected.
