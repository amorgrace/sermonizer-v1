# Sermonizer

Press one button and your phone listens to the sermon. When the pastor calls a Bible verse, it opens on the screen.

<img src="docs/screen.png" width="300" alt="John 3:16 open in the app, with the verses called so far listed below it">

- Understands "John chapter three verse sixteen", "Romans 8 28", "First Corinthians 13, 4 to 7", and "verse 17" on its own once a chapter has been called.
- Whisper turns the speech into text on the phone itself. The sound is not recorded or sent anywhere, and there is no server.
- KJV and Berean Standard Bible are built in. After the first download it works without internet.
- Made to cope with Nigerian accents: "John shapta won" is still read as John chapter 1.
- Keeps a list of every verse called.

## Put it on an iPhone

1. Open the app's web address in Safari.
2. Tap Share, then Add to Home Screen.
3. Open it from the new icon and tap **Download listener**, on Wi-Fi.
4. In church, tap **Start listening** and leave the app open.

iPhones stop a web app's microphone when the screen locks or another app opens, so the app keeps the screen awake while it listens.

## Limits

- It catches references that are called out. It does not yet recognise a verse that is quoted without its reference.
- It reads speech in pieces of 4 to 12 seconds, so a verse opens a little after it is called.
- Echo, loud music and distance from the speaker all lead to missed verses. If a phone struggles, choose a smaller listener in settings.
- There are three listeners: Strongest (Whisper small, the default on computers), Sharper (base, the default on phones) and Lighter (tiny).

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
| `js/listen-worker.js` | Whisper |
| `js/app.js` | The screen |
| `sw.js` | Offline use, and headers for faster listening |

When you change a file in `vendor/` or `data/`, raise the number in `CACHE` in `sw.js`.

## Credits

Bible text from [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases). Speech recognition by [Whisper](https://github.com/openai/whisper) through [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0) and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT). The "by amor" lettering is Cormorant Garamond (Open Font License).
