// Meta sends every sign-in back to one address. Each feature that can start a sign-in offers a handler; the first one that
// recognises the secret "state" answers. A handler returns false when the state is not its own.
import type { FastifyReply, FastifyRequest } from 'fastify';
export type CallbackHandler = (r: FastifyRequest, reply: FastifyReply) => Promise<boolean>;
