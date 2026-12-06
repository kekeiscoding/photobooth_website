# Click & Keep Photobooth

A four-photo booth inspired by the supplied design reference. Create an account, pick a theme, retake individual frames, save strips to your private history, and download PNG, JPG, PDF or a film of all your saved strips.

## Deploy to Vercel

1. In [Vercel](https://vercel.com/new), import **kekeiscoding/photobooth_website**. Use the **Other** framework preset and the repository root as the Root Directory. The build command and output directory are defined in vercel.json.
2. Connect a [Neon Postgres integration](https://vercel.com/marketplace/neon) to the project. You can also create a Neon database separately. Add its connection string as the server-side **DATABASE_URL** environment variable if the integration did not supply it. The app also accepts **POSTGRES_URL**. Select Production and whichever Preview environments should use this database.
3. Deploy, or redeploy after setting environment variables. The Vercel build runs the additive schema setup automatically. A failed database setup stops the build and reports a diagnostic in the build log.
4. Open the HTTPS deployment, create an account, capture four photos, and save a strip. Sign out and back in to verify it persists.

The source schema is [deploy/postgres.sql](deploy/postgres.sql). If you manage database migrations separately, you can run that file in the Neon SQL Editor for the database connected to Vercel.

A single Neon database stores users, sessions, history and PNG files. Image routes authenticate the owner before reading photos. Environment variables stay in Vercel settings. The deployment starts with its own accounts and history.

## Run locally

Use Node.js 24. Run node server.mjs or double-click start.bat on Windows. Open http://127.0.0.1:4173. The local server uses SQLite and a photo directory inside .data/. Set PHOTOBOOTH_DATA_DIR to change the storage location and PORT to change the port. Back up the entire data folder together while the server is stopped.

For checks, run npm ci, npm test and npm run build. The local runtime itself does not require dependency installation.

## Browser behavior

Camera access needs HTTPS or localhost. Film export uses the browser's encoder and is downloaded as WebM or MP4. Keep the tab open until rendering finishes. Bricolage Grotesque, Space Grotesk and Space Mono are included with their licenses in public/fonts. The app does not send verification or password reset emails.

The camera logo is cropped from [Polaroid inst camera.jpg](https://commons.wikimedia.org/wiki/File:Polaroid_inst_camera.jpg) by ゴスロリ, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Strip artwork credits

- [Avengers cosplay photo](https://commons.wikimedia.org/wiki/File:NYCC_2016_Cosplay_of_the_Avengers.jpg) by LostplanetKD73, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The bundled photo is resized and cropped when rendered.
- [Harry Potter, Hermione and Ron cosplay photo](https://commons.wikimedia.org/wiki/File:Cosplayers_of_Hermione_Granger,_Harry_Potter_and_Ron_Weasley_20180519b.jpg) by 蔡沅珅, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/). The bundled photo is resized and cropped when rendered.
- Franchise wordmarks are sourced from Wikimedia Commons. [Marvel's The Avengers](https://commons.wikimedia.org/wiki/File:Marvel%27s_The_Avengers_logo.svg) and [Harry Potter](https://commons.wikimedia.org/wiki/File:Harry_Potter_logo.svg) are listed there as public-domain text logos. Click & Keep is an independent fan-themed booth.
- Bangers, Cinzel Decorative and Bodoni Moda are bundled with their font licenses in public/fonts.
