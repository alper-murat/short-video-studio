# Faz 2 — Python Uzun Video Klip Kesme & Aktif Konuşmacı Worker'ı

Bu klasör, **Faz 2**'de devreye alınacak uzun videodan (YouTube / Podcast / Röportaj) otomatik kısa klip çıkarma mikroservisi için sözleşmeyi tutar.

## Planlanan Boru Hattı
1. **WhisperX** (`faster-whisper` + `Wav2Vec2`) → Türkçe kelime düzeyinde zaman damgalı transkript
2. **Highlight Skorlama** → LLM + RMS/pitch ses enerjisi analizi ile en yüksek retansiyonlu 30–60 sn kesitler
3. **TransNetV2 / PySceneDetect** → Doğal sahne sınırları
4. **Aktif Konuşmacı Tespiti (ASD)** → YOLO/MediaPipe yüz takibi + Pyannote.audio konuşmacı ayrıştırma + TalkNet/LoCoNet dudak korelasyonu
5. **Akıllı 9:16 Reframing** → Kalman/EMA yumuşatmalı dinamik pan-and-scan + çoklu konuşmacıda otomatik Split-Screen

## Ortak Sözleşme
Bu servis `POST /clip` çağrısına yanıt olarak `@studio/core` içindeki standart **`TimelineSpec` (v1.0)** JSON çıktısını döndürür; böylece Lokal Web Stüdyosu'ndaki Remotion önizleyici, kinetik Türkçe altyazılar, 3 katmanlı ses miksajı ve TikTok/Instagram yayınlama katmanı hiçbir değişiklik yapılmadan çalışır.
