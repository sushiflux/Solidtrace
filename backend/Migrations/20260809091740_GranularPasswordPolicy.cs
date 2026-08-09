using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Solidtrace.Backend.Migrations
{
    /// <inheritdoc />
    public partial class GranularPasswordPolicy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "EnforcePasswordComplexity",
                table: "SystemSettings",
                newName: "PasswordRequireUppercase");

            migrationBuilder.AddColumn<int>(
                name: "PasswordMinLength",
                table: "SystemSettings",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "PasswordRequireDigit",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "PasswordRequireLowercase",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "PasswordRequireSpecialChar",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "SystemSettings",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "PasswordMinLength", "PasswordRequireDigit", "PasswordRequireLowercase", "PasswordRequireSpecialChar" },
                values: new object[] { 1, false, false, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PasswordMinLength",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "PasswordRequireDigit",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "PasswordRequireLowercase",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "PasswordRequireSpecialChar",
                table: "SystemSettings");

            migrationBuilder.RenameColumn(
                name: "PasswordRequireUppercase",
                table: "SystemSettings",
                newName: "EnforcePasswordComplexity");
        }
    }
}
