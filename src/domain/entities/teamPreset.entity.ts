import type { BattleFormat } from "../battle/types.js";

export const MAX_TEAM_PRESETS = 3;
export const MAX_PRESET_NAME_LENGTH = 24;

export interface TeamPresetProps {
  id: number | null;
  userId: number;
  name: string;
  format: BattleFormat;
  pokemonIds: number[];
  createdAt?: Date | undefined;
  updatedAt?: Date | undefined;
}

export class TeamPresetEntity {
  public id: number | null;
  public userId: number;
  public name: string;
  public format: BattleFormat;
  public pokemonIds: number[];
  public createdAt: Date;
  public updatedAt: Date;

  constructor(props: TeamPresetProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.name = props.name.trim();
    this.format = props.format;
    this.pokemonIds = [...props.pokemonIds];
    this.createdAt = props.createdAt ?? new Date();
    this.updatedAt = props.updatedAt ?? new Date();
  }

  public static fromObject(obj: {
    id: number | null;
    userId: number;
    name: string;
    format: string;
    pokemonIds: number[];
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
  }): TeamPresetEntity {
    const format: BattleFormat = obj.format === "6v6" ? "6v6" : "3v3";
    return new TeamPresetEntity({
      id: obj.id,
      userId: obj.userId,
      name: obj.name,
      format,
      pokemonIds: obj.pokemonIds,
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt,
    });
  }
}
