import { createServer } from 'node:http';
import { inspectHttp } from './inspector-http.mjs';

const host = '127.0.0.1';
const port = Number(process.env['PORT'] ?? '4176');
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('Invalid PORT');

const server = createServer((request, response) => {
  // Reject unexpected hostnames before serving a local diagnostic page.
  if (request.headers.host !== `${host}:${port}`) {
    response.writeHead(400).end();
    return;
  }
  void (async () => {
    const reply = await inspectHttp(request.method ?? '', request.url ?? '');
    const body = await reply.text();
    response.writeHead(reply.status, Object.fromEntries(reply.headers)).end(body);
  })().catch(() => { response.writeHead(500).end(); });
});
server.listen(port, host, () => console.log(`Inspecteur : http://${host}:${port}`));
