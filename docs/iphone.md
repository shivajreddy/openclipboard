# Set up an iPhone or iPad

Open your server's address in Safari and sign in. Choose **Share**, then **Add to Home Screen**. You can now send and copy text, images and files.

Two shortcuts make it faster:

- **Get from OpenClipboard** puts the newest text on the iPhone's clipboard. On iOS 27 it runs by itself, so you copy on your computer and paste on your iPhone.
- **Send to OpenClipboard** sends what you copied, with a double tap on the back of the iPhone.

This takes about ten minutes, once. Do it on the iPhone, so you can copy the values across.

## 1. Create a key

In OpenClipboard, choose **Add device**, then **Set up shortcuts**. On iOS 27, turn on **Automatic paste**. Choose **Create key** and keep the page open. It shows the values you need below, with a button to copy each one.

## 2. Build "Get from OpenClipboard"

In the Shortcuts app, tap **+** and name the shortcut `Get from OpenClipboard`. Use exactly this name. Then add these actions, in this order:

1. **Get Contents of URL.** Paste the **Address** as the URL. Tap the arrow to show more, leave the method on **GET**, and add a header: key `Authorization`, value: the **Authorization** text, which starts with `Bearer`.
2. **Get Text from Input.** Its input is **Contents of URL**.
3. **If** the **Text** from step 2 **has any value**.
4. Inside the If: **Copy to Clipboard**, with that **Text**.

Copy some text on another device and tap the shortcut to run it. Allow it to connect to your server if the iPhone asks. Then paste somewhere to check.

> [!TIP]
> Copy the *Text*, not *Contents of URL*. The second one pastes as a file name.

## 3. Make it run by itself (iOS 27)

New text is announced with a notification from ntfy, a free app. The notification only says "New text". What you copied goes straight from your server to your iPhone.

1. Install [ntfy](https://apps.apple.com/app/ntfy/id1625396347) and allow notifications. Tap **+** and paste the **ntfy topic**. If your key also shows an **ntfy server**, turn on **Use another server** and paste that too.
2. In Shortcuts, open **Get from OpenClipboard**, tap **Edit**, then **Automation**, and choose **Notification**.
3. Choose the app **ntfy**. Tap **Add Filter** and set it to **Title** contains `OpenClipboard`.
4. Turn off **Confirm Before Run**.
5. Tap the info button **ⓘ**, then **Privacy**, and turn on **Allow Running When Locked**.

Copy something on your computer. A few seconds later you can paste it on the iPhone, even if it was locked when you copied.

**On iOS 26 and older,** follow step 1 and tap the notification when it arrives. It runs the shortcut for you.

## 4. Build "Send to OpenClipboard"

Add another shortcut named `Send to OpenClipboard`, with these actions:

1. **Get Clipboard.**
2. **Get Text from Input.** Its input is **Clipboard**.
3. **Get Contents of URL.** Use the same **Address** and `Authorization` header as before. Set the method to **POST** and the request body to **File**, and choose the **Text** from step 2 as the file.

Then open **Settings → Accessibility → Touch → Back Tap** and choose this shortcut for **Double Tap**. On an iPad, add it to Control Center instead.

## Good to know

- iOS does not let any app watch what you copy, so sending always needs a tap.
- The iPhone must be able to reach your server. If the address only works at home, use a VPN such as Tailscale or WireGuard when you are out.
- Copies made within 10 seconds of each other share one notification, and the iPhone gets the newest one. ntfy.sh accepts 250 notifications a day from one address.
- With your own ntfy server, start OpenClipboard with [`--ntfy`](server.md#options) and set `upstream-base-url` in ntfy, or iPhones hear about new text late.
- If a shortcut stops working, check that its key is still listed under **Devices**. To replace a key, sign it out there and create another.
- If the automation does not run, open **Shortcuts → Automation** and check that it is turned on. Automations that sync from another device arrive turned off.
