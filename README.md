# Ibn-e-Adam IT Park: 360° virtual tour

Virtual tour of the Saylani IT Ibn-e-Adam IT Park in Karachi: the main gate and four floors, 56 places in 360°.

**Open the tour:** https://tour.hubitstudio.com/

## Folders

| Path | What it is |
| --- | --- |
| `src/` | The tour itself: photos, texts, arrows, design |
| `src/js/tour-data.js` | Floors, places, arrows and info points. Usually the only file to edit |
| `docs/` | The website, made from `src/`. Do not edit by hand |

## Changing something

1. Edit the files in `src/`.
2. New or changed photos: run `python make-phone.py`. It makes `src/phone/`, the light photos the website gives to phones.
3. Website: run `node build-web.mjs`, then commit and push. The live page updates after a minute or two.
4. Kiosk: run `node build.mjs`. It makes `Ibn-e-Adam-Tour.html`, the whole tour in one file that works without internet.

The kiosk file is larger than GitHub allows, so it is not stored here.
