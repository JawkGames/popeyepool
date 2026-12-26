# Popeye Pool

JawkGames/popeyepool, ana dal main. Kuşbakışı 8 top bilardo (özgün isim, masa ve çizimler): gemi salonunda Popeye, korsana (bilgisayar: kolay / orta / zor) ya da tek cihazda ikinci oyuncuya karşı oynar. Mobil (Android, yatay); tarayıcı sürümü yalnız test içindir. Hedef yaş 13+. Bluto yok.

- Her değişiklikte `js/config.js` `C.surum` artırılır; `index.html` içindeki `?v=` değerleri de aynı sürüme getirilir. NOTLAR.md sürüm geçmişi güncellenir.
- Sözdizimi denetimi: `for f in js/*.js js/lang/*.js; do node --check --experimental-default-type=module $f; done; node --check scripts/hazirla.js`.
- Bilgisayar - bilgisayar maçları (fizik + kurallar + yapay zekâ): `node --experimental-default-type=module tools/sim.mjs <maç> <seviye1> <seviye2>`.
- Sahne denemesi (sahte Phaser + node-canvas, gerçek GameScene akışı, isteğe bağlı tek kare PNG): `NODE_PATH=<canvas> node --experimental-default-type=module tools/scene-test.mjs <maç> <seviye> [--png dosya]`.
- Fizik `js/physics.js` (Phaser'sız): çuha 0..1000 x 0..500, top yarıçapı `T.R`, cepler `POCKETS`, bantlar `RAILS` (doğru parçaları + cep çeneleri), `PHYS` (sürtünme, esneklik, falso), `step`, `simulate`, `traceAim`.
- Kurallar `js/rules.js` (`judge`): faul, tür ataması, 8 ile kazanma / kaybetme, topu elde.
- Bilgisayar `js/ai.js` (`think` üreteci): aday vuruşları fizikte dener, kurallarla puanlar. Seviye ayarları `config.js` `AI_LEVELS`.
- Sahne `js/game.js`: çizim, dokunmatik denetimler (masa = nişan, sol tekerlek = ince ayar, sol alt top = falso, sağdaki ıstakayı çek-bırak = vuruş, topu elde = beyazı sürükle), sıra akışı, bilgisayarın nişan animasyonu.
- Çizim `js/art.js`: masa, ıstaka, gemi salonu, kapak kodla; toplar piksel piksel boyanır (dönme matrisi, yuvarlandıkça numara döner). Karakterler Popeye Cube'un sprite sayfaları (`assets/src`, `python3 tools/sprites.py`). Simge: `python3 tools/ikon-art.py && python3 tools/ikon.py`.
- Klavye (test): ← → nişan (Shift ince), ↑ ↓ güç, Boşluk vur, W A S D falso, P duraklat, O tam ekran.
- Sesler: SFX Kit (CC0) dosyaları + kodla üretilen top / bant / cep / ıstaka sesleri (`js/audio.js` SYNTH). Liste ATTRIBUTIONS.md.
- Android: `scripts/hazirla.js` (paket com.jawk.popeyepool), `.github/workflows/derle.yml` (elle ya da `mobil` dalı). AdMob kimlikleri yalnız `AD_CONFIG` içinde.
