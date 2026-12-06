import type { BattleFormat } from "../battle/types.js";
import type { TeamPresetEntity } from "../entities/teamPreset.entity.js";

export interface SaveTeamPresetParams {
  userId: number;
  name: string;
  format: BattleFormat;
  pokemonIds: number[];
}

export abstract class TeamPresetDataSource {
  abstract findByUserId(userId: number): Promise<TeamPresetEntity[]>;
  abstract findById(id: number, userId: number): Promise<TeamPresetEntity | null>;
  abstract savePreset(params: SaveTeamPresetParams): Promise<TeamPresetEntity>;
  abstract renamePreset(
    id: number,
    userId: number,
    newName: string,
  ): Promise<TeamPresetEntity | null>;
  abstract deletePreset(id: number, userId: number): Promise<boolean>;
}
