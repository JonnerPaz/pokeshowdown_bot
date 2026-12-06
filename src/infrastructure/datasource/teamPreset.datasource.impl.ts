import { prisma } from "../../data/postgres/index.js";
import {
  type SaveTeamPresetParams,
  TeamPresetDataSource,
} from "../../domain/datasource/teamPreset.datasource.js";
import { MAX_TEAM_PRESETS, TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";

export class TeamPresetDataSourceImpl implements TeamPresetDataSource {
  public async findByUserId(userId: number): Promise<TeamPresetEntity[]> {
    const rows = await prisma.teamPreset.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
    return rows.map((row) => TeamPresetEntity.fromObject(row));
  }

  public async findById(id: number, userId: number): Promise<TeamPresetEntity | null> {
    const row = await prisma.teamPreset.findFirst({
      where: { id, userId },
    });
    return row ? TeamPresetEntity.fromObject(row) : null;
  }

  public async savePreset(params: SaveTeamPresetParams): Promise<TeamPresetEntity> {
    const cleanName = params.name.trim();
    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.teamPreset.findFirst({
        where: { userId: params.userId, name: cleanName },
      });

      if (existing) {
        const updated = await tx.teamPreset.update({
          where: { id: existing.id },
          data: {
            format: params.format,
            pokemonIds: params.pokemonIds,
            updatedAt: now,
          },
        });
        return TeamPresetEntity.fromObject(updated);
      }

      const count = await tx.teamPreset.count({ where: { userId: params.userId } });
      if (count >= MAX_TEAM_PRESETS) {
        throw new Error(`Maximum of ${MAX_TEAM_PRESETS} team presets reached`);
      }

      const created = await tx.teamPreset.create({
        data: {
          userId: params.userId,
          name: cleanName,
          format: params.format,
          pokemonIds: params.pokemonIds,
          createdAt: now,
          updatedAt: now,
        },
      });
      return TeamPresetEntity.fromObject(created);
    });
  }

  public async renamePreset(
    id: number,
    userId: number,
    newName: string,
  ): Promise<TeamPresetEntity | null> {
    const cleanName = newName.trim();
    const existing = await prisma.teamPreset.findFirst({ where: { id, userId } });
    if (!existing) return null;

    const updated = await prisma.teamPreset.update({
      where: { id },
      data: { name: cleanName, updatedAt: new Date() },
    });
    return TeamPresetEntity.fromObject(updated);
  }

  public async deletePreset(id: number, userId: number): Promise<boolean> {
    const deleted = await prisma.teamPreset.deleteMany({
      where: { id, userId },
    });
    return deleted.count > 0;
  }
}
