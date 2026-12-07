# GOL EMAS — Final Piala Senja

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Orangdesa142/gol-emas/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Orangdesa142/gol-emas/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Game sepak bola arcade top-down 5v5 untuk [bounty make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600)
`best-soccer-game-20261207-1600` ($100, 50 tempat berbayar).

Final turnamen kampung "Piala Senja" di Stadion Senja: **Garuda Merah**
(kamu) melawan **Biru Samudra** (AI). Menangkan final dalam 90 detik — kalau
seri, golden goal 30 detik; kalau masih seri, adu penalti.

## Cara main

| Input | Aksi |
|---|---|
| WASD / panah | Gerak (8 arah) |
| X / Spasi (tahan) | Tembak — tahan untuk isi POWER, lepas untuk menendang |
| Z | Oper ke rekan searah hadap |
| Shift (tahan) | Lari (sprint, menguras stamina) |
| C | Tekel geser (meleset = jatuh sebentar) |
| Klik di lapangan | Pemain bergerak ke titik itu |
| P / Esc | Jeda |
| M | Mute |
| Enter | Konfirmasi menu |

**Sentuh (HP):** joystick virtual kiri + tombol TEMBAK / OPER / LARI / TEKEL
di kanan. Putar HP ke landscape.

**Aturan:** laga 90 detik. Seri → golden goal (gol pertama menang).
Masih seri → adu penalti 3 tendangan tiap tim: pilih sudut dengan panah /
joystick, tahan TEMBAK untuk power. Kiper AI menjaga gawang dan menyelam;
kiper lawan kadang blunder di kesulitan Mudah.

Tiga kesulitan: **Mudah** (AI lambat, reaksi 600 ms), **Sedang** (normal),
**Sulit** (AI cepat, reaksi 250 ms, tembakan akurat). Skor terbaik tersimpan
di localStorage.

## Cara jalanin

```sh
node serve.ts          # lalu buka http://localhost:8080
```

Untuk menyerahkan (di luar container grader):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` menyalin `game/` + `screenshots/` ke output dan menulis
`dossier.json` via `vendor/makefun-game.ts`.

## Screenshot (staged, deterministik)

`shots.json` mendefinisikan 5 shot (`?shot=...&seed=1`):

1. `1-cover.jpg` — judul (GOL EMAS, Bibi Studio, pilih kesulitan)
2. `2-play.jpg` — pertandingan berjalan, skor 1–0
3. `3-goal.jpg` — overlay "GOOOL!" + confetti, skor 2–0
4. `4-win.jpg` — layar menang + statistik
5. `5-lose.jpg` — layar kalah + statistik

Catatan gate: competition mengizinkan **3–4 screenshot** yang diserahkan,
jadi dari 5 shot di atas hanya 4 yang masuk `screenshots/` saat submit.

## Struktur

```
main.ts            # Node 22 stdlib: copy game/ + screenshots/ ke /output, tulis dossier.json
serve.ts           # server statis dev
vendor/makefun-game.ts   # copy dari kit (tanpa diubah)
LICENSE            # MIT
README.md
shots.json         # definisi 5 shot screenshot
game/
  index.html       # canvas 1280x720 + kontrol sentuh (tanpa CDN/font eksternal)
  src/
    config.js      # konstanta: lapangan, kecepatan, kesulitan, formasi
    state.js       # RNG mulberry32 + state permainan + partikel
    physics.js     # gerak, dribble, oper, tembak, tekel, bola, gol, kickoff
    ai.js          # AI rekan setim, lawan, kiper + penalti
    render.js      # semua layar Canvas 2D
    audio.js       # bunyi sintetis WebAudio (peluit, tendangan, sorakan, fanfare)
    input.js       # keyboard, mouse tap-to-move, joystick + tombol sentuh
    shots.js       # staging deterministik ?shot=
    main.js        # boot, game loop, transisi layar, adu penalti
  assets/
    pitch.jpg title-hero.jpg win-bg.jpg
    player-red.png player-blue.png keeper.png ball.png
screenshots/       # 1-cover.jpg 2-play.jpg 3-goal.jpg 4-win.jpg (5-lose.jpg: cadangan)
```

## Teknis

- Canvas 2D polos, tanpa library, tanpa network request saat main.
- RNG `mulberry32` dari `?seed=` (default 1); semua keacakan gameplay dari
  RNG ini — tidak ada `Math.random()` / `Date.now()` untuk state permainan.
- Dibuat oleh Bibi Studio.

---

<sub>Entered on [make.fun](https://make.fun/?ref=1eqdtd88&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
