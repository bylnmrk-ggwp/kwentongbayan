# Connecting the Facebook page for the nightly report

The worker on the PC reads the Kwentong Bayan page every night after 9 PM through Meta's Graph API. It reads the
followers, and for each reel the plays, watch time, likes, comments and followers it brought. Claude then writes the
report that pops up on the website. The worker only reads: it never posts or changes anything on the page.

It needs two values in `worker/.env`: the page's id and a **Page access token**. You make the token once, yourself;
never paste it in a chat, a website or the repo. (`worker/.env` is git-ignored.)

## 1. Make a Meta app (once, about 15 minutes)

1. Open <https://developers.facebook.com> and log in with the Facebook account that manages the Kwentong Bayan page.
   If asked, register as a developer (free).
2. **My Apps → Create App.** Name it e.g. "Kwentong Bayan Studio". When asked for a use case, pick the one for
   managing a Page (or "Other", then type "Business"). Create it.
3. The app can stay in **Development** mode: you are its admin, so it may read your own page without Meta's review.

## 2. Get a token for the page

1. Open **Tools → Graph API Explorer** (<https://developers.facebook.com/tools/explorer>).
2. On the right, pick your app under **Meta App**, then **User or Page → Get User Access Token**.
3. Add these permissions: `pages_show_list`, `pages_read_engagement`, `read_insights`. Press **Generate Access
   Token**, and in the Facebook window allow the **Kwentong Bayan** page.
4. Make it long-lived: open **Tools → Access Token Debugger** (<https://developers.facebook.com/tools/debug/accesstoken>),
   paste the token, press **Debug**, then **Extend Access Token** at the bottom, and copy the new token.
5. Back in the Graph API Explorer, paste that long-lived token in the **Access Token** box and run:
   `GET me/accounts?fields=id,name,access_token`
6. In the answer, find **Kwentong Bayan**. Its `id` is the page id (the number in the page link, `profile.php?id=…`), and its
   `access_token` is the Page token. A Page token made from a long-lived token has no expiry date.

## 3. Put them in worker/.env

Open `worker\.env` (in the project folder) in Notepad and add two lines at the end:

```
FB_PAGE_ID=<the page id from step 2.6>
FB_PAGE_TOKEN=<the page's access_token from step 2.6>
```

Save it, then restart the worker so it reads them (PowerShell, when no reel is being made):
`worker\install-startup.ps1`.
The worker log (`worker\worker.log`) stops saying "no Facebook page connected", and the first report appears after
9 PM.

## When it stops working

Facebook can end a token: if you change your Facebook password, remove the app, lose admin of the page, or after a
long time without using the app. The report that night then says it could not read the page and why
("Session has expired", "permission"…). Make a new token with steps 2.1 to 2.6 and replace `FB_PAGE_TOKEN`.
