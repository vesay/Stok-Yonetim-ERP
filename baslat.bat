@echo off
title Stok Yonetim - Baslatici
echo ========================================================
echo     STOK YONETIM SISTEMI BASLATILIYOR...
echo ========================================================
echo.

where dotnet >nul 2>nul || (echo HATA: .NET bulunamadi. https://dotnet.microsoft.com/download & pause & exit /b 1)
where npm >nul 2>nul || (echo HATA: Node.js bulunamadi. https://nodejs.org & pause & exit /b 1)

if not exist "%~dp0frontend\node_modules" (
    echo Frontend paketleri ilk kez kuruluyor, birkac dakika surebilir...
    pushd "%~dp0frontend"
    call npm install
    popd
)

echo 1. Backend API baslatiliyor...
start "Stok Yonetim - Backend API" /D "%~dp0src\StokYonetim.Api" cmd /k dotnet run --launch-profile http

echo 2. Frontend arayuzu baslatiliyor...
start "Stok Yonetim - Frontend UI" /D "%~dp0frontend" cmd /k npm run dev

echo.
echo Sunucular aciliyor, tarayici 15 saniye icinde acilacak...
timeout /t 15 /nobreak >nul
start "" http://localhost:5173

echo.
echo Sistem baslatildi!
echo   Arayuz      : http://localhost:5173
echo   Swagger API : http://localhost:5080/swagger
echo.
echo Ilk giris (yalnizca gelistirme ortami):
echo   Kullanici : admin
echo   Sifre     : Admin123!   (ilk giriste degistirmeniz istenir)
echo.
echo Acilan iki siyah pencereyi sistemi kullandiginiz surece KAPATMAYIN.
echo Sayfa acilmazsa birkac saniye bekleyip yenileyin (F5).
echo ========================================================
pause
