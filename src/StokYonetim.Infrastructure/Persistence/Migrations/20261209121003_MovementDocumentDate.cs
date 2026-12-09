using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StokYonetim.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MovementDocumentDate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "DocumentDate",
                table: "StockMovements",
                type: "TEXT",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            // Mevcut hareketlerin belge tarihini ait oldukları fişten doldur.
            migrationBuilder.Sql("""
                UPDATE "StockMovements"
                SET "DocumentDate" = (SELECT d."DocumentDate" FROM "StockDocuments" d WHERE d."Id" = "StockMovements"."StockDocumentId");
                """);

            migrationBuilder.CreateIndex(
                name: "IX_StockMovements_DocumentDate",
                table: "StockMovements",
                column: "DocumentDate");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_StockMovements_DocumentDate",
                table: "StockMovements");

            migrationBuilder.DropColumn(
                name: "DocumentDate",
                table: "StockMovements");
        }
    }
}
