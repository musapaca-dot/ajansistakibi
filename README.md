# Ajans İş Takibi

Reklam ajansları için proje yönetim aracı. Basecamp'in sadeliğini korur; ajansın iş emri → brief → üretim → revizyon → onay döngüsünü merkeze alır. Aynı kod hem ofis sunucusunda hem bulutta Docker ile çalışır.

## İlk sürümde neler var

| Modül | Ne yapar |
|---|---|
| Müşteri → Marka → Kampanya → İş | Her işe otomatik iş numarası verir (ör. `BOY-BYN-2026-001`). İş tipi şablonları (TV filmi, sosyal medya aylık, açık hava, dijital kampanya, sunum) varsayılan görevleri teslim tarihine göre açar. |
| Brief | Yapılandırılmış brief formu (hedef, hedef kitle, ana mesaj, mecralar, zorunluluklar…), onaya gönderme, departman başkanı onayı. Onaylı brief değişirse yeniden onaya düşer. |
| Görevler | Birden çok kişiye atama, alt görev, öncelik, başlangıç/teslim, tahmini saat, bağımlılık (döngü engelli), tekrarlayan görev. Liste, pano (sürükle-bırak) ve zaman çizelgesi (Gantt) görünümü. |
| Zaman çizelgesi | Görevden tek tıkla sayaç, haftalık tablo (1,5 ya da 1:30 yazılabilir), haftayı onaya gönderme, departman başkanı onayı / düzeltmeye geri gönderme, eksik giriş hatırlatması. |
| Kapasite | Kişi bazında haftalık doluluk ısı haritası. Açık görevlerin kalan saatleri teslime kadar iş günlerine dağıtılır; resmi tatiller ve izinler düşülür. Kişi atarken doluluk yüzdesi görünür. |
| Revizyon ve onay | Görsel, PDF ve video yükleme; versiyonlar (v1, v2…) ve yan yana karşılaştırma; görsel üzerine işaretli not, videoda saniyeye bağlı not. Akış: iç inceleme → iç onay → müşteriye gönder → müşteri onayı/revizyon. Müşteri turu sayılır, revizyon hakkı aşılınca ekip uyarılır. Onaylanan versiyon kilitlenir. |
| Müşteri erişimi | Giriş gerektirmeyen, süreli onay linki ya da müşteri kullanıcısı için yalnızca kendi dosyalarını gören portal. İç notlar müşteriye görünmez. |
| Panolar | Bugün (görevlerim, sayaç, bekleyen onaylar), Trafik panosu (aşamalar, gecikenler, 7 günlük teslimler, müşteride bekleyenler, aşırı yüklenenler, müşteri bazında saat), Onaylar. |
| Diğer | Bildirimler ve @bahsetme, iş/görev arama, Excel'e (CSV) dışa aktarma, roller (yönetici, departman başkanı, trafik, çalışan, müşteri), Türkiye resmi tatilleri. |

## Hızlı kurulum (Docker)

```bash
cp .env.example .env        # JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL değerlerini değiştirin
docker compose up -d --build
```

Uygulama `http://sunucu-adresi:3000` adresinde açılır. İlk açılışta `.env` içindeki yönetici hesabı oluşturulur.

Örnek veri (departmanlar, Boyner müşterisi, deneme kullanıcıları) için:

```bash
docker compose exec app npm run seed:prod
```

### Ofiste mi, bulutta mı?

- **Bulut:** Herhangi bir Linux VM'de (ör. Türkiye veya AB bölgesinde 2–4 çekirdek, 4–8 GB RAM) aynı komutlar. Önüne HTTPS için Caddy veya Nginx koyun, `PUBLIC_URL`'i alan adınız yapın.
- **Ofis sunucusu:** Aynı komutlar. Dışarıdan erişim için VPN veya Cloudflare Tunnel önerilir. Veri ajans dışına çıkmaz.
- **Dosyalar:** Varsayılan olarak sunucu diskinde (`uploads` volume). Büyük prodüksiyon dosyaları için `STORAGE=s3` ile AWS S3, Cloudflare R2 ya da `--profile minio` ile ofisteki MinIO kullanılabilir.

### Yedekleme

```bash
docker compose exec db pg_dump -U ajans ajans | gzip > yedek-$(date +%F).sql.gz
docker run --rm -v ajansistakibi_uploads:/d -v $PWD:/b alpine tar czf /b/dosyalar-$(date +%F).tgz -C /d .
```

## Geliştirme

Gerekenler: Node.js 22, PostgreSQL 16.

```bash
npm install
createdb ajans                       # kullanıcı/şifre: ajans/ajans ya da DATABASE_URL verin
npm run seed                         # şemayı kurar ve örnek veri ekler
npm run dev                          # API :3000, arayüz :5173
npm test                             # API testleri (ajans_test veritabanını kullanır)
```

Örnek veride tüm kullanıcıların şifresi `degistir123`: `admin@ajans.local`, `trafik@ajans.local`, `kd@ajans.local` (kreatif direktör), `metin@ajans.local`, `sanat@ajans.local`, `account@ajans.local`, müşteri olarak `musteri@boyner.local`.

## Yapı

```
server/   Fastify + TypeScript API, PostgreSQL (postgres.js), SQL göç dosyaları (migrations/)
web/      React + Vite arayüz
```

Bilinçli olarak kapsam dışı: global ağ raporlaması ve tahmin/teklif modülü.
Sonraki adaylar: retainer takibi, kârlılık raporları, Logo/Mikro/Paraşüt entegrasyonu, Slack/Teams, e-posta bildirimleri, mobil uygulama.
