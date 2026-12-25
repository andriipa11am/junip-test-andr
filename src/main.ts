import { createApp } from './http/server.ts';
import { reset } from './store.ts';

const port = Number(process.env.PORT ?? 8080);

reset();
createApp().listen(port, () => console.log(`Juniper workspace core on port ${port}`));

// Let `docker compose down` stop the container at once.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));
