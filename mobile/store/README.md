# Putting Rev Studio in the stores

## Before the first upload

1. **Decide the app's ID.** It is `com.kasutu.revstudio` in `app.json`, and can never change once published.
2. **Accounts.** Apple Developer Program (yearly fee) and Google Play Console (one-time fee). In both, finish the payments,
   tax and bank forms, or a paid app cannot go on sale.
3. **Google's test rule.** A personal Play account made after 13 November 2023 must first run a closed test with at least
   12 testers for 14 days in a row. Start this early.
4. **Set the price before the first release on Google Play.** An app that was ever free there cannot become paid.

## Build and upload

From the `mobile` folder:

    npx eas-cli@latest build --profile production --platform all
    npx eas-cli@latest submit --platform ios
    npx eas-cli@latest submit --platform android

EAS asks to create the signing keys the first time: say yes. Google wants the very first upload done by hand in the Play Console.

## Listing

- **Name:** Rev Studio
- **Subtitle (Apple, 30 characters):** Live engine sound simulator
- **Short description (Google, 80 characters):** Rev, drive and tune 42 simulated engines. Every sound is made live.
- **Category:** Entertainment (Apple), Entertainment or Auto & Vehicles (Google)
- **Keywords (Apple):** engine,sound,rev,turbo,flutter,exhaust,v8,v10,rotary,2jz,car,simulator,fidget
- **Privacy policy:** https://rev-studio.up.railway.app/privacy.html
- **Data collection:** none, on both forms
- **Age rating:** everyone. Answer no to every question

**Description**

> Press the gas. That's the whole idea.
>
> Rev Studio simulates 42 engines live on your phone: the air going in, every bang, the pipes it travels through. Nothing is
> recorded, so it answers your thumb.
>
> - A 2JZ that flutters when you let off, screaming V10s, V8s, rotaries, bikes, a truck and a fighter plane
> - Just rev it, or drive: automatic, paddles, sequential stick, or clutch and H-pattern. Use pedals or a one-thumb joystick
> - Practise your launch on the drag strip: starting lights, reaction time, split times, any distance you like
> - A real dash: speed, revs, boost, shift lights, firing order, 0 to 100 times
> - Tune it live: straight pipes, turbos, blowers, lumpy cams, up to 16 cylinders in any firing order, 1 to 10 gears
> - Save your builds, share them as a code, record the sound
>
> No ads, no accounts, no tracking. Works offline.

## Names

The app uses engine codes and layouts instead of car and maker names. Those are trademarks, and a paid app that shows them can be
rejected or get a complaint. Keep them out of the title, keywords and screenshots as well.

## Pictures

- `play-icon-512.png`: the icon for Google Play
- `screens/`: screenshots. Google also wants a 1024 x 500 banner: `play-banner.png`
