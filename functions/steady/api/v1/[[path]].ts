import type { Env } from "../../../../server/env";
import { handleApi } from "../../../../server/router";

export const onRequest: PagesFunction<Env> = ({ request, env, waitUntil }) => handleApi(request, env, waitUntil.bind(null));
