using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Solidtrace.Backend.Migrations
{
    /// <inheritdoc />
    public partial class AddAuthMethodToggles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "EnableFido2",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "EnableTotp",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "SystemSettings",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "EnableFido2", "EnableTotp" },
                values: new object[] { false, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EnableFido2",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "EnableTotp",
                table: "SystemSettings");
        }
    }
}
