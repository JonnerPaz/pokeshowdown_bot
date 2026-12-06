/// <reference lib="dom" />

import type { BattleAction, BattleEvent, BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import type { SpectatorReaction } from "../../../features/arena/arena.types.js";
import type {
  SerializedBattleMatch,
  SerializedProfile,
  SerializedTeamPreset,
} from "../serialize.js";

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface RoomEnvelope {
  room: ArenaRoomDto;
}

interface CurrentRoomEnvelope {
  room: ArenaRoomDto | null;
}

export interface ActionEnvelope {
  room: ArenaRoomDto;
  resolved: boolean;
  events: BattleEvent[];
}

interface TicketEnvelope {
  ticket: string;
}

interface MatchHistoryEnvelope {
  matches: SerializedBattleMatch[];
}

interface PresetsEnvelope {
  presets: SerializedTeamPreset[];
}

interface PresetEnvelope {
  preset: SerializedTeamPreset;
}

export type QuickMatchResponse =
  | { status: "idle" }
  | { status: "queued"; format: BattleFormat }
  | { status: "matched"; room: ArenaRoomDto };

export class ArenaApi {
  private readonly initData: string;

  constructor(initData: string) {
    this.initData = initData;
  }

  public getProfile(): Promise<SerializedProfile> {
    return this.request<SerializedProfile>("/me");
  }

  public async getMatchHistory(limit: number = 20): Promise<SerializedBattleMatch[]> {
    const body = await this.request<MatchHistoryEnvelope>(
      `/me/matches?limit=${encodeURIComponent(String(limit))}`,
    );
    return body.matches;
  }

  public async getPresets(): Promise<SerializedTeamPreset[]> {
    const body = await this.request<PresetsEnvelope>("/me/presets");
    return body.presets;
  }

  public async savePreset(
    name: string,
    format: BattleFormat,
    pokemonIds: number[],
  ): Promise<SerializedTeamPreset> {
    const body = await this.request<PresetEnvelope>("/me/presets", {
      method: "POST",
      body: JSON.stringify({ name, format, pokemonIds }),
    });
    return body.preset;
  }

  public async deletePreset(id: number): Promise<void> {
    await this.request<{ ok: boolean }>(`/me/presets/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
    });
  }

  public async getCurrentRoom(): Promise<ArenaRoomDto | null> {
    const body = await this.request<CurrentRoomEnvelope>("/battles/current");
    return body.room;
  }

  public async createRoom(format: BattleFormat = "3v3"): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>("/battles", {
      method: "POST",
      body: JSON.stringify({ format }),
    });
    return body.room;
  }

  public async createCpuRoom(format: BattleFormat = "3v3"): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>("/battles/cpu", {
      method: "POST",
      body: JSON.stringify({ format }),
    });
    return body.room;
  }

  public joinQuickMatch(format: BattleFormat = "3v3"): Promise<QuickMatchResponse> {
    return this.request<QuickMatchResponse>("/battles/quick-match", {
      method: "POST",
      body: JSON.stringify({ format }),
    });
  }

  public getQuickMatchStatus(): Promise<QuickMatchResponse> {
    return this.request<QuickMatchResponse>("/battles/quick-match");
  }

  public leaveQuickMatch(): Promise<QuickMatchResponse> {
    return this.request<QuickMatchResponse>("/battles/quick-match", {
      method: "DELETE",
    });
  }

  public async joinRoom(code: string): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>(`/battles/${encodeURIComponent(code)}/join`, {
      method: "POST",
    });
    return body.room;
  }

  public async spectateRoom(code: string): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>(`/battles/${encodeURIComponent(code)}/spectate`, {
      method: "POST",
    });
    return body.room;
  }

  public async sendReaction(code: string, message: string): Promise<SpectatorReaction> {
    const body = await this.request<{ reaction: SpectatorReaction }>(
      `/battles/${encodeURIComponent(code)}/reactions`,
      {
        method: "POST",
        body: JSON.stringify({ message }),
      },
    );
    return body.reaction;
  }

  public async pickTeam(code: string, pokemonIds: number[]): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>(`/battles/${encodeURIComponent(code)}/pokemon`, {
      method: "POST",
      body: JSON.stringify({ pokemonIds }),
    });
    return body.room;
  }

  public submitAction(code: string, action: BattleAction): Promise<ActionEnvelope> {
    return this.request<ActionEnvelope>(`/battles/${encodeURIComponent(code)}/action`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
  }

  public async leaveRoom(code: string): Promise<ArenaRoomDto | null> {
    const body = await this.request<CurrentRoomEnvelope>(
      `/battles/${encodeURIComponent(code)}/leave`,
      { method: "POST" },
    );
    return body.room;
  }

  public async rematch(code: string): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>(`/battles/${encodeURIComponent(code)}/rematch`, {
      method: "POST",
    });
    return body.room;
  }

  public getStreamTicket(code: string): Promise<TicketEnvelope> {
    return this.request<TicketEnvelope>(`/battles/${encodeURIComponent(code)}/ticket`, {
      method: "POST",
    });
  }

  public async getRoom(code: string): Promise<ArenaRoomDto> {
    const body = await this.request<RoomEnvelope>(`/battles/${encodeURIComponent(code)}`);
    return body.room;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("x-telegram-init-data", this.initData);
    if (init.body !== undefined) {
      headers.set("content-type", "application/json");
    }

    const response = await fetch(`/api${path}`, { ...init, headers });
    const text = await response.text();
    let payload: unknown = null;

    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const body = payload as ApiErrorBody | null;
      throw new ApiError(
        response.status,
        body?.error?.code ?? "http_error",
        body?.error?.message ?? response.statusText ?? "Request failed",
      );
    }

    return payload as T;
  }
}
