import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../../generated/prisma/client.js";
import { buildPgPoolConfig } from "./poolConfig.js";

const adapter = new PrismaPg(buildPgPoolConfig(process.env));
const prisma = new PrismaClient({ adapter });

export { prisma };
