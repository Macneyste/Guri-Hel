# GuriHel

A Somali property marketplace: find, publish and visit homes, land, shops and offices from a map. Built with MongoDB, Express, React and Node in strict TypeScript.

The product is under construction. See [docs/PROGRESS.md](docs/PROGRESS.md) for what works today and [docs/PLAN.md](docs/PLAN.md) for what comes next.

## Set up

You need Node.js 24 or newer with npm 11.10 or newer, and either Docker or MongoDB 8 installed. The same commands work on Windows, macOS and Linux.

```sh
git clone https://github.com/Macneyste/Guri-Hel.git
cd Guri-Hel
npm install
npm run env:init
npm run db:up
npm run dev
```

Open <http://localhost:5173>.

Without Docker or a local MongoDB, create a MongoDB Atlas cluster and put its address in `.env` as `MONGODB_URI`.

## Commands

| Command                 | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `npm run dev`           | Runs the client on 5173 and the API on 5000, with reload        |
| `npm run env:init`      | Creates `.env` with new random secrets                          |
| `npm run db:up`         | Starts the local MongoDB replica set on port 27018              |
| `npm run demo:accounts` | Makes one test account per role and prints the passwords        |
| `npm run admin:create`  | Asks for the first super admin                                  |
| `npm run lint`          | Checks code rules and the client/server boundary                |
| `npm run typecheck`     | Checks types in all workspaces                                  |
| `npm test`              | Runs unit and API tests against the local MongoDB               |
| `npm run test:e2e`      | Runs browser tests; first run `npx playwright install chromium` |
| `npm run build`         | Builds everything for production                                |
| `npm start`             | Runs the production build; needs production settings            |

## Layout

- `client/`: React app
- `server/`: Express API
- `shared/`: contracts used by both
- `docs/`: plan, progress, decisions and security

## Troubleshooting

- **"cannot reach MongoDB":** run `npm run db:up`. Its log is in `~/.gurihel/mongodb`.
- **`mongod` is installed but not found:** set `MONGOD_PATH` to the full path of the program.
- **Port 5173 or 5000 is busy:** stop the other program that uses it.
