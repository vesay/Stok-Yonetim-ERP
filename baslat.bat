@echo off
chcp 65001 > nul
echo ========================================================
echo     STOK YÖNETİM SİSTEMİ BAŞLATILIYOR...
echo ========================================================
echo.

echo 1. Backend API (C# .NET 8) başlatılıyor...
start "Stok Yönetim - Backend API" cmd /k "cd /d "%~dp0src\StokYonetim.Api" && dotnet run"

echo 2. Frontend Arayüzü (React + Vite) başlatılıyor...
start "Stok Yönetim - Frontend UI" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Sunucular ayağa kalkıyor, tarayıcı açılıyor...
timeout /t 3 > nul
start http://localhost:5173

echo.
echo Sistem başarıyla başlatıldı!
echo Arayüz: http://localhost:5173
echo Swagger API: http://localhost:5080/swagger
echo ========================================================
pause
