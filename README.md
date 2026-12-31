# Sermonizer

Press one button and your phone listens to the sermon. When the pastor calls a Bible verse, it opens on the screen.

<img src="docs/screen.png" width="300" alt="John 3:16 open in the app">

- Understands "John chapter three verse sixteen", "Romans 8 28", "First Corinthians 13, 4 to 7", and "verse 17" on its own once a chapter has been called.
- Moonshine, a small and quick listener, turns the speech into text on the phone itself. When a call was hard to hear, Whisper listens to it again.
- With internet, an optional online helper (Google Gemini) works out the calls the phone finds hard. Without internet, the phone does it alone.
- There is no server. Sound stays on the phone unless you choose live listening or turn on the online helper.
- KJV and Berean Standard Bible are built in. After the first download it works without internet.
- Made to cope with Nigerian accents: "John shapta won" is still read as John chapter 1, and "Efficiency 2:12" as Ephesians 2:12.
- Keeps a list of every verse called, behind the list button at the top.

## Put it on an iPhone

1. Open the app's web address in Safari.
2. Tap Share, then Add to Home Screen.
3. Open it from the new icon and tap **Download listener**, on Wi-Fi.
4. In church, tap **Start listening** and leave the app open.

iPhones stop a web app's microphone when the screen locks or another app opens, so the app keeps the screen awake while it listens.

## Live listening

The app asks once, before the first listen, whether to use it. Everybody shares one Deepgram key, which is public in `js/live.js` by the owner's choice. When its credit finishes, the phone listens by itself. To use your own [Deepgram](https://console.deepgram.com/signup) key, tap the list button, open **Listener settings** and paste it. Your own key is kept only on that device.

With internet, Deepgram writes the words down as they are spoken. All the sound the phone hears goes to Deepgram while you listen, silence included, and Deepgram bills by the minute. The app asks Deepgram not to keep the sound for training. If the connection drops, the phone reads what was missed, carries on by itself, and tries again a little later.

## Online helper

It is off until you add your own Gemini key.

1. Make a key at [Google AI Studio](https://aistudio.google.com/apikey).
2. In the app, tap the list button, open **Listener settings** and paste the key.

The key is kept only on that device and goes only to Google. When the app hears a possible call that is not clear, it sends a few seconds of sound and what it heard. On Gemini's free plan Google may use that data to improve its products; check [Google's terms](https://ai.google.dev/gemini-api/terms). If Google does not answer, the phone handles the call itself.

## Limits

- It catches references that are called out. It does not yet recognise a verse that is quoted without its reference.
- It reads speech in pieces of 2.5 to 8 seconds, cut at pauses, so a verse opens a moment after it is called.
- Echo, loud music and distance from the speaker all lead to missed verses.
- The double-check costs memory. If a phone struggles, turn it off in Listener settings.

## Work on it

There is no build step. Any web server will do:

```
npm start        # http://localhost:8080
npm test         # checks for the part that finds references
```

| File | What it does |
| --- | --- |
| `js/reference.js` | Finds Bible references in text |
| `js/audio.js` | Microphone, and cutting sound at pauses |
| `js/listen-worker.js` | Moonshine and Whisper |
| `js/live.js` | Live listening |
| `js/online.js` | The online helper |
| `js/app.js` | The screen |
| `sw.js` | Offline use, and headers for faster listening |

When you change a file in `vendor/` or `data/`, raise the number in `CACHE` in `sw.js`.

## Credits

Bible text from [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases). Speech recognition by [Moonshine](https://github.com/moonshine-ai/moonshine) and [Whisper](https://github.com/openai/whisper) through [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0) and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT). The "by amor" lettering is Cormorant Garamond (Open Font License).
