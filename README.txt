FLY TYING BENCH - SETUP

Do parts 1 to 3 once, on your PC. Part 4 is for each extra device.

1. SAVE YOUR CURRENT DATA
   In the Claude version, scroll to the bottom and choose Download backup.

2. PUT THE APP ON THE WEB
   The address must start with https:// or offline use and installing will not work.

   Option A: your own GoDaddy web hosting
   - In the hosting File Manager, open the web folder (often public_html).
   - Make a folder called flies and upload every file from this folder into it.
   - Open https://YOURDOMAIN/flies/

   Option B: GitHub Pages (free, if you only have the domain and no hosting)
   - On GitHub, create a public repository and upload every file from this folder
     to its top level.
   - Settings > Pages > Deploy from a branch > main, / (root) > Save.
   - The Pages screen shows the address once it is ready.

   Do not upload your backup file. The app files hold none of your data.

3. CONNECT GOOGLE DRIVE
   - Open the app and choose the "Saved on this device only" line near the top.
   - Follow the four steps shown there. You paste in a small script (also in
     google-script.txt), run "setup" to get a key, and deploy it as a web app.
   - Paste the web app URL and key, then choose Connect.
   - At the bottom of the app, choose Restore from backup and pick the file from part 1.

   If your Google account belongs to a Workspace domain and "Anyone" is not offered under
   "Who has access", the domain's Drive sharing settings in the Admin console are
   probably blocking it.

4. ADD YOUR PHONE OR ANOTHER COMPUTER
   - On the first device: tap the sync line > Copy link for another device.
   - Send it only to yourself, open it on the other device, and choose Connect.
   - Android: Chrome menu > Add to Home screen > Install.
   - Windows or Linux: in Chrome, Edge or Chromium, use the install icon in the address bar.

GOOD TO KNOW
   - Open the app once online on each device before relying on it offline.
   - Data file: Google Drive > Fly tying bench > fly-tying-bench-data.json.
     Up to 14 dated safety copies sit beside it. "Restore from backup" can read any of them.
   - Keep the key and connect link private. Either device link gives access to this data.
   - To cut off a lost device: in Apps Script, Project Settings > Script properties,
     delete KEY, run setup again, then reconnect your devices with the new key.
