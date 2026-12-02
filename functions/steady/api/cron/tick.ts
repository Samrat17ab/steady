import type { Env } from "../../../../server/env";
import { runTick } from "../../../../server/cron";

export const onRequestPost: PagesFunction<Env> = ({ request, env }) => runTick(request, env);
