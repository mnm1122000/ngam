# NGAM!

A party game made of 33 small challenges. Stop the clock dead on, cut a kuih in half, find something orange, catch the imposter. Closest wins. 2 to 12 players, one phone each, and the host plays too.

**Play:** https://mnm1122000.github.io/ngam/
**Test bench (host plus players on one page):** https://mnm1122000.github.io/ngam/tools/bench.html

"Ngam" is Malaysian for "just right". Made by mnm. BETA.

## How a game goes

1. The host opens a room. The others join with the QR code, the link or the 5-letter code.
2. Everyone ticks what they have (scale, ruler, coins...). Challenges the room cannot do never come up.
3. A card shows the challenge, the rules, what you need and how long it takes. Place a bet, press Ready.
4. Play, score, next. After 5, 8 or 12 rounds the most points wins, and last place does the forfeit.

## Challenges

| Pack | Challenges |
|---|---|
| Phone only | Stop Ngam, Stop Buta, Tahan Ngam, Lampu Hijau, Sudut Ngam, Potong Dua, Agak Berapa, Teka Nombor, Warna Ngam, Kira Tekan, Tuang Ngam |
| Talk and bluff | Buzzer Imposter (4+), Kata Penyamar (3+), Pinggan RM20 (3+), Namakan, Stop Bida |
| Get up and find | Cari Warna, Cari Cepat, Bawa Sesuatu (3+), Kaki Satu, Jangan Kelip, Jangan Gelak |
| Real things | Cut in Half, Barang Paling Ngam, Berat Ngam, Air Ngam, Koyak Ngam, Garis Ngam, Tepi Meja, Menara Syiling, Bottle Flip, Bola Kertas, Lukis Buta (3+) |

A new challenge is usually one more line in `js/challenges.js`.

## Rules decided

| Question | Decision |
|---|---|
| Points | 5, 3 and 1 for the first three. Equal results share a place. No result, no points. |
| Bet: how close will you be? | Three limits per challenge: +1, +2 or +4. Miss it: minus 1. No bet, no risk. |
| Bet: who wins? | Used where nothing is measured. Right +1, wrong 0. You may bet on yourself. |
| Bida (Namakan, Stop Bida) | Promise more than the last person or drop out. The last one left proves it: +3. Fails: everyone else +1. |
| Did they name enough? | The others judge. A tie counts as yes. |
| Imposter | One, or two from 9 players. Right vote +1. Escaped +2 each. Caught: guess the word or time from six for +1. A tied vote means they escape. |
| Buzzer Imposter | One after another on a hidden clock. Everybody sees every time. |
| Pinggan RM20 | RM20 each, whole ringgit, at most 5 things. The next thing is unknown. Then vote, not for yourself. |
| Items | In one room, one of each is enough. Far apart, everyone needs their own. |
| Cheating | More than half of the others must object to cancel a result. Far apart, finds need a photo. |
| Real things | Time to do it, then two more minutes to measure and type. |
| Joining late | You play from the next round, starting at 0. |
| Order | Not played yet comes first, and not the same pack twice in a row if it can be helped. The host can swap any card. |
| Money | Points only. No real money or prizes in the game. |

## Run it

```
node tools/serve.cjs 5195
node tools/test-engine.js
```

Game: http://localhost:5195/ (`?dev=1` adds bots). Bench: http://localhost:5195/tools/bench.html

## How it works

- `js/challenges.js` all challenges as data. `js/engine.js` pure rules, runs on the host phone. `js/play.js` what you do with your fingers. `js/app.js` screens and host loop. `js/net.js` encrypted messages over public MQTT relays, prefix `ngam-timbang-v1`.
- Every phone measures its own go and sends only the result, so a slow connection does not cost you a hundredth.
- Words, times and roles go encrypted to their owner only. Votes and bets stay hidden until the result.

## Limits

- Results come from the player's phone, so someone with developer tools could cheat. The host phone holds the whole game in memory.
- Photos (faces and proof photos) are not encrypted on the relays. They are cleared after the next card or when the room closes.
- Cari Warna and Cari Cepat are timed from the moment the card reaches your phone, so a very close finish can be off by a fraction of a second.
- Not yet tried on real phones: iPhone sound unlock, vibration, wake lock, camera.

## Where the ideas came from

Stop-the-timer and imposter games on TikTok and YouTube, party game shows, and old school-yard games. All names, texts and art here are our own.
