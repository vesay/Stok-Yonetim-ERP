# syntax=docker/dockerfile:1

# ---------- 1) Frontend derlemesi ----------
FROM node:20-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- 2) Backend derlemesi ----------
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS backend
WORKDIR /src
COPY Directory.Build.props Directory.Packages.props StokYonetim.sln ./
COPY src/StokYonetim.Domain/StokYonetim.Domain.csproj src/StokYonetim.Domain/
COPY src/StokYonetim.Application/StokYonetim.Application.csproj src/StokYonetim.Application/
COPY src/StokYonetim.Infrastructure/StokYonetim.Infrastructure.csproj src/StokYonetim.Infrastructure/
COPY src/StokYonetim.Api/StokYonetim.Api.csproj src/StokYonetim.Api/
RUN dotnet restore src/StokYonetim.Api/StokYonetim.Api.csproj
COPY src/ src/
RUN dotnet publish src/StokYonetim.Api/StokYonetim.Api.csproj -c Release -o /out --no-restore

# ---------- 3) Çalışma imajı ----------
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=backend /out ./
# Derlenmiş frontend, API ile aynı adresten sunulur (CORS gerekmez).
COPY --from=frontend /app/frontend/dist ./wwwroot

# Veritabanı, yedekler ve loglar kalıcı birimde tutulur.
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:8080 \
    ConnectionStrings__Default="Data Source=/data/stokyonetim.db;Default Timeout=30" \
    Backup__Directory=/data/backups \
    Logging__File__Path=/data/logs/stokyonetim-.log
RUN mkdir -p /data && chown -R app:app /data
VOLUME ["/data"]
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://localhost:8080/health || exit 1
ENTRYPOINT ["dotnet", "StokYonetim.Api.dll"]
