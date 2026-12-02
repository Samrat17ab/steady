import type { Env } from "../../../../server/env";
import { shareHeatmap } from "../../../../server/share";

export const onRequestGet: PagesFunction<Env> = ({ request, env }) => shareHeatmap(request, env);
