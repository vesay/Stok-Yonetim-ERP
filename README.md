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
- **Optimistik Eşzamanlılık (`Version` Token):** Aynı ürün-depo bakiyesini eşzamanlı değiştirmeye çalışan işlemlerde veri tutarlılığı korunur.
- **Transactional Outbox Pattern:** Stok kritik eşiğin altına düştüğünde fırlatılan `LowStockLevelReachedEvent`, veritabanı transaction'ı ile aynı anda `OutboxMessages` tablosuna yazılır ve arka plan servisi (`OutboxBackgroundService`) tarafından idempotent biçimde `StockAlert` kaydına dönüştürülür.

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
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons |

---

## Proje Yapısı

```text
├── src/
│   ├── StokYonetim.Domain/          # Saf domain varlıkları, value object'ler ve StockPostingService
│   ├── StokYonetim.Application/     # CQRS komut/sorguları, pipeline behavior'lar ve doğrulayıcılar
│   ├── StokYonetim.Infrastructure/  # EF Core AppDbContext, Interceptor'lar, Outbox Worker, SQLite
│   └── StokYonetim.Api/             # REST Controller'lar, GlobalExceptionHandler, Swagger
├── frontend/                        # React + TypeScript + Vite ERP Arayüzü
├── tests/                           # Domain, Application ve API Entegrasyon test projeleri
└── baslat.bat                       # Tek tıkla Backend + Frontend başlatıcı (Windows)
```

---

## Kurulum ve Çalıştırma

### Ön Gereksinimler
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [Node.js (v18+)](https://nodejs.org/)

### Yöntem 1: Tek Tıkla Başlatma (Windows)
Proje ana dizinindeki `baslat.bat` dosyasına çift tıklayarak hem Backend API'yi hem Frontend arayüzünü başlatabilirsiniz.

### Yöntem 2: Manuel Başlatma

1. **Backend API'yi başlatın:**
   ```bash
   cd src/StokYonetim.Api
   dotnet run
   ```
   *API `http://localhost:5080` üzerinde çalışır. Swagger arayüzüne `http://localhost:5080/swagger` adresinden ulaşabilirsiniz.*

2. **Frontend Arayüzünü başlatın:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   *Arayüz `http://localhost:5173` üzerinde açılır ve `/api` isteklerini otomatik olarak Backend'e yönlendirir.*

---

## API Uç Noktaları

- `GET/POST/PUT/DELETE /api/categories` — Kategori yönetimi
- `GET/POST/PUT/DELETE /api/products` & `/activate`, `/deactivate` — Ürün kartları
- `GET/POST/PUT/DELETE /api/warehouses` & `/activate`, `/deactivate` — Depo yönetimi
- `GET/POST/PUT /api/stock-documents` & `/lines`, `/approve`, `/cancel` — Stok fişleri
- `GET /api/stock/balances` & `/api/stock/movements` — Stok bakiye raporu ve envanter defteri
- `GET/POST /api/stock-alerts` & `/{id}/acknowledge` — Kritik stok uyarıları
- `GET /health` — Sistem sağlık kontrolü
