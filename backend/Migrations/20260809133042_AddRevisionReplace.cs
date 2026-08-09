using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Solidtrace.Backend.Migrations
{
    /// <inheritdoc />
    public partial class AddRevisionReplace : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ReplacesRevisionId",
                table: "Revisions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsRemoved",
                table: "RevisionEntries",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_Revisions_ReplacesRevisionId",
                table: "Revisions",
                column: "ReplacesRevisionId");

            migrationBuilder.AddForeignKey(
                name: "FK_Revisions_Revisions_ReplacesRevisionId",
                table: "Revisions",
                column: "ReplacesRevisionId",
                principalTable: "Revisions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Revisions_Revisions_ReplacesRevisionId",
                table: "Revisions");

            migrationBuilder.DropIndex(
                name: "IX_Revisions_ReplacesRevisionId",
                table: "Revisions");

            migrationBuilder.DropColumn(
                name: "ReplacesRevisionId",
                table: "Revisions");

            migrationBuilder.DropColumn(
                name: "IsRemoved",
                table: "RevisionEntries");
        }
    }
}
