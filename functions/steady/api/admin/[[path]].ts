import type { Env } from "../../../../server/env";
import { handleAdmin } from "../../../../server/admin";

export const onRequest: PagesFunction<Env> = ({ request, env }) => handleAdmin(request, env);
