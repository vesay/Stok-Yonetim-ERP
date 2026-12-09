using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StokYonetim.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class StockDocumentVersion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Version",
                table: "StockDocuments",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Version",
                table: "StockDocuments");
        }
    }
}
