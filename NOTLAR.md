# Popeye Pool — notlar

## Kontroller
- Masaya dokun / sürükle: beyaz toptan parmağa doğru nişan. Sol sütundaki tekerlek: ince ayar.
- Sol alttaki beyaz top: falso noktası (üst = ileri, alt = geri, yanlar = sağ / sol falso).
- Sağ sütundaki ıstakayı aşağı çek, bırak: vuruş (çekme miktarı = güç). Geri yukarı çekip bırakmak vuruşu iptal eder.
- Topu elde: beyaz topu sürükleyip yerleştir (açılışta yalnız baş çizgisinin gerisine).
- Klavye (test): ← → nişan (Shift ince), ↑ ↓ güç, Boşluk vur, W A S D falso, P / Esc duraklat, O tam ekran.

## Kurallar (sade 8 top)
- Açılışta masa açık. Açılış dışı ilk faulsüz vuruşta ilk giren topun türü (düz 1-7 / çizgili 9-15) oyuncunun olur.
- Faul: beyaz cebe girer, hiçbir topa değmez, ilk değdiği top yanlış (masa açıkken 8; tür alınmışsa kendi türü dışı; kendi topları bittiyse 8 dışı), ya da hiçbir top girmez ve temastan sonra hiçbir top banda gitmez (açılış hariç). Faulde rakip topu istediği yere koyar.
- Kendi türünden (masa açıkken herhangi) top sokan faulsüz devam eder.
- 8: kendi topları bitmişken faulsüz sokan kazanır; erken ya da faulle sokan kaybeder. Açılışta giren 8 ayak noktasına geri konur.

## Fizik (physics.js PHYS)
- Yuvarlanma yavaşlaması 300 birim/sn² + hızla orantılı 0.42/sn. En sert vuruş 2700 birim/sn. Top-top esneklik 0.94, bant 0.78.
- İleri / geri falso: ilk top temasında beyazın hızına eklenir (kayarken söner). Yan falso: bantta sekme açısını çevirir.

## Bilgisayar (config.js AI_LEVELS)
| Seviye | Nişan hatası | Güç hatası | Deneme | Konum düşünür |
|---|---|---|---|---|
| Kolay | ~1.7° | %20 | 10 | hayır, bazen 2. iyiyi seçer |
| Orta | ~0.6° | %8 | 30 | yarı |
| Zor | ~0.2° | %3.5 | 60 | evet |
Node denemesi: zor - kolay 12-0; zor maçı ortalama ~20 vuruşta bitiyor; düşünme süresi en çok ~45 ms.

## Reklam
- Geçiş: maç sonu "Rövanş"ta (en az 100 sn arayla, ödüllüden sonra 60 sn yok).
- Ödüllü (yoksa ödüllü geçiş): bilgisayara kaybedince bir kez "Son vuruşu tekrarla" (maçta bir kez). Tarayıcıda reklam yok, hemen verilir.

## AdMob
Ana yayıncı hesabı (pub-7983529419004158).
| Birim | Kimlik |
|---|---|
| Uygulama | ca-app-pub-7983529419004158~2066135257 |
| Geçiş | ca-app-pub-7983529419004158/4444886581 |
| Ödüllü | ca-app-pub-7983529419004158/2357458490 |
| Ödüllü geçiş | ca-app-pub-7983529419004158/5743682508 |

## Sürüm geçmişi
- v0.03 (2026-12-26): tarayıcıda (raw.githack) ana ekranda kalma düzeltildi: test sunucusu görselleri başka kökenden verdiği için tuval kirleniyor, sahne açılmıyordu; sprite sayfaları artık CORS ile (`crossOrigin`) yükleniyor.
- v0.02: AdMob gerçek kimlikleri (ana hesap).
- v0.01: ilk sürüm. Fizik, kurallar ve yapay zekâ Node'da bilgisayar-bilgisayar maçlarıyla, sahne akışı sahte Phaser ile denendi; tek kare node-canvas ile çizilip bakıldı. Tarayıcıda oynanarak denenmedi.
