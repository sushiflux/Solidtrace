using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Solidtrace.Backend.Migrations
{
    /// <inheritdoc />
    public partial class AddLdapSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LdapBaseDn",
                table: "SystemSettings",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "LdapBindDn",
                table: "SystemSettings",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "LdapBindPasswordEncrypted",
                table: "SystemSettings",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "LdapEnabled",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "LdapHost",
                table: "SystemSettings",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "LdapPort",
                table: "SystemSettings",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "LdapUseSsl",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "LdapUseStartTls",
                table: "SystemSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "SystemSettings",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "LdapBaseDn", "LdapBindDn", "LdapBindPasswordEncrypted", "LdapEnabled", "LdapHost", "LdapPort", "LdapUseSsl", "LdapUseStartTls" },
                values: new object[] { "", "", "", false, "", 389, false, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LdapBaseDn",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapBindDn",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapBindPasswordEncrypted",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapEnabled",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapHost",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapPort",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapUseSsl",
                table: "SystemSettings");

            migrationBuilder.DropColumn(
                name: "LdapUseStartTls",
                table: "SystemSettings");
        }
    }
}
