using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StokYonetim.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CountLineSystemQuantity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "SystemQuantity",
                table: "StockDocumentLines",
                type: "TEXT",
                precision: 18,
                scale: 4,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SystemQuantity",
                table: "StockDocumentLines");
        }
    }
}
