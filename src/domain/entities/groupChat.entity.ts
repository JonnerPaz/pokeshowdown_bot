export interface GroupChatProps {
  id: number | null;
  chatId: bigint;
  title?: string | null | undefined;
  scheduledSpawnsEnabled?: boolean | undefined;
  lastSpawnAt?: Date | null | undefined;
  lastMessageAt?: Date | null | undefined;
  consecutiveMissed?: number | undefined;
  createdAt?: Date | undefined;
  updatedAt?: Date | undefined;
}

export class GroupChatEntity {
  public id: number | null;
  public chatId: bigint;
  public title: string | null;
  public scheduledSpawnsEnabled: boolean;
  public lastSpawnAt: Date | null;
  public lastMessageAt: Date | null;
  public consecutiveMissed: number;
  public createdAt: Date;
  public updatedAt: Date;

  constructor(props: GroupChatProps) {
    this.id = props.id;
    this.chatId = props.chatId;
    this.title = props.title ?? null;
    this.scheduledSpawnsEnabled = props.scheduledSpawnsEnabled ?? true;
    this.lastSpawnAt = props.lastSpawnAt ?? null;
    this.lastMessageAt = props.lastMessageAt ?? null;
    this.consecutiveMissed = props.consecutiveMissed ?? 0;
    this.createdAt = props.createdAt ?? new Date();
    this.updatedAt = props.updatedAt ?? new Date();
  }

  public static fromObject(props: Partial<GroupChatProps>): GroupChatEntity {
    if (props.chatId === undefined || props.chatId === null) {
      throw new Error("GroupChat chatId is required");
    }
    return new GroupChatEntity({
      id: props.id ?? null,
      chatId: typeof props.chatId === "bigint" ? props.chatId : BigInt(props.chatId),
      title: props.title ?? null,
      scheduledSpawnsEnabled: props.scheduledSpawnsEnabled ?? true,
      lastSpawnAt: props.lastSpawnAt ?? null,
      lastMessageAt: props.lastMessageAt ?? null,
      consecutiveMissed: props.consecutiveMissed ?? 0,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }
}
