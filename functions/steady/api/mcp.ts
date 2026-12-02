import type { Env } from "../../../server/env";
import { handleMcp } from "../../../server/mcp";

export const onRequest: PagesFunction<Env> = ({ request, env }) => handleMcp(request, env);
