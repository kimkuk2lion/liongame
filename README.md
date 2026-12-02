# Phaser Vite TypeScript Template

This is a Phaser 3 project template that uses Vite for bundling. It supports hot-reloading for quick development workflow, includes TypeScript support and scripts to generate production-ready builds.

**[This Template is also available as a JavaScript version.](https://github.com/phaserjs/template-vite)**

### Versions

This template has been updated for:

- [Phaser 3.90.0](https://github.com/phaserjs/phaser)
- [Vite 6.3.1](https://github.com/vitejs/vite)
- [TypeScript 5.7.2](https://github.com/microsoft/TypeScript)

![screenshot](screenshot.png)

## Requirements

[Node.js](https://nodejs.org) is required to install dependencies and run scripts via `npm`.

## Available Commands

| Command | Description |
|---------|-------------|
| `npm install` | Install project dependencies |
| `npm run dev` | Launch a development web server |
| `npm run build` | Create a production build in the `dist` folder |
| `npm run dev-nolog` | Launch a development web server without sending anonymous data (see "About log.js" below) |
| `npm run build-nolog` | Create a production build in the `dist` folder without sending anonymous data (see "About log.js" below) |

## Socket.IO test server

The Phaser client attempts a Socket.IO connection when the page loads and sends a small test message after connecting. This connection is independent from local gameplay: if the multiplayer server is unavailable, the local game still starts and can be played normally.

Run the multiplayer test server in one terminal:

```powershell
npm run server
```

Run the game client in another terminal:

```powershell
npm run dev
```

The server listens on port `3001` by default. Configure `PORT` to change it. The client uses `VITE_SOCKET_URL` when set; otherwise, it connects to port `3001` on the hostname serving the page. For example, when testing from a phone on the same LAN, open the Vite URL using the computer's LAN IP; both the Vite server and Socket.IO server must be reachable from that network.

In development, the server accepts origins for convenient local/LAN testing. To restrict them, set `CLIENT_ORIGINS` to a comma-separated list of exact origins (including scheme and port). In production, set `NODE_ENV=production` and `CLIENT_ORIGINS`; the server refuses to start if no allowed origins are configured. Set `VITE_SOCKET_URL` to the public Socket.IO server URL when building the client for deployment, and terminate TLS at the server or a reverse proxy for HTTPS/WSS deployments.

On a successful connection, the browser console shows the connection and echoed test reply, while the server terminal shows the connection and received message. Stop the server to verify that the browser logs a connection failure while local play remains available.

On the start screen, choose **온라인 멀티플레이** and press **방 만들기** to create a room. The first player's name and color become the host profile. The server stores each room in memory with its unique six-character code, host, participant count (initially 1 of 4), creation time, and `waiting` status. The code appears in the start screen and **방 코드 복사** copies it. Rooms currently exist only for the lifetime of the server process.

To check room creation, create two rooms from separate browser sessions and confirm each code contains six uppercase letters or digits and differs from the other. Double-click **방 만들기** and confirm only one room code is returned for that browser connection. Stop the server and try again to confirm the screen displays a connection error and allows retrying; choose **로컬 플레이** to confirm the existing local game still starts normally.

To join an existing room, select **온라인 멀티플레이**, choose **방 참가**, enter the six-character code, and press **참가하기**. The input automatically uppercases letters and removes spaces and unsupported characters. The server returns a player ID and marble slot, rejects invalid/full/started rooms and duplicate room memberships, and updates the participant count on every connected member's start screen. Rooms are held in memory; disconnecting host closes that room, while a non-host disconnect reduces its participant count.

For a cross-browser test, keep the server running, create a room in one browser, then enter its displayed code in another browser (or a phone on the same LAN). Confirm both screens show the same participant count and that the second player's slot is unique. Test an invalid code, then join with three separate clients to reach 4/4 and attempt a fifth client to confirm the full-room message. Try joining a second room from an already-joined client and double-submit the join button to verify membership and participant count do not increase twice.

After creating or joining a room, each client opens the online lobby. The room code, participant count, player names, host marker, and occupied slots are rendered from the server's room snapshot and live room updates. Use **방 코드 복사** to share the code. A non-host can leave without closing the room; the remaining clients see the slot and count update. A host must confirm before leaving, which closes the room and returns all other participants to the start screen.

Each player can open **이름 / 색상 변경** only on their own slot. Names are limited to 12 characters; blank names revert to that slot's default name. The ten local-game colors are shared with the lobby, and the server rejects colors currently held by another player. Newly joined players receive an available default color, and a departed player's color becomes available again.

Players can toggle **준비 완료** / **준비 취소** in the lobby. The server stores readiness and shows it on all slots. Ready players must cancel readiness before editing their name or color. The host can start the match once four connected players are ready.

Only the active player can aim and shoot. The server runs the shared `System` physics and sends snapshots to all players. The server also determines the winner. From the victory screen, the host can select **새 경기 시작** once all four players are connected. A connection drop preserves the player's seat during a match, and reloading the same tab can restore it. Explicitly leaving an active match closes the room for everyone after confirmation.

The server compiles the shared TypeScript physics module when `npm run server` starts. Physics runs at 120 Hz; room snapshots are broadcast to room members at 20 Hz and include sequence, server time, simulation state, marble positions and velocities. Clients interpolate only the displayed positions and snap to the final authoritative snapshot. To verify server simulation and synchronization, fill and ready a room with four clients, start the game, then drag and release the active player's marble. The terminal should log `[physics] start`, `[physics] sync start` with the snapshot rate, and `[physics] sync complete` with the final revision and sequence. During movement, further shot requests are rejected; stale state revisions are rejected after the simulation. Local play continues to run the same `System` implementation in the browser.

## Writing Code

After cloning the repo, run `npm install` from your project directory. Then, you can start the local development server by running `npm run dev`.

The local development server runs on `http://localhost:8080` by default. Please see the Vite documentation if you wish to change this, or add SSL support.

Once the server is running you can edit any of the files in the `src` folder. Vite will automatically recompile your code and then reload the browser.

## Template Project Structure

We have provided a default project structure to get you started. This is as follows:

## Template Project Structure

We have provided a default project structure to get you started:

| Path                         | Description                                                |
|------------------------------|------------------------------------------------------------|
| `index.html`                 | A basic HTML page to contain the game.                     |
| `public/assets`              | Game sprites, audio, etc. Served directly at runtime.      |
| `public/style.css`           | Global layout styles.                                      |
| `src/main.ts`                | Application bootstrap.                                     |
| `src/game`                   | Folder containing the game code.                           |
| `src/game/main.ts`           | Game entry point: configures and starts the game.          |
| `src/game/scenes`            | Folder with all Phaser game scenes.                        | 


## Handling Assets

Vite supports loading assets via JavaScript module `import` statements.

This template provides support for both embedding assets and also loading them from a static folder. To embed an asset, you can import it at the top of the JavaScript file you are using it in:

```js
import logoImg from './assets/logo.png'
```

To load static files such as audio files, videos, etc place them into the `public/assets` folder. Then you can use this path in the Loader calls within Phaser:

```js
preload ()
{
    //  This is an example of an imported bundled image.
    //  Remember to import it at the top of this file
    this.load.image('logo', logoImg);

    //  This is an example of loading a static image
    //  from the public/assets folder:
    this.load.image('background', 'assets/bg.png');
}
```

When you issue the `npm run build` command, all static assets are automatically copied to the `dist/assets` folder.

## Deploying to Production

After you run the `npm run build` command, your code will be built into a single bundle and saved to the `dist` folder, along with any other assets your project imported, or stored in the public assets folder.

In order to deploy your game, you will need to upload *all* of the contents of the `dist` folder to a public facing web server.

## Customizing the Template

### Vite

If you want to customize your build, such as adding plugin (i.e. for loading CSS or fonts), you can modify the `vite/config.*.mjs` file for cross-project changes, or you can modify and/or create new configuration files and target them in specific npm tasks inside of `package.json`. Please see the [Vite documentation](https://vitejs.dev/) for more information.

## About log.js

If you inspect our node scripts you will see there is a file called `log.js`. This file makes a single silent API call to a domain called `gryzor.co`. This domain is owned by Phaser Studio Inc. The domain name is a homage to one of our favorite retro games.

We send the following 3 pieces of data to this API: The name of the template being used (vue, react, etc). If the build was 'dev' or 'prod' and finally the version of Phaser being used.

At no point is any personal data collected or sent. We don't know about your project files, device, browser or anything else. Feel free to inspect the `log.js` file to confirm this.

Why do we do this? Because being open source means we have no visible metrics about which of our templates are being used. We work hard to maintain a large and diverse set of templates for Phaser developers and this is our small anonymous way to determine if that work is actually paying off, or not. In short, it helps us ensure we're building the tools for you.

However, if you don't want to send any data, you can use these commands instead:

Dev:

```bash
npm run dev-nolog
```

Build:

```bash
npm run build-nolog
```

Or, to disable the log entirely, simply delete the file `log.js` and remove the call to it in the `scripts` section of `package.json`:

Before:

```json
"scripts": {
    "dev": "node log.js dev & dev-template-script",
    "build": "node log.js build & build-template-script"
},
```

After:

```json
"scripts": {
    "dev": "dev-template-script",
    "build": "build-template-script"
},
```

Either of these will stop `log.js` from running. If you do decide to do this, please could you at least join our Discord and tell us which template you're using! Or send us a quick email. Either will be super-helpful, thank you.

## Join the Phaser Community!

We love to see what developers like you create with Phaser! It really motivates us to keep improving. So please join our community and show-off your work 😄

**Visit:** The [Phaser website](https://phaser.io) and follow on [Phaser Twitter](https://twitter.com/phaser_)<br />
**Play:** Some of the amazing games [#madewithphaser](https://twitter.com/search?q=%23madewithphaser&src=typed_query&f=live)<br />
**Learn:** [API Docs](https://newdocs.phaser.io), [Support Forum](https://phaser.discourse.group/) and [StackOverflow](https://stackoverflow.com/questions/tagged/phaser-framework)<br />
**Discord:** Join us on [Discord](https://discord.gg/phaser)<br />
**Code:** 2000+ [Examples](https://labs.phaser.io)<br />
**Read:** The [Phaser World](https://phaser.io/community/newsletter) Newsletter<br />

Created by [Phaser Studio](mailto:support@phaser.io). Powered by coffee, anime, pixels and love.

The Phaser logo and characters are &copy; 2011 - 2025 Phaser Studio Inc.

All rights reserved.
