# Stok Yönetim ERP Sistemi

**Clean Architecture**, **Domain-Driven Design (DDD)** ve **CQRS** mimarisiyle **.NET 8** üzerinde geliştirilmiş kurumsal Stok & Envanter Yönetim API'si ve **React + TypeScript + Tailwind CSS** tabanlı modern ERP yönetim paneli.

---

## Temel Özellikler ve İş Kuralları

### 1. Envanter ve Stok Fişi Yönetimi
- **4 Fiş Türü:**
  - **Giriş Fişi (`GRS`):** Satın alma, üretimden giriş veya açılış (birim maliyet zorunlu).
  - **Çıkış Fişi (`CKS`):** Satış, sarf veya fire çıkışı.
  - **Transfer Fişi (`TRF`):** Depolar arası stok aktarımı (kaynak deponun ağırlıklı ortalama maliyetiyle hedef depoya taşınır).
  - **Sayım Fişi (`SAY`):** Fiili sayım miktarı ile sistem bakiyesi arasındaki farka göre otomatik sayım fazlası/eksiği düzeltmesi.
- **Taslak → Onay → Ters Kayıtla İptal Yaşam Döngüsü:**
  - Fişler taslak (`Draft`) olarak oluşturulur, başlık ve satırları düzenlenir.
  - Onaylandığında (`Approved`) stok bakiyeleri güncellenir ve değiştirilemez hareket defterine (`StockMovements`) işlenir.
  - Onaylı bir fiş iptal edildiğinde (`Cancelled`), kayıt silinmez; hareketler üretim sırasının tersiyle **ters kayıt (`IsReversal = true`)** atılarak geri alınır.

### 2. Finansal & Operasyonel Garantiler
- **Hareketli Ağırlıklı Ortalama Maliyet (Moving Weighted Average Cost):** Her girişte yeni ortalama birim maliyet otomatik hesaplanır; iptallerde maliyet geriye dönük formülle geri alınır.
- **Eksiye Düşmeyen Stok Garantisi:** Hiçbir koşulda stok bakiyesi negatif olamaz.
- **Güvenli İptal:** Bir girişten sonra aynı ürün/depoda başka hareket olduysa o giriş iptal edilemez (ortalama maliyet bozulmasın diye); önce sonraki fişler iptal edilir veya düzeltme fişi kesilir.
- **Sayım Anı Kaydı:** Sayım satırı girildiği anda sistem miktarı saklanır; fark bu değere göre hesaplanır, sayım ile onay arasındaki hareketler düzeltmeyi bozmaz.
- **Belge Tarihi:** Hareketler fiş tarihini taşır; tarih bazlı raporlar geriye tarihli fişleri doğru günde gösterir. İleri tarihli fiş girilemez.
- **Atomik Fiş Numarası:** Numara, sayaç tablosundan tek bir atomik SQL ifadesiyle alınır; eşzamanlı oluşturulan fişler çakışmaz.
- **Optimistik Eşzamanlılık (`Version` Token):** Hem stok bakiyesinde hem stok fişinde sürüm alanı vardır; aynı fişi aynı anda onaylayıp iptal etmeye çalışan ikinci işlem reddedilir.
- **Transactional Outbox Pattern:** Stok kritik eşiğin altına düştüğünde (veya kritik seviye mevcut stoğun üstüne çıkarıldığında) fırlatılan `LowStockLevelReachedEvent`, veritabanı transaction'ı ile aynı anda `OutboxMessages` tablosuna yazılır ve arka plan servisi (`OutboxBackgroundService`) tarafından idempotent biçimde `StockAlert` kaydına dönüştürülür.

### 3. Katalog & Hiyerarşi
- **Ürün Kartları:** Benzersiz SKU (Value Object), Barkod (8-14 hane), Ölçü Birimi, KDV oranı ve Kritik Stok Seviyesi.
- **Hiyerarşik Kategoriler:** Çok seviyeli üst-alt kategori ağacı ve döngüsel hiyerarşi koruması.
- **Depolar:** Aktif/pasif yönetimi ve içinde stok bulunan depo/ürün için silme engeli (Soft Delete).

---

## Teknoloji Yığını

| Katman | Teknolojiler |
| :--- | :--- |
| **Backend** | .NET 8, ASP.NET Core Web API, Entity Framework Core 8, SQLite |
| **Mimari & Desenler** | Clean Architecture, DDD, Özel Sıfır-Bağımlılıklı CQRS Dispatcher (`ISender`), FluentValidation Pipeline, Transactional Outbox, Auditing & Soft Delete Interceptors, RFC 7807 `ProblemDetails` |
| **Güvenlik & İşletim** | JWT, rol tabanlı yetkilendirme, rate limiting, Serilog (dosya log), otomatik SQLite yedeği, sağlık kontrolleri |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons |
| **Test & CI** | xUnit, FluentAssertions, WebApplicationFactory, Vitest, Testing Library, ESLint, GitHub Actions, Docker |

---

## Proje Yapısı

```text
├── src/
│   ├── StokYonetim.Domain/          # Saf domain varlıkları, value object'ler ve StockPostingService
│   ├── StokYonetim.Application/     # CQRS komut/sorguları, pipeline behavior'lar ve doğrulayıcılar
│   ├── StokYonetim.Infrastructure/  # EF Core AppDbContext, Interceptor'lar, Outbox Worker, SQLite
│   └── StokYonetim.Api/             # REST Controller'lar, GlobalExceptionHandler, Swagger
├── frontend/                        # React + TypeScript + Vite ERP Arayüzü
├── tests/                           # Domain, Application ve API Entegrasyon testleri
├── .github/workflows/ci.yml         # Sürekli entegrasyon (build + test + docker)
├── Dockerfile, docker-compose.yml   # Tek imajda API + derlenmiş frontend
└── baslat.bat                       # Tek tıkla Backend + Frontend başlatıcı (Windows)
```

---

## Güvenlik ve Roller

- **JWT ile giriş:** `POST /api/auth/login`. Token olmadan hiçbir API çağrısı yapılamaz (yalnızca `/health` açıktır).
- **Roller (her rol alttakinin yetkilerini kapsar):**

| Rol | Yetki |
| :--- | :--- |
| `Viewer` (Görüntüleyici) | Tüm ekranları görüntüleme |
| `Operator` (Operatör) | Taslak fiş, ürün/kategori/depo oluşturma ve düzenleme, uyarı onaylama |
| `Manager` (Yönetici) | Fiş onaylama/iptal, kayıt silme ve aktif/pasif yapma |
| `Admin` (Sistem Yöneticisi) | Kullanıcı yönetimi, yedekler, başarısız arka plan mesajları |

- Şifreler PBKDF2 ile hash'lenir; **5 hatalı denemede hesap 5 dakika kilitlenir**, giriş uç noktası IP başına dakikada 10 istekle sınırlıdır.
- Yönetici tarafından oluşturulan veya sıfırlanan hesaplar **ilk girişte şifre değiştirmeye zorlanır** (sunucu tarafında da uygulanır).
- Pasife alınan kullanıcının token'ı anında geçersiz olur. Audit alanları (`CreatedBy`, `UpdatedBy`...) token'daki gerçek kullanıcıdan doldurulur.

## Kurulum ve Çalıştırma

### Ön Gereksinimler
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) (veya .NET 8 çalışma zamanı + daha yeni bir SDK)
- [Node.js (v18+)](https://nodejs.org/)

### Yöntem 1: Tek Tıkla Başlatma (Windows)
`baslat.bat` dosyasına çift tıklayın. Backend ve frontend ayrı pencerelerde açılır, tarayıcı `http://localhost:5173` adresine gider.

**İlk giriş (geliştirme ortamı):** kullanıcı `admin`, şifre `Admin123!` — ilk girişte yeni şifre belirlemeniz istenir.
Giriş yaptıktan sonra Kontrol Paneli'ndeki **"Örnek Veri Yükle"** ile depo, ürün ve fiş örnekleri oluşturabilirsiniz.

### Yöntem 2: Manuel Başlatma
```bash
# Backend (http://localhost:5080, Swagger: /swagger)
cd src/StokYonetim.Api
dotnet run --launch-profile http

# Frontend (http://localhost:5173) – ayrı terminalde
cd frontend
npm install
npm run dev
```

### Yöntem 3: Docker ile Canlı Ortam (tek sunucu)
```bash
cp .env.example .env      # JWT_KEY ve ADMIN_PASSWORD değerlerini doldurun
docker compose up -d --build
```
Uygulama `http://localhost:8080` adresinde açılır. Frontend, API ile aynı adresten sunulur; veritabanı, yedekler ve loglar `stokyonetim-data` biriminde kalıcıdır.
HTTPS için uygulamayı bir ters proxy (nginx, Caddy, IIS, bulut yük dengeleyici) arkasına koyun; `X-Forwarded-*` başlıkları desteklenir.

### Docker'sız Canlı Ortam
```bash
cd frontend && npm ci && npm run build:api        # frontend'i src/StokYonetim.Api/wwwroot içine derler
cd .. && dotnet publish src/StokYonetim.Api -c Release -o ./publish
```
Zorunlu ortam değişkenleri: `ASPNETCORE_ENVIRONMENT=Production`, `Jwt__Key=<en az 32 karakter>` ve ilk kurulum için `Bootstrap__AdminPassword=<geçici şifre>`.
`Jwt__Key` verilmezse uygulama bilerek açılmaz.

### Önemli Ayarlar (`appsettings.json` / ortam değişkeni)

| Ayar | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `ConnectionStrings__Default` | `Data Source=stokyonetim.db;Default Timeout=30` | SQLite dosyası (WAL modunda çalışır) |
| `Jwt__Key` / `Jwt__ExpiresMinutes` | — / 480 | Token imzalama anahtarı ve süresi |
| `Swagger__Enabled` | Development'ta açık | Canlı ortamda Swagger'ı açmak için `true` |
| `Cors__AllowedOrigins__0` | boş | Frontend farklı bir adresteyse izin verilecek köken |
| `Https__Redirect` | `false` | HTTP isteklerini HTTPS'e yönlendir |
| `RateLimiting__PermitPerMinute` | 600 | Kullanıcı/IP başına dakikalık istek sınırı |
| `Backup__IntervalHours` / `Backup__RetainCount` | 24 / 14 | Otomatik yedek sıklığı ve saklanan yedek sayısı |
| `Outbox__RetentionDays` | 7 | İşlenmiş outbox mesajlarının saklanma süresi |
| `Logging__File__Path` | `logs/stokyonetim-.log` | Günlük dönen log dosyası (boş = kapalı) |

## İşletim

- **Sağlık kontrolü:** `GET /health` veritabanı bağlantısını ve outbox durumunu JSON olarak döner (`Healthy` / `Degraded` / `Unhealthy`).
- **Yedekleme:** SQLite `VACUUM INTO` ile çalışırken tutarlı yedek alınır; günlük otomatik yedek + Admin panelinden "Şimdi yedek al".
- **Loglar:** Konsol + günlük dönen dosya (30 gün). Her HTTP isteği yöntem, yol, durum kodu, süre ve kullanıcıyla tek satır loglanır.
- **Outbox:** İşlenmiş mesajlar 7 gün sonra silinir; 5 denemede işlenemeyen mesajlar sağlık kontrolünü `Degraded` yapar ve Admin panelinden yeniden denenebilir.
- **API sürümleme:** Tüm uç noktalar `/api/...` ve `/api/v1/...` adreslerinden erişilebilir.

## Testler

```bash
dotnet test                 # Domain, Application ve API entegrasyon testleri
cd frontend
npm run lint                # ESLint
npm run typecheck           # TypeScript
npm test                    # Vitest + Testing Library
```
Entegrasyon testleri her test sınıfı için ayrı geçici bir SQLite veritabanı kullanır; eşzamanlılık, fiş numarası çakışması, rol yetkileri, hesap kilitleme ve istek sınırı gibi senaryoları gerçek HTTP istekleriyle doğrular.
GitHub Actions (`.github/workflows/ci.yml`) her push ve pull request'te backend testlerini, frontend lint/test/derlemesini ve Docker imajı derlemesini çalıştırır.

## API Uç Noktaları

- `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password` — Oturum
- `GET/POST/PUT /api/users`, `/{id}/reset-password` — Kullanıcı yönetimi (Admin)
- `GET/POST/PUT/DELETE /api/categories` — Kategori yönetimi
- `GET/POST/PUT/DELETE /api/products` & `/activate`, `/deactivate` — Ürün kartları
- `GET/POST/PUT/DELETE /api/warehouses` & `/activate`, `/deactivate` — Depo yönetimi
- `GET/POST/PUT /api/stock-documents` & `/lines`, `/approve`, `/cancel` — Stok fişleri
- `GET /api/stock/balances` (sayfalı), `/api/stock/movements` (sayfalı), `/api/stock/summary` — Raporlar
- `GET /api/stock-alerts` (sayfalı) & `/{id}/acknowledge` — Kritik stok uyarıları
- `GET/POST /api/system/backups`, `GET /api/system/outbox/failed`, `POST /api/system/outbox/{id}/retry` — Sistem (Admin)
- `GET /health` — Sistem sağlık kontrolü

## Lisans

[MIT](LICENSE)
